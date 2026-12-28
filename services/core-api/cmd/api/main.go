package main

import (
	"context"
	"errors"
	"log/slog"
	"net"
	"os"
	"os/signal"
	"strings"
	"syscall"
	"time"
	_ "time/tzdata"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/tutorhub-v2/core-api/internal/config"
	"github.com/tutorhub-v2/core-api/internal/httpapi"
	"github.com/tutorhub-v2/core-api/internal/modules/audit"
	"github.com/tutorhub-v2/core-api/internal/modules/calendar"
	"github.com/tutorhub-v2/core-api/internal/modules/classroom"
	"github.com/tutorhub-v2/core-api/internal/modules/collaboration"
	"github.com/tutorhub-v2/core-api/internal/modules/content"
	"github.com/tutorhub-v2/core-api/internal/modules/conversation"
	"github.com/tutorhub-v2/core-api/internal/modules/discovery"
	"github.com/tutorhub-v2/core-api/internal/modules/featurecontrol"
	"github.com/tutorhub-v2/core-api/internal/modules/identity"
	"github.com/tutorhub-v2/core-api/internal/modules/lavie"
	"github.com/tutorhub-v2/core-api/internal/modules/media"
	"github.com/tutorhub-v2/core-api/internal/modules/notification"
	"github.com/tutorhub-v2/core-api/internal/platform/database"
	"github.com/tutorhub-v2/core-api/internal/platform/edgecontext"
	"github.com/tutorhub-v2/core-api/internal/platform/httpserver"
	"github.com/tutorhub-v2/core-api/internal/platform/objectstorage"
	"github.com/tutorhub-v2/core-api/internal/platform/observability"
	"github.com/tutorhub-v2/core-api/internal/platform/protecteddata"
	"github.com/tutorhub-v2/core-api/internal/policy"
)

func main() {
	os.Exit(run())
}

func run() int {
	bootstrapLogger := slog.New(slog.NewJSONHandler(os.Stdout, nil))
	cfg, err := config.Load()
	if err != nil {
		bootstrapLogger.Error("invalid configuration", "error", err)
		return 1
	}
	configuredFileUploadsDisabled := cfg.FeatureControls.DisableFileUploads
	cfg.FeatureControls = featureControlsWithRuntimePrerequisites(
		cfg.FeatureControls,
		cfg.CalendarProtectedData.Enabled,
		cfg.ObjectStorage.Enabled,
	)

	logger, err := observability.NewLogger(os.Stdout, cfg.LogLevel)
	if err != nil {
		bootstrapLogger.Error("create logger", "error", err)
		return 1
	}
	logger = logger.With(
		"service", "tutorhub-core-api",
		"environment", cfg.Environment,
	)

	metrics := observability.NewMetrics()
	var remoteAddressResolver httpapi.RemoteAddressResolver
	if cfg.EdgeContext.Enabled {
		remoteAddressResolver, err = edgecontext.New(
			cfg.EdgeContext.Key,
			edgecontext.Config{MaxSkew: cfg.EdgeContext.MaxSkew},
		)
		if err != nil {
			logger.Error("initialize trusted edge context", "error", err)
			return 1
		}
		logger.Info("trusted edge context initialized", "max_skew", cfg.EdgeContext.MaxSkew)
	}
	readiness := make([]httpapi.ReadinessCheck, 0, 2)
	var pool *pgxpool.Pool
	var invitationRateLimiter httpapi.InvitationRateLimiter
	var authRateLimiter httpapi.InvitationRateLimiter
	if cfg.Database.PoolURL == "" {
		logger.Warn("database is not configured; readiness will fail")
		readiness = append(readiness, database.UnconfiguredReadinessCheck{})
	} else {
		pool, err = database.Open(context.Background(), cfg.Database)
		if err != nil {
			logger.Error("open database pool", "error", err)
			return 1
		}
		defer pool.Close()
		readiness = append(
			readiness,
			database.NewReadinessCheck(pool, cfg.Database.QueryTimeout),
		)
		invitationRateLimiter, err = httpapi.NewPostgresInvitationRateLimiter(
			pool,
			cfg.Database.QueryTimeout,
		)
		if err != nil {
			logger.Error("initialize shared invitation rate limiter", "error", err)
			return 1
		}
		authRateLimiter, err = httpapi.NewScaledPostgresAuthRateLimiter(pool, cfg.Database.QueryTimeout,
			cfg.Authentication.EmailDailyQuota, cfg.Authentication.PhoneOTPDailyQuota, max(1, cfg.Authentication.E2EIPRateLimitMultiplier))
		if err != nil {
			logger.Error("initialize authentication rate limiter", "error", err)
			return 1
		}
	}
	authFoundation, err := newAuthFoundation(cfg, pool, authRateLimiter)
	if err != nil {
		logger.Error("initialize authentication foundation", "error", err)
		return 1
	}
	defer authFoundation.close()

	var objectStore *objectstorage.B2Store
	if cfg.ObjectStorage.Enabled {
		storeContext, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		objectStore, err = objectstorage.NewB2(storeContext, cfg.ObjectStorage)
		cancel()
		if err != nil {
			logger.Error("initialize object storage", "error", err)
			return 1
		}
		readiness = append(readiness, objectstorage.NewReadinessCheck(objectStore, 5*time.Second))
		logger.Info(
			"object storage initialized",
			"bucket", cfg.ObjectStorage.Bucket,
			"region", cfg.ObjectStorage.Region,
		)
	} else {
		logger.Info("object storage is disabled for this environment")
	}

	authorizer := policy.NewEngine()
	var featureControlService featurecontrol.ServiceAPI
	var featureControlEnforcer featurecontrol.Enforcer
	var featureControlQuotas featurecontrol.QuotaResolver
	var lavieService *lavie.Service
	if pool != nil {
		catalog, err := featurecontrol.NewCatalog(featureControlGuardrails(cfg.FeatureControls))
		if err != nil {
			logger.Error("initialize feature control catalog", "error", err)
			return 1
		}
		featureControlRepository, err := featurecontrol.NewPostgresRepository(
			pool,
			cfg.Database.QueryTimeout,
			authorizer,
			catalog,
		)
		if err != nil {
			logger.Error("initialize feature control repository", "error", err)
			return 1
		}
		featureControlService, err = featurecontrol.NewService(
			featureControlRepository,
			catalog,
			time.Now,
		)
		if err != nil {
			logger.Error("initialize feature control service", "error", err)
			return 1
		}
		featureControlEnforcer = observability.ObserveFeatureControlEnforcer(
			featureControlRepository,
			metrics,
		)
		featureControlQuotas = featureControlRepository
		chat, moderation, lavieErr := lavie.NewProviders(cfg.Environment, cfg.Lavie)
		transcriber, speech, voiceManager, voiceErr := lavie.NewVoiceProviders(cfg.Environment, cfg.Lavie)
		if lavieErr == nil {
			lavieErr = voiceErr
		}
		if lavieErr == nil {
			lavieEnforcer := featureControlEnforcer
			// Only Lavie has a local upload data plane when B2 is absent.
			if objectStore == nil && !configuredFileUploadsDisabled && (cfg.Environment == "test" || cfg.Environment == "development") {
				localControls := cfg.FeatureControls
				localControls.DisableFileUploads = false
				localCatalog, err := featurecontrol.NewCatalog(featureControlGuardrails(localControls))
				if err != nil {
					logger.Error("initialize local Lavie feature catalog", "error", err)
					return 1
				}
				localRepo, err := featurecontrol.NewPostgresRepository(pool, cfg.Database.QueryTimeout, authorizer, localCatalog)
				if err != nil {
					logger.Error("initialize local Lavie feature repository", "error", err)
					return 1
				}
				lavieEnforcer = observability.ObserveFeatureControlEnforcer(localRepo, metrics)
			}
			store := lavie.NewStore(pool, lavieEnforcer, featureControlQuotas, cfg.Database.QueryTimeout)
			var objects lavie.AttachmentStorage
			if objectStore != nil {
				objects = objectStore
			}
			lavieService = lavie.NewService(store, cfg.Lavie, chat, moderation, metrics).
				WithVoiceProviders(transcriber, speech, voiceManager).
				WithAttachments(lavie.NewAttachmentService(store, cfg.Environment, objects))
			if imageProvider, ok := chat.(lavie.ImageProvider); ok {
				lavieService.WithImageProvider(imageProvider)
			}
			stopVoice := lavieService.StartVoiceRecovery(context.Background())
			defer stopVoice()
		} else if cfg.FeatureControls.EnableLavieAI {
			logger.Warn("Lavie provider configuration unavailable")
		}
	}
	var auditService audit.ServiceAPI
	if pool != nil {
		auditService, err = audit.NewService(
			pool,
			cfg.Database.QueryTimeout,
			authorizer,
			time.Now,
		)
		if err != nil {
			logger.Error("initialize audit service", "error", err)
			return 1
		}
	}
	var notificationService notification.ServiceAPI
	if pool != nil {
		notificationRepository, err := notification.NewPostgresRepository(
			pool,
			cfg.Database.QueryTimeout,
			featureControlEnforcer,
		)
		if err != nil {
			logger.Error("initialize notification repository", "error", err)
			return 1
		}
		notificationService, err = notification.NewService(notificationRepository, time.Now)
		if err != nil {
			logger.Error("initialize notification service", "error", err)
			return 1
		}
	}
	var conversationService conversation.ServiceAPI
	if pool != nil {
		conversationRepository, conversationErr := conversation.NewPostgresRepository(
			pool,
			cfg.Database.QueryTimeout,
			authorizer,
			featureControlEnforcer,
			conversation.WithInstantSpaceSharer(shareInstantStudySpace),
		)
		if conversationErr != nil {
			logger.Error("initialize conversation repository", "error", conversationErr)
			return 1
		}
		// ADR-0042: attachments use B2 when configured; bounded inline bytes
		// are allowed only outside staging/production so local preview and
		// CI work without credentials. Staging/production fail closed.
		attachmentStorage := conversation.AttachmentStorage{
			AllowInline: cfg.Environment != "staging" && cfg.Environment != "production",
		}
		if objectStore != nil {
			attachmentStorage.Store = objectStore
		}
		conversationService, conversationErr = conversation.NewService(
			conversationRepository,
			conversation.WithAttachmentStorage(attachmentStorage),
		)
		if conversationErr != nil {
			logger.Error("initialize conversation service", "error", conversationErr)
			return 1
		}
	}
	if lavieService != nil && conversationService != nil {
		lavieService.WithQuoteReader(conversationQuotes{conversationService})
	}
	var contentService content.ServiceAPI
	var contentRoomService *content.Service
	if pool != nil && objectStore != nil {
		contentRepository, contentErr := content.NewPostgresRepository(
			pool,
			cfg.Database.QueryTimeout,
			authorizer,
			featureControlEnforcer,
		)
		if contentErr != nil {
			logger.Error("initialize content repository", "error", contentErr)
			return 1
		}
		contentRoomService, contentErr = content.NewService(contentRepository, objectStore)
		if contentErr != nil {
			logger.Error("initialize content service", "error", contentErr)
			return 1
		}
		contentService = contentRoomService
	}
	var discoveryService discovery.ServiceAPI
	if pool != nil {
		discoveryRepository, discoveryErr := discovery.NewPostgresRepository(
			pool,
			cfg.Database.QueryTimeout,
		)
		if discoveryErr != nil {
			logger.Error("initialize discovery repository", "error", discoveryErr)
			return 1
		}
		discoveryService, discoveryErr = discovery.NewService(discoveryRepository)
		if discoveryErr != nil {
			logger.Error("initialize discovery service", "error", discoveryErr)
			return 1
		}
	}
	var classroomRepository *classroom.PostgresRepository
	var classroomAuthorizer *classroom.Service
	var classroomService classroom.ServiceAPI
	var classSessionService classroom.SessionServiceAPI
	var classSessionSeriesService classroom.SessionSeriesServiceAPI
	var classSessionParticipationService classroom.SessionParticipationServiceAPI
	var externalRSVPService classroom.ExternalRSVPServiceAPI
	var calendarService calendar.ServiceAPI
	var calendarSchedulingService calendar.SchedulingServiceAPI
	var availabilityPollService calendar.AvailabilityPollServiceAPI
	var calendarProtector *protecteddata.Protector
	if pool != nil {
		if cfg.CalendarProtectedData.Enabled {
			calendarProtector, err = protecteddata.New(protecteddata.Config{
				Key:        cfg.CalendarProtectedData.Key,
				KeyVersion: cfg.CalendarProtectedData.KeyVersion,
			})
			if err != nil {
				logger.Error("initialize Calendar protected data", "error", err)
				return 1
			}
			logger.Info(
				"Calendar protected data initialized",
				"key_version",
				calendarProtector.KeyVersion(),
			)
		} else {
			logger.Info("Calendar protected data is disabled for this environment")
		}
		classroomRepository = classroom.NewPostgresRepository(
			pool,
			cfg.Database.QueryTimeout,
			authorizer,
			featureControlEnforcer,
		).WithRecurrenceObserver(metrics).WithCalendarProtectedData(calendarProtector)
		classroomAuthorizer, err = classroom.NewService(
			classroomRepository,
			authorizer,
		)
		if err != nil {
			logger.Error("initialize classroom service", "error", err)
			return 1
		}
		classroomService = classroomAuthorizer
		classSessionService, err = classroom.NewSessionService(
			classroomRepository,
			classroomAuthorizer,
			classroom.SessionServiceConfig{Clock: time.Now},
		)
		if err != nil {
			logger.Error("initialize class session service", "error", err)
			return 1
		}
		classSessionSeriesService, err = classroom.NewSessionSeriesService(
			classroomRepository,
			classroomAuthorizer,
			time.Now,
		)
		if err != nil {
			logger.Error("initialize recurring class session service", "error", err)
			return 1
		}
		classSessionParticipationService, err = classroom.NewSessionParticipationService(
			classroomRepository,
			classroomAuthorizer,
			classroom.SessionParticipationServiceConfig{Clock: time.Now},
		)
		if err != nil {
			logger.Error("initialize class session participation service", "error", err)
			return 1
		}
		externalRSVPService, err = classroom.NewExternalRSVPService(
			classroomRepository,
			classroomAuthorizer,
			time.Now,
		)
		if err != nil {
			logger.Error("initialize external calendar RSVP service", "error", err)
			return 1
		}
		calendarRepository, err := calendar.NewPostgresRepository(
			pool,
			cfg.Database.QueryTimeout,
			authorizer,
		)
		if err != nil {
			logger.Error("initialize calendar repository", "error", err)
			return 1
		}
		calendarRepository.WithRecurrenceObserver(metrics)
		calendarService, err = calendar.NewService(calendarRepository, time.Now)
		if err != nil {
			logger.Error("initialize calendar service", "error", err)
			return 1
		}
		if lavieService != nil {
			lavieService.WithLearningDomains(httpapi.NewLavieDomains(calendarService, classroomService, conversationService, authorizer, featureControlEnforcer, cfg.Database.QueryTimeout))
		}
		calendarSchedulingRepository, err := calendar.NewPostgresSchedulingRepository(
			pool,
			cfg.Database.QueryTimeout,
			authorizer,
			featureControlEnforcer,
		)
		if err != nil {
			logger.Error("initialize calendar scheduling repository", "error", err)
			return 1
		}
		calendarSchedulingService, err = calendar.NewSchedulingService(
			calendarSchedulingRepository,
			time.Now,
		)
		if err != nil {
			logger.Error("initialize calendar scheduling service", "error", err)
			return 1
		}
		if calendarProtector != nil {
			availabilityPollRepository, pollErr := calendar.NewPostgresAvailabilityPollRepository(
				pool,
				cfg.Database.QueryTimeout,
				authorizer,
				featureControlEnforcer,
				calendarProtector,
				classroomRepository,
				cfg.WebOrigin,
				time.Now,
			)
			if pollErr != nil {
				logger.Error("initialize availability poll repository", "error", pollErr)
				return 1
			}
			availabilityPollService, pollErr = calendar.NewAvailabilityPollService(
				availabilityPollRepository, time.Now,
			)
			if pollErr != nil {
				logger.Error("initialize availability poll service", "error", pollErr)
				return 1
			}
		}
	}
	var mediaLifecycleRepository *media.PostgresLifecycleRepository
	var mediaLifecycleService media.LifecycleServiceAPI
	var collaborationService collaboration.ServiceAPI
	var collaborationInternalService collaboration.InternalServiceAPI
	var codeWorkspaceService collaboration.CodeWorkspaceServiceAPI
	var pdfPresentationService collaboration.PdfPresentationServiceAPI
	var codeLibraryService collaboration.CodeLibraryServiceAPI
	if pool != nil && classroomRepository != nil {
		var mediaLifecycleErr error
		mediaLifecycleRepository, mediaLifecycleErr = media.NewPostgresLifecycleRepository(
			pool,
			cfg.Database.QueryTimeout,
			authorizer,
			featureControlEnforcer,
			classroomRepository,
		)
		if mediaLifecycleErr != nil {
			logger.Error("initialize media lifecycle repository", "error", mediaLifecycleErr)
			return 1
		}
		mediaLifecycleService, mediaLifecycleErr = media.NewLifecycleService(
			mediaLifecycleRepository,
			media.LifecycleServiceConfig{Clock: time.Now},
		)
		if mediaLifecycleErr != nil {
			logger.Error("initialize media lifecycle service", "error", mediaLifecycleErr)
			return 1
		}
		// ROOM-TOOLS-FILES-01A: room documents re-derive room authority from
		// the same MediaSpace projection the classroom tools use.
		if contentRoomService != nil {
			contentRoomService.UseSpaceAuthority(mediaLifecycleService)
		}
		// ROOM-TOOLS-CODE-03A: the snippet library and scratchpads need no
		// collaboration runtime; both feature keys gate them per tenant.
		if featureControlEnforcer != nil {
			codeLibraryRepository, codeLibraryErr := collaboration.NewPostgresCodeLibraryRepository(
				pool,
				cfg.Database.QueryTimeout,
				featureControlEnforcer,
			)
			if codeLibraryErr != nil {
				logger.Error("initialize code library repository", "error", codeLibraryErr)
				return 1
			}
			codeLibraryControlPlane, codeLibraryErr := collaboration.NewCodeLibraryService(
				codeLibraryRepository,
				mediaLifecycleService,
				collaboration.CodeLibraryServiceConfig{NewID: uuid.New},
			)
			if codeLibraryErr != nil {
				logger.Error("initialize code library service", "error", codeLibraryErr)
				return 1
			}
			codeLibraryService = codeLibraryControlPlane
		}
		if cfg.Collaboration.Enabled {
			collaborationRepository, collaborationErr := collaboration.NewPostgresRepository(
				pool,
				cfg.Database.QueryTimeout,
				collaboration.PostgresRepositoryConfig{Controls: featureControlEnforcer, Quotas: featureControlQuotas},
			)
			if collaborationErr != nil {
				logger.Error("initialize whiteboard repository", "error", collaborationErr)
				return 1
			}
			artifactWorkflow, collaborationErr := collaboration.NewPostgresArtifactWorkflow(
				pool,
				collaboration.PostgresArtifactWorkflowConfig{
					QueryTimeout: cfg.Database.QueryTimeout,
					Clock:        time.Now,
					NewID:        uuid.New,
					Controls:     featureControlEnforcer,
				},
			)
			if collaborationErr != nil {
				logger.Error("initialize whiteboard artifact workflow", "error", collaborationErr)
				return 1
			}
			var grantBroker collaboration.GrantBroker
			var codeGrantBroker collaboration.CodeWorkspaceGrantBroker
			if cfg.Collaboration.BrokerEnabled {
				var memoryBroker *collaboration.MemoryGrantBroker
				memoryBroker, collaborationErr = collaboration.NewMemoryGrantBroker(
					collaboration.MemoryGrantBrokerConfig{
						Clock:       time.Now,
						GrantTTL:    cfg.Collaboration.GrantTTL,
						ProviderURL: cfg.Collaboration.ProviderURL,
					},
				)
				if collaborationErr != nil {
					logger.Error("initialize whiteboard grant broker", "error", collaborationErr)
					return 1
				}
				// One process-local broker serves both document kinds so a
				// credential is consumed exactly once, whatever its kind.
				grantBroker, codeGrantBroker = memoryBroker, memoryBroker
			}
			collaborationControlPlane, collaborationErr := collaboration.NewService(
				collaborationRepository,
				mediaLifecycleService,
				grantBroker,
				artifactWorkflow,
				collaboration.ServiceConfig{Clock: time.Now, NewID: uuid.New, RuntimeMode: collaboration.RuntimeMode(cfg.Collaboration.RuntimeMode)},
			)
			if collaborationErr != nil {
				logger.Error("initialize whiteboard control plane", "error", collaborationErr)
				return 1
			}
			collaborationService = collaborationControlPlane
			codeWorkspaceRepository, collaborationErr := collaboration.NewPostgresCodeWorkspaceRepository(
				pool,
				cfg.Database.QueryTimeout,
				collaboration.PostgresRepositoryConfig{Controls: featureControlEnforcer, Quotas: featureControlQuotas},
			)
			if collaborationErr != nil {
				logger.Error("initialize code workspace repository", "error", collaborationErr)
				return 1
			}
			codeWorkspaceControlPlane, collaborationErr := collaboration.NewCodeWorkspaceService(
				codeWorkspaceRepository,
				mediaLifecycleService,
				codeGrantBroker,
				collaboration.ServiceConfig{Clock: time.Now, NewID: uuid.New, RuntimeMode: collaboration.RuntimeMode(cfg.Collaboration.RuntimeMode)},
			)
			if collaborationErr != nil {
				logger.Error("initialize code workspace control plane", "error", collaborationErr)
				return 1
			}
			codeWorkspaceService = codeWorkspaceControlPlane
			// ROOM-TOOLS-FILES-02A: PDF presentation needs the room document
			// library to bind a presentation to an exact ready storage version.
			var pdfPresentationControlPlane *collaboration.PdfPresentationService
			if contentRoomService != nil {
				pdfPresentationRepository, pdfErr := collaboration.NewPostgresPdfPresentationRepository(
					pool,
					cfg.Database.QueryTimeout,
					collaboration.PostgresRepositoryConfig{Controls: featureControlEnforcer, Quotas: featureControlQuotas},
				)
				if pdfErr != nil {
					logger.Error("initialize pdf presentation repository", "error", pdfErr)
					return 1
				}
				pdfPresentationControlPlane, pdfErr = collaboration.NewPdfPresentationService(
					pdfPresentationRepository,
					mediaLifecycleService,
					pdfRoomDocumentResolver{documents: contentRoomService},
					codeGrantBroker,
					collaboration.ServiceConfig{Clock: time.Now, NewID: uuid.New, RuntimeMode: collaboration.RuntimeMode(cfg.Collaboration.RuntimeMode)},
				)
				if pdfErr != nil {
					logger.Error("initialize pdf presentation control plane", "error", pdfErr)
					return 1
				}
				pdfPresentationService = pdfPresentationControlPlane
			}
			if cfg.Collaboration.BrokerEnabled {
				router := collaboration.NewInternalKindRouter(
					collaborationControlPlane, codeWorkspaceControlPlane,
				)
				if pdfPresentationControlPlane != nil {
					router.WithPDFAnnotations(pdfPresentationControlPlane)
				}
				collaborationInternalService = router
				logger.Info("whiteboard one-time grant broker initialized")
			} else {
				logger.Info("whiteboard one-time grant broker is deployment-force-off")
			}
			logger.Info("whiteboard control plane initialized")
		} else {
			logger.Info("whiteboard control plane is deployment-force-off")
		}
	}

	var identityService identity.ServiceAPI
	var schoolSSO httpapi.SchoolSSOAdmin
	var enrollmentService classroom.EnrollmentServiceAPI
	if cfg.Authentication.Enabled {
		if pool == nil {
			logger.Error("authentication requires a configured database")
			return 1
		}
		crypto, err := identity.NewCrypto(cfg.Authentication.SessionKey)
		if err != nil {
			logger.Error("initialize identity cryptography", "error", err)
			return 1
		}
		provider, err := configuredIdentityProvider(context.Background(), cfg.Authentication)
		if err != nil {
			logger.Error("initialize OIDC provider", "error", err)
			return 1
		}
		repository := identity.NewPostgresRepository(pool, cfg.Database.QueryTimeout, authorizer, featureControlEnforcer)
		repository.SetPasskeysEnabled(cfg.Authentication.PasskeysAvailable())
		repository.SetLoginMethodAvailability(phoneLoginAvailable(cfg.Authentication), cfg.Authentication.PasswordEnabled,
			cfg.Authentication.EmailCodeEnabled && cfg.Authentication.EmailSender != "" && cfg.Authentication.EmailSender != "disabled",
			cfg.Authentication.PhoneStaleAfter)
		var mfaService *identity.NativeAuthService
		if cfg.Authentication.MFATOTPEnabled || cfg.Authentication.SSODomainsEnabled {
			var ok bool
			mfaService, ok = authFoundation.native.(*identity.NativeAuthService)
			if !ok || mfaService == nil {
				logger.Error("account assurance and school SSO require the native authentication service")
				return 1
			}
		}
		repository.ConfigureAccountAssurance(mfaService, cfg.Authentication.RequireAdminMFA)
		var schoolDomains identity.SSORealmDiscoverer
		if cfg.Authentication.SSODomainsEnabled {
			schoolDomains = mfaService
			mfaService.ConfigureSSOMemberCapacity(featureControlEnforcer)
			schoolSSO = identity.NewSchoolSSOService(mfaService, schoolSSOResolver(cfg.Authentication), cfg.Authentication.ProviderGoogleEnabled, cfg.Authentication.ProviderMicrosoftEnabled)
		}
		configuredService, err := identity.NewService(
			repository,
			provider,
			crypto,
			authorizer,
			identity.ServiceConfig{
				RequireAdminMFA:         cfg.Authentication.RequireAdminMFA,
				FlowTTL:                 cfg.Authentication.FlowTTL,
				SessionTTL:              cfg.Authentication.SessionTTL,
				SessionAbsoluteTTL:      cfg.Authentication.SessionAbsoluteTTL,
				MembershipInvitationTTL: cfg.Authentication.MembershipInvitationTTL,
			},
			time.Now,
		)
		if err != nil {
			logger.Error("initialize identity service", "error", err)
			return 1
		}
		registry, err := configuredFederationRegistry(context.Background(), cfg, provider)
		if err != nil {
			logger.Error("initialize federation registry")
			return 1
		}
		if err := configuredService.ConfigureFederation(registry, identity.FederationConfig{
			SchoolDomains: schoolDomains,
			SignupEnabled: cfg.Authentication.SignupEnabled, LegalTermsVersion: cfg.Authentication.LegalTermsVersion,
		}); err != nil {
			logger.Error("initialize federation service")
			return 1
		}
		if authFoundation.native != nil {
			authFoundation.native.ConfigureRegistrationProviders(registry)
		}
		var avatarStore identity.AvatarObjectStore
		if objectStore != nil {
			avatarStore = objectStore
		}
		configuredService.ConfigureAvatarStorage(
			avatarStore,
			cfg.Environment == "development" || cfg.Environment == "test",
		)
		identityService = configuredService
		enrollmentService, err = classroom.NewEnrollmentService(
			classroomRepository,
			classroomAuthorizer,
			authorizer,
			crypto,
			time.Now,
		)
		if err != nil {
			logger.Error("initialize class enrollment service", "error", err)
			return 1
		}
		logger.Info("authentication initialized", "oidc_enabled", cfg.Authentication.OIDCEnabled)
	} else {
		logger.Info("authentication is disabled for this environment")
	}

	var mediaService media.ServiceAPI
	var mediaJoinAttemptService media.JoinAttemptServiceAPI
	var mediaLobbyService media.LobbyServiceAPI
	var mediaSignalService media.MediaSignalServiceAPI
	var mediaModerationService media.ModerationServiceAPI
	var mediaDiagnosticService media.DiagnosticServiceAPI
	var mediaProviderEffectReconciler *media.DurableProviderEffectReconciler
	var mediaCredentialService media.InstanceCredentialServiceAPI
	var mediaWebhookProcessor media.WebhookProcessor
	var liveKitWebhook media.WebhookVerifier
	if cfg.LiveKit.Enabled {
		if pool == nil || classroomService == nil || mediaLifecycleRepository == nil ||
			mediaLifecycleService == nil {
			logger.Error("LiveKit requires configured database, classroom, and media lifecycle services")
			return 1
		}
		issuer, err := media.NewLiveKitTokenIssuer(cfg.LiveKit.APIKey, cfg.LiveKit.APISecret)
		if err != nil {
			logger.Error("initialize LiveKit token issuer", "error", err)
			return 1
		}
		liveKitWebhook, err = media.NewLiveKitWebhookVerifier(
			cfg.LiveKit.APIKey,
			cfg.LiveKit.APISecret,
		)
		if err != nil {
			logger.Error("initialize LiveKit webhook verifier", "error", err)
			return 1
		}
		legacyMediaService, err := media.NewService(
			classroomService,
			authorizer,
			issuer,
			media.NewSlogEventSink(logger),
			media.NewPostgresRepository(pool, cfg.Database.QueryTimeout),
			media.ServiceConfig{
				ServerURL: cfg.LiveKit.URL,
				TokenTTL:  cfg.LiveKit.TokenTTL,
				Clock:     time.Now,
			},
		)
		if err != nil {
			logger.Error("initialize classroom media service", "error", err)
			return 1
		}
		instanceRepository, err := media.NewPostgresInstanceRepository(
			mediaLifecycleRepository,
			uuid.New,
		)
		if err != nil {
			logger.Error("initialize room-instance media repository", "error", err)
			return 1
		}
		roomProvider, err := media.NewLiveKitRoomProvider(
			cfg.LiveKit.URL,
			cfg.LiveKit.APIKey,
			cfg.LiveKit.APISecret,
		)
		if err != nil {
			logger.Error("initialize LiveKit room provider", "error", err)
			return 1
		}
		mediaLifecycleService, err = media.NewProviderLifecycleService(
			mediaLifecycleService,
			instanceRepository,
			roomProvider,
			time.Now,
		)
		if err != nil {
			logger.Error("initialize provider-backed media lifecycle", "error", err)
			return 1
		}
		mediaService, err = media.NewLegacyCompatibleService(
			legacyMediaService,
			instanceRepository,
		)
		if err != nil {
			logger.Error("initialize legacy media compatibility gate", "error", err)
			return 1
		}
		mediaCredentialService, err = media.NewInstanceCredentialService(
			instanceRepository,
			issuer,
			media.ServiceConfig{
				ServerURL: cfg.LiveKit.URL,
				TokenTTL:  cfg.LiveKit.TokenTTL,
				Clock:     time.Now,
			},
		)
		if err != nil {
			logger.Error("initialize room-instance media credentials", "error", err)
			return 1
		}
		mediaJoinAttemptService, err = media.NewJoinAttemptService(instanceRepository, time.Now)
		if err != nil {
			logger.Error("initialize room-instance join attempts", "error", err)
			return 1
		}
		diagnosticRepository, err := media.NewPostgresDiagnosticRepository(mediaLifecycleRepository)
		if err != nil {
			logger.Error("initialize media diagnostics repository", "error", err)
			return 1
		}
		mediaDiagnosticService, err = media.NewDiagnosticService(diagnosticRepository, time.Now)
		if err != nil {
			logger.Error("initialize media diagnostics service", "error", err)
			return 1
		}
		lobbyRepository, err := media.NewPostgresLobbyRepository(mediaLifecycleRepository)
		if err != nil {
			logger.Error("initialize media lobby repository", "error", err)
			return 1
		}
		mediaLobbyService, err = media.NewLobbyService(
			lobbyRepository,
			media.LobbyServiceConfig{Clock: time.Now},
		)
		if err != nil {
			logger.Error("initialize media lobby service", "error", err)
			return 1
		}
		signalRepository, err := media.NewPostgresMediaSignalRepository(
			mediaLifecycleRepository,
			uuid.New,
		)
		if err != nil {
			logger.Error("initialize media signal repository", "error", err)
			return 1
		}
		mediaSignalService, err = media.NewMediaSignalService(signalRepository)
		if err != nil {
			logger.Error("initialize media signal service", "error", err)
			return 1
		}
		moderationRepository, err := media.NewPostgresModerationRepository(mediaLifecycleRepository)
		if err != nil {
			logger.Error("initialize media moderation repository", "error", err)
			return 1
		}
		mediaModerationService, err = media.NewModerationService(
			moderationRepository,
			roomProvider,
			time.Now,
		)
		if err != nil {
			logger.Error("initialize media moderation service", "error", err)
			return 1
		}
		providerEffectRepository, err := media.NewPostgresProviderEffectRepository(
			mediaLifecycleRepository,
		)
		if err != nil {
			logger.Error("initialize durable media provider effects", "error", err)
			return 1
		}
		mediaProviderEffectReconciler, err = media.NewDurableProviderEffectReconciler(
			providerEffectRepository,
			roomProvider,
			roomProvider,
			time.Now,
		)
		if err != nil {
			logger.Error("initialize media provider effect reconciler", "error", err)
			return 1
		}
		mediaWebhookProcessor, err = media.NewProviderWebhookService(
			instanceRepository,
			mediaService,
			time.Now,
		)
		if err != nil {
			logger.Error("initialize room-instance webhook processor", "error", err)
			return 1
		}
		logger.Info(
			"LiveKit classroom media initialized",
			"token_ttl", cfg.LiveKit.TokenTTL,
		)
	} else {
		logger.Info("LiveKit classroom media is disabled for this environment")
	}

	var roomDocumentService content.RoomDocumentServiceAPI
	if contentRoomService != nil {
		roomDocumentService = contentRoomService
	}
	handler := httpapi.NewHandlerWithOptions(cfg, logger, httpapi.Options{
		Metrics:               metrics,
		Tracer:                observability.NoopTracer{},
		Readiness:             readiness,
		Identity:              identityService,
		Classroom:             classroomService,
		ClassSessions:         classSessionService,
		ClassSessionSeries:    classSessionSeriesService,
		SessionParticipation:  classSessionParticipationService,
		ExternalRSVP:          externalRSVPService,
		Calendar:              calendarService,
		CalendarScheduling:    calendarSchedulingService,
		AvailabilityPolls:     availabilityPollService,
		Enrollment:            enrollmentService,
		Audit:                 auditService,
		FeatureControls:       featureControlService,
		Lavie:                 lavieService,
		Notifications:         notificationService,
		Conversations:         conversationService,
		Content:               contentService,
		RoomDocuments:         roomDocumentService,
		Discovery:             discoveryService,
		Collaboration:         collaborationService,
		CollaborationInternal: collaborationInternalService,
		CodeWorkspaces:        codeWorkspaceService,
		PdfPresentations:      pdfPresentationService,
		CodeLibrary:           codeLibraryService,
		CollaborationToken:    cfg.Collaboration.RuntimeToken,
		CollaborationMode:     cfg.Collaboration.RuntimeMode,
		InvitationRateLimiter: invitationRateLimiter,
		AuthRateLimiter:       authRateLimiter,
		AuthInbox:             authFoundation.inbox,
		NativeAuth:            authFoundation.native,
		SchoolSSO:             schoolSSO,
		Media:                 mediaService,
		MediaSpaces:           mediaLifecycleService,
		MediaJoinAttempts:     mediaJoinAttemptService,
		MediaLobby:            mediaLobbyService,
		MediaSignals:          mediaSignalService,
		MediaModeration:       mediaModerationService,
		MediaDiagnostics:      mediaDiagnosticService,
		MediaCredentials:      mediaCredentialService,
		MediaWebhooks:         mediaWebhookProcessor,
		LiveKitWebhook:        liveKitWebhook,
		RemoteAddressResolver: remoteAddressResolver,
	})
	server := httpserver.New(cfg, handler)

	listener, err := net.Listen("tcp", server.Addr)
	if err != nil {
		logger.Error("listen for HTTP", "address", server.Addr, "error", err)
		return 1
	}

	ctx, stop := signal.NotifyContext(
		context.Background(),
		os.Interrupt,
		syscall.SIGTERM,
	)
	defer stop()
	if contentRoomService != nil {
		// ROOM-TOOLS-FILES-01A: bounded SKIP LOCKED recovery for viewer files
		// left uploaded/processing by a restart or transient storage error.
		go contentRoomService.RunVerificationRecovery(ctx, time.Minute, func(error) {
			logger.Warn(
				"content readiness verification recovery failed",
				"error_code", "content_verification_recovery_failed",
			)
		})
		go contentRoomService.RunRetentionCleanup(ctx, 5*time.Minute, func(error) {
			logger.Warn("room document retention cleanup failed", "error_code", "room_document_retention_cleanup_failed")
		})
	}
	if mediaProviderEffectReconciler != nil {
		go mediaProviderEffectReconciler.Run(ctx, 2*time.Second, func(error) {
			logger.Warn(
				"media provider effect reconciliation failed",
				"error_code", "provider_effect_reconcile_failed",
			)
		})
	}

	if err := httpserver.Run(ctx, server, listener, logger, cfg.ShutdownTimeout); err != nil {
		logger.Error("core API stopped with error", "error", err)
		return 1
	}

	return 0
}

// schoolSSOResolver returns nil (the system resolver, i.e. public DNS) unless
// configuration validated AUTH_E2E_DNS_UDP_ADDR, which only APP_ENV=test
// accepts as 127.0.0.1:<port>. The loopback resolver still runs Go's own DNS
// client, so the production TXT parsing path is exercised end to end.
func schoolSSOResolver(auth config.AuthenticationConfig) identity.DNSTXTResolver {
	address := auth.E2EDNSUDPAddr
	if address == "" {
		return nil
	}
	return &net.Resolver{PreferGo: true, Dial: func(ctx context.Context, network, _ string) (net.Conn, error) {
		var dialer net.Dialer
		return dialer.DialContext(ctx, network, address)
	}}
}

func featureControlGuardrails(configuration config.FeatureControlConfig) featurecontrol.Guardrails {
	forcedOff := make(map[featurecontrol.FeatureKey]bool, 9)
	if !configuration.EnableLavieAI {
		forcedOff[featurecontrol.FeatureLavieAI] = true
	}
	if configuration.DisableMembershipInvitations {
		forcedOff[featurecontrol.FeatureMembershipInvitations] = true
	}
	if configuration.DisableClassManagement {
		forcedOff[featurecontrol.FeatureClassManagement] = true
	}
	if configuration.DisableClassInviteLinks {
		forcedOff[featurecontrol.FeatureClassInviteLinks] = true
	}
	if configuration.DisableClassSessionScheduling {
		forcedOff[featurecontrol.FeatureClassSessionScheduling] = true
	}
	if configuration.DisableAvailabilityPolls {
		forcedOff[featurecontrol.FeatureAvailabilityPolls] = true
	}
	if configuration.DisableConversations {
		forcedOff[featurecontrol.FeatureConversations] = true
	}
	if configuration.DisableFileUploads {
		forcedOff[featurecontrol.FeatureFileUploads] = true
	}
	if !configuration.EnableClassSessionRecurrence {
		forcedOff[featurecontrol.FeatureClassSessionRecurrence] = true
	}
	if !configuration.EnableInAppNotifications {
		forcedOff[featurecontrol.FeatureInAppNotifications] = true
	}
	if !configuration.EnableClassroomMediaRooms {
		forcedOff[featurecontrol.FeatureClassroomMediaRooms] = true
	}
	if !configuration.EnableInstantStudyRooms {
		forcedOff[featurecontrol.FeatureInstantStudyRooms] = true
	}
	if !configuration.EnableClassroomWhiteboards {
		forcedOff[featurecontrol.FeatureClassroomWhiteboards] = true
	}
	if configuration.DisableClassroomCodeTool {
		forcedOff[featurecontrol.FeatureClassroomCodeTool] = true
	}
	if !configuration.EnableClassroomCodeCollaboration {
		forcedOff[featurecontrol.FeatureClassroomCodeCollaboration] = true
	}
	if !configuration.EnableCodeSnippetLibrary {
		forcedOff[featurecontrol.FeatureCodeSnippetLibrary] = true
	}
	if !configuration.EnableClassroomFilesTool {
		forcedOff[featurecontrol.FeatureClassroomFilesTool] = true
	}
	if !configuration.EnableClassroomPDFCollaboration {
		forcedOff[featurecontrol.FeatureClassroomPDFCollaboration] = true
	}

	tenantQuotaCeilings := map[featurecontrol.QuotaKey]map[uuid.UUID]int64{}
	if len(configuration.ClassroomWhiteboardCanaryTenantIDs) == 1 {
		tenantID := configuration.ClassroomWhiteboardCanaryTenantIDs[0]
		tenantQuotaCeilings = p518InternalCanaryQuotaCeilings(tenantID)
	}
	if configuration.EnableClassroomWhiteboardRamp &&
		len(configuration.ClassroomWhiteboardCanaryTenantIDs) == 2 {
		tenantQuotaCeilings = p520RampQuotaCeilings(
			configuration.ClassroomWhiteboardCanaryTenantIDs,
		)
	}
	if configuration.EnableClassroomWhiteboardRollout {
		tenantQuotaCeilings = map[featurecontrol.QuotaKey]map[uuid.UUID]int64{}
	}

	guardrails := featurecontrol.Guardrails{
		ForcedOffFeatures: forcedOff,
		TenantAllowlists: map[featurecontrol.FeatureKey][]uuid.UUID{
			featurecontrol.FeatureClassroomWhiteboards: append(
				[]uuid.UUID(nil),
				configuration.ClassroomWhiteboardCanaryTenantIDs...,
			),
		},
		QuotaCeilings: map[featurecontrol.QuotaKey]int64{
			featurecontrol.QuotaMembers:                                    int64(configuration.MaxMembers),
			featurecontrol.QuotaActiveClasses:                              int64(configuration.MaxActiveClasses),
			featurecontrol.QuotaInviteCreationsPerHour:                     int64(configuration.MaxInviteCreationsPerHour),
			featurecontrol.QuotaActiveAvailabilityPolls:                    int64(configuration.MaxActiveAvailabilityPolls),
			featurecontrol.QuotaAvailabilityPollRangeDays:                  int64(configuration.MaxAvailabilityPollRangeDays),
			featurecontrol.QuotaAvailabilityPollSlots:                      int64(configuration.MaxAvailabilityPollSlots),
			featurecontrol.QuotaAvailabilityPollParticipants:               int64(configuration.MaxAvailabilityPollParticipants),
			featurecontrol.QuotaAvailabilityPollCreationsPerHour:           int64(configuration.MaxAvailabilityPollCreationsPerHour),
			featurecontrol.QuotaAvailabilityPollCapabilityCreationsPerHour: int64(configuration.MaxAvailabilityPollCapabilityCreationsPerHour),
			featurecontrol.QuotaActiveStudyMeetings:                        int64(configuration.MaxActiveStudyMeetings),
			featurecontrol.QuotaStudyMeetingCreationsPerHour:               int64(configuration.MaxStudyMeetingCreationsPerHour),
			featurecontrol.QuotaMessagesPerTenant:                          int64(configuration.MaxMessagesPerTenant),
			featurecontrol.QuotaMessageSendsPerHour:                        int64(configuration.MaxMessageSendsPerHour),
			featurecontrol.QuotaFilesPerTenant:                             int64(configuration.MaxFilesPerTenant),
			featurecontrol.QuotaFileBytesPerTenant:                         int64(configuration.MaxFileBytesPerTenant),
			featurecontrol.QuotaSingleFileBytes:                            int64(configuration.MaxSingleFileBytes),
			featurecontrol.QuotaFileUploadIntentsPerHour:                   int64(configuration.MaxFileUploadIntentsPerHour),
			featurecontrol.QuotaActiveMediaSpaces:                          int64(configuration.MaxActiveMediaSpaces),
			featurecontrol.QuotaMediaParticipantsPerSpace:                  int64(configuration.MaxMediaParticipantsPerSpace),
			featurecontrol.QuotaActiveMediaParticipants:                    int64(configuration.MaxActiveMediaParticipants),
			featurecontrol.QuotaMediaSpaceStartsPerHour:                    int64(configuration.MaxMediaSpaceStartsPerHour),
			featurecontrol.QuotaWhiteboardDocumentsPerTenant:               int64(configuration.MaxWhiteboardDocumentsPerTenant),
			featurecontrol.QuotaWhiteboardConnectionsPerTenant:             int64(configuration.MaxWhiteboardConnectionsPerTenant),
			featurecontrol.QuotaWhiteboardStorageBytesPerTenant:            int64(configuration.MaxWhiteboardStorageBytesPerTenant),
			featurecontrol.QuotaWhiteboardOperationsPerMinute:              int64(configuration.MaxWhiteboardOperationsPerMinute),
		},
		TenantQuotaCeilings: tenantQuotaCeilings,
	}
	if configuration.EnableClassroomWhiteboardRollout &&
		len(configuration.ClassroomWhiteboardCanaryTenantIDs) == 0 {
		delete(guardrails.TenantAllowlists, featurecontrol.FeatureClassroomWhiteboards)
	}
	return guardrails
}

func p518InternalCanaryQuotaCeilings(tenantID uuid.UUID) map[featurecontrol.QuotaKey]map[uuid.UUID]int64 {
	return map[featurecontrol.QuotaKey]map[uuid.UUID]int64{
		featurecontrol.QuotaWhiteboardDocumentsPerTenant: {
			tenantID: 2,
		},
		featurecontrol.QuotaWhiteboardConnectionsPerTenant: {
			tenantID: 10,
		},
		featurecontrol.QuotaWhiteboardStorageBytesPerTenant: {
			tenantID: 64 * 1024 * 1024,
		},
		featurecontrol.QuotaWhiteboardOperationsPerMinute: {
			tenantID: 600,
		},
	}
}

func p520RampQuotaCeilings(tenantIDs []uuid.UUID) map[featurecontrol.QuotaKey]map[uuid.UUID]int64 {
	ceilings := map[featurecontrol.QuotaKey]map[uuid.UUID]int64{
		featurecontrol.QuotaWhiteboardDocumentsPerTenant:    {},
		featurecontrol.QuotaWhiteboardConnectionsPerTenant:  {},
		featurecontrol.QuotaWhiteboardStorageBytesPerTenant: {},
		featurecontrol.QuotaWhiteboardOperationsPerMinute:   {},
	}
	for _, tenantID := range tenantIDs {
		ceilings[featurecontrol.QuotaWhiteboardDocumentsPerTenant][tenantID] = 2
		ceilings[featurecontrol.QuotaWhiteboardConnectionsPerTenant][tenantID] = 10
		ceilings[featurecontrol.QuotaWhiteboardStorageBytesPerTenant][tenantID] = 64 * 1024 * 1024
		ceilings[featurecontrol.QuotaWhiteboardOperationsPerMinute][tenantID] = 600
	}
	return ceilings
}

func featureControlsWithRuntimePrerequisites(
	configuration config.FeatureControlConfig,
	calendarProtectedDataEnabled bool,
	objectStorageEnabled bool,
) config.FeatureControlConfig {
	if !calendarProtectedDataEnabled {
		configuration.DisableAvailabilityPolls = true
	}
	if !objectStorageEnabled {
		configuration.DisableFileUploads = true
	}
	return configuration
}

type conversationQuotes struct {
	service interface {
		GetMessageContext(context.Context, conversation.AccessContext, uuid.UUID, uuid.UUID, conversation.MessageContextInput) (conversation.MessageContextWindow, error)
	}
}

func (reader conversationQuotes) ReadQuote(ctx context.Context, a lavie.Actor, ref lavie.QuoteRef) (lavie.QuoteSource, error) {
	access := conversation.AccessContext{
		TenantID: a.Tenant, ActorID: a.User, MembershipActive: true,
		OrganizationRoles: []policy.OrganizationRole{policy.OrganizationRole(a.OrganizationRole)},
	}
	window, err := reader.service.GetMessageContext(ctx, access, ref.ConversationID, ref.MessageID, conversation.MessageContextInput{})
	if errors.Is(err, conversation.ErrNotFound) || errors.Is(err, conversation.ErrMessageNotFound) || errors.Is(err, conversation.ErrAccessDenied) {
		return lavie.QuoteSource{}, lavie.ErrMissing
	}
	if err != nil {
		return lavie.QuoteSource{}, err
	}
	for _, m := range window.Items {
		if m.ID != ref.MessageID || m.ConversationID != ref.ConversationID {
			continue
		}
		if m.State != conversation.MessageStateActive {
			return lavie.QuoteSource{}, lavie.ErrMessageUnavailable
		}
		if m.Content == nil || strings.TrimSpace(*m.Content) == "" {
			return lavie.QuoteSource{}, lavie.ErrInvalid
		}
		body := strings.TrimSpace(*m.Content)
		kind := "text"
		opening, rest, multiline := strings.Cut(body, "\n")
		fenceLen := len(opening) - len(strings.TrimLeft(opening, "`"))
		if multiline && fenceLen >= 3 {
			code, closing, found := strings.Cut(rest, "\n"+opening[:fenceLen])
			if found && strings.TrimSpace(closing) == "" {
				kind, body = "code", code
			}
		}
		return lavie.QuoteSource{Kind: kind, Text: body, AuthorName: m.Author.DisplayName}, nil
	}
	return lavie.QuoteSource{}, lavie.ErrMissing
}

// shareInstantStudySpace adapts the media instant-space share to the
// conversation card contract (MSG-COMPOSER-TOOLS-01).
func shareInstantStudySpace(
	ctx context.Context,
	transaction pgx.Tx,
	tenantID, spaceID, ownerID uuid.UUID,
	recipientIDs []uuid.UUID,
	now time.Time,
) error {
	_, err := media.ShareInstantStudySpace(
		ctx, transaction, tenantID, spaceID, ownerID, recipientIDs, now,
	)
	if errors.Is(err, media.ErrInstantShareUnavailable) {
		return conversation.ErrEmbedUnavailable
	}
	return err
}
