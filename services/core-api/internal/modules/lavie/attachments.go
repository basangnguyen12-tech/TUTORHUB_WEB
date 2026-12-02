package lavie

import (
	"context"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"io"
	"mime"
	"net/http"
	"path"
	"strconv"
	"strings"
	"time"
	"unicode"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/tutorhub-v2/core-api/internal/modules/featurecontrol"
	"github.com/tutorhub-v2/core-api/internal/platform/objectstorage"
	"github.com/tutorhub-v2/core-api/internal/policy"
)

const (
	attachmentUploadTTL   = 15 * time.Minute
	attachmentDownloadTTL = 2 * time.Minute
	attachmentTextLimit   = 200 << 10
)

var ErrStorageUnavailable = errors.New("Lavie attachment storage unavailable")

type AttachmentError struct{ Code string }

func (e *AttachmentError) Error() string  { return e.Code }
func attachmentFailure(code string) error { return &AttachmentError{Code: code} }

type Attachment struct {
	ID          uuid.UUID `json:"id"`
	Kind        string    `json:"kind"`
	DisplayName string    `json:"display_name"`
	MediaType   string    `json:"media_type"`
	SizeBytes   int64     `json:"size_bytes"`
	WidthPx     *int      `json:"width_px,omitempty"`
	HeightPx    *int      `json:"height_px,omitempty"`
	PageCount   *int      `json:"page_count,omitempty"`
	Status      string    `json:"status"`
	Version     int64     `json:"version"`
}

type AttachmentIntentInput struct {
	ClientAttachmentID uuid.UUID  `json:"client_attachment_id"`
	Kind               string     `json:"kind"`
	DisplayName        string     `json:"display_name"`
	DeclaredMediaType  string     `json:"declared_media_type"`
	ExpectedSizeBytes  int64      `json:"expected_size_bytes"`
	ChecksumSHA256     string     `json:"checksum_sha256"`
	ParentAttachmentID *uuid.UUID `json:"parent_attachment_id,omitempty"`
	PageNumber         *int       `json:"page_number,omitempty"`
}

type AttachmentFinalizeInput struct {
	ExpectedVersion  int64   `json:"expected_version"`
	StorageVersionID string  `json:"storage_version_id,omitempty"`
	ExtractedText    *string `json:"extracted_text,omitempty"`
	PageCount        *int    `json:"page_count,omitempty"`
}

type AttachmentUpload struct {
	Method             string            `json:"method"`
	URL                string            `json:"url"`
	ExpiresAt          time.Time         `json:"expires_at"`
	ContentLengthBytes int64             `json:"content_length_bytes"`
	RequiredHeaders    map[string]string `json:"required_headers"`
}
type AttachmentIntent struct {
	Attachment Attachment       `json:"attachment"`
	Upload     AttachmentUpload `json:"upload"`
}
type AttachmentDownload struct {
	Method    string    `json:"method"`
	URL       string    `json:"url"`
	ExpiresAt time.Time `json:"expires_at"`
}

type AttachmentStorage interface {
	objectstorage.MetadataReader
	objectstorage.TransferPresigner
	objectstorage.VersionReader
}

type AttachmentService struct {
	store       *Store
	objects     AttachmentStorage
	inline      bool
	downloadKey [32]byte
}

func NewAttachmentService(store *Store, env string, objects AttachmentStorage) *AttachmentService {
	s := &AttachmentService{store: store, objects: objects, inline: objects == nil && (env == "development" || env == "test")}
	if s.inline {
		rand.Read(s.downloadKey[:])
	}
	return s
}

func (s *AttachmentService) available() bool {
	return s != nil && s.store != nil && (s.inline || s.objects != nil)
}

type attachmentRow struct {
	Attachment
	digest, backend, key, objectVersion, rejection string
	parent                                         *uuid.UUID
	page                                           *int
	expiry                                         time.Time
	data                                           []byte
}

const attachmentColumns = `id,kind,display_name,media_type,size_bytes,width_px,height_px,page_count,status,version,
expected_checksum_sha256,storage_backend,coalesce(object_key,''),coalesce(storage_version_id,''),coalesce(rejection_reason,''),
parent_attachment_id,page_number,upload_expires_at`

func scanAttachmentRow(row pgx.Row) (r attachmentRow, err error) {
	err = row.Scan(&r.ID, &r.Kind, &r.DisplayName, &r.MediaType, &r.SizeBytes, &r.WidthPx, &r.HeightPx, &r.PageCount, &r.Status, &r.Version,
		&r.digest, &r.backend, &r.key, &r.objectVersion, &r.rejection, &r.parent, &r.page, &r.expiry, &r.data)
	return
}

func attachmentPath(a Actor, id uuid.UUID) string {
	return "/api/v1/tenants/" + a.Tenant.String() + "/lavie/attachments/" + id.String()
}

func (s *AttachmentService) CreateAttachmentIntent(ctx context.Context, a Actor, in AttachmentIntentInput) (out AttachmentIntent, err error) {
	if !s.available() {
		return out, ErrStorageUnavailable
	}
	if err = validateIntent(in); err != nil {
		return out, err
	}
	var row attachmentRow
	// ConsumeRateQuota takes the tenant control write lock. Take that lock
	// first, including for replays, to avoid a shared-to-exclusive upgrade.
	err = s.store.transaction(ctx, func(ctx context.Context, tx pgx.Tx) error {
		var member bool
		if e := tx.QueryRow(ctx, `SELECT EXISTS(SELECT FROM tutorhub.memberships m JOIN tutorhub.tenants t ON t.id=m.tenant_id
WHERE m.tenant_id=$1 AND m.user_id=$2 AND m.status='active' AND t.status='active')`, a.Tenant, a.User).Scan(&member); e != nil {
			return e
		}
		if !member {
			return ErrMissing
		}
		if e := s.store.features.RequireFeature(ctx, tx, a.Tenant, featurecontrol.FeatureLavieAI); e != nil {
			return e
		}
		if e := s.store.features.RequireFeatureForRead(ctx, tx, a.Tenant, featurecontrol.FeatureFileUploads); e != nil {
			return e
		}
		var role policy.OrganizationRole
		if e := tx.QueryRow(ctx, `SELECT role FROM tutorhub.memberships WHERE tenant_id=$1 AND user_id=$2 AND status='active' FOR SHARE`, a.Tenant, a.User).Scan(&role); e != nil {
			return e
		}
		if role != policy.OrganizationRoleStudent && role != policy.OrganizationRoleTeacher && role != policy.OrganizationRoleAdmin {
			return ErrForbidden
		}
		var e error
		row, e = scanAttachmentRow(tx.QueryRow(ctx, "SELECT "+attachmentColumns+",NULL::bytea FROM tutorhub.lavie_attachments WHERE "+owner+" AND client_attachment_id=$3", a.Tenant, a.User, in.ClientAttachmentID))
		if e == nil {
			if row.digest != in.ChecksumSHA256 || row.Kind != in.Kind || row.DisplayName != in.DisplayName || row.MediaType != in.DeclaredMediaType || row.SizeBytes != in.ExpectedSizeBytes || !sameValue(row.parent, in.ParentAttachmentID) || !sameValue(row.page, in.PageNumber) {
				return ErrConflict
			}
			// A retry may arrive after finalize/bind. Re-issue only within
			// the original upload window. A ready B2 row already pins its
			// immutable version, and local PUT cannot modify finalized rows.
			if row.Status == "rejected" || row.Status == "expired" || !time.Now().Before(row.expiry) {
				return ErrConflict
			}
			if row.Status == "attached" {
				var visible bool
				if e := tx.QueryRow(ctx, `SELECT EXISTS(SELECT FROM tutorhub.lavie_attachments att JOIN tutorhub.lavie_threads th
 ON th.tenant_id=att.tenant_id AND th.owner_user_id=att.owner_user_id AND th.id=att.thread_id
 WHERE att.tenant_id=$1 AND att.owner_user_id=$2 AND att.id=$3 AND th.hidden_at IS NULL)`, a.Tenant, a.User, row.ID).Scan(&visible); e != nil {
					return e
				}
				if !visible {
					return ErrMissing
				}
			}
			return nil
		}
		if !errors.Is(e, pgx.ErrNoRows) {
			return e
		}
		if in.ParentAttachmentID != nil {
			var pages *int
			if e = tx.QueryRow(ctx, "SELECT page_count FROM tutorhub.lavie_attachments WHERE "+owner+" AND id=$3 AND kind='pdf' AND retention_until>now() AND ((status='pending' AND upload_expires_at>now()) OR (status='ready' AND updated_at>now()-interval '24 hours')) FOR SHARE", a.Tenant, a.User, *in.ParentAttachmentID).Scan(&pages); e != nil {
				return e
			}
			if pages != nil && *in.PageNumber > *pages {
				return attachmentFailure("page_limit_exceeded")
			}
		}
		now := time.Now().UTC()
		_, e = s.store.features.ConsumeRateQuota(ctx, tx, a.Tenant, featurecontrol.QuotaFileUploadIntentsPerHour, now)
		var quota *featurecontrol.QuotaExceededError
		if errors.As(e, &quota) {
			return quotaError{reset: quota.ResetAt}
		}
		if e != nil {
			return e
		}
		id := uuid.New()
		var key *string
		backend := "inline_dev"
		if !s.inline {
			backend = "b2"
			k := "lavie/" + id.String()
			key = &k
		}
		row, e = scanAttachmentRow(tx.QueryRow(ctx, `INSERT INTO tutorhub.lavie_attachments
 (id,tenant_id,owner_user_id,client_attachment_id,kind,display_name,media_type,size_bytes,expected_checksum_sha256,parent_attachment_id,page_number,storage_backend,object_key,upload_expires_at)
 VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING `+attachmentColumns+",NULL::bytea",
			id, a.Tenant, a.User, in.ClientAttachmentID, in.Kind, in.DisplayName, in.DeclaredMediaType, in.ExpectedSizeBytes, in.ChecksumSHA256, in.ParentAttachmentID, in.PageNumber, backend, key, now.Add(attachmentUploadTTL)))
		return e
	})
	if err != nil {
		return out, err
	}
	out.Attachment = row.Attachment
	out.Upload = AttachmentUpload{Method: http.MethodPut, ExpiresAt: row.expiry, ContentLengthBytes: row.SizeBytes, RequiredHeaders: map[string]string{"Content-Type": row.MediaType}}
	if row.backend == "inline_dev" && s.inline {
		out.Upload.URL = attachmentPath(a, row.ID) + "/upload-bytes"
		out.Upload.RequiredHeaders["X-Active-Tenant-ID"] = a.Tenant.String()
		return out, nil
	}
	if row.backend != "b2" || s.objects == nil {
		return AttachmentIntent{}, ErrStorageUnavailable
	}
	req, e := s.objects.PresignUpload(ctx, objectstorage.UploadPresignInput{Key: row.key, ContentLength: row.SizeBytes, ContentType: row.MediaType, Expires: time.Until(row.expiry)})
	if e != nil || req.Method != http.MethodPut || req.URL == "" || req.SignedHeader.Get("Content-Type") != row.MediaType {
		return AttachmentIntent{}, ErrStorageUnavailable
	}
	out.Upload.URL = req.URL
	return out, nil
}

func sameValue[T comparable](a, b *T) bool {
	return a == nil && b == nil || a != nil && b != nil && *a == *b
}

func validateIntent(in AttachmentIntentInput) error {
	if in.ClientAttachmentID == uuid.Nil || !validText(in.DisplayName, 255) || strings.ContainsAny(in.DisplayName, "/\\") || strings.ContainsFunc(in.DisplayName, unicode.IsControl) {
		return ErrInvalid
	}
	if len(in.ChecksumSHA256) != 64 || strings.ToLower(in.ChecksumSHA256) != in.ChecksumSHA256 {
		return ErrInvalid
	}
	if _, err := hex.DecodeString(in.ChecksumSHA256); err != nil {
		return ErrInvalid
	}
	limit := int64(10 << 20)
	if in.Kind == "pdf" {
		limit = 25 << 20
	}
	if in.ExpectedSizeBytes < 1 || in.ExpectedSizeBytes > limit {
		return attachmentFailure("size_limit_exceeded")
	}
	if in.Kind == "pdf_page_image" {
		if in.ParentAttachmentID == nil || *in.ParentAttachmentID == uuid.Nil || in.PageNumber == nil || *in.PageNumber < 1 || *in.PageNumber > 50 {
			return attachmentFailure("page_limit_exceeded")
		}
	} else if in.ParentAttachmentID != nil || in.PageNumber != nil {
		return ErrInvalid
	}
	m := in.DeclaredMediaType
	valid := false
	switch in.Kind {
	case "image", "pdf_page_image":
		valid = m == "image/jpeg" || m == "image/png" || m == "image/webp"
	case "pdf":
		valid = m == "application/pdf"
	case "document":
		valid = strings.EqualFold(path.Ext(in.DisplayName), ".docx") && m == "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
	case "spreadsheet":
		valid = strings.EqualFold(path.Ext(in.DisplayName), ".xlsx") && m == "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
	case "code", "text":
		canonical, params, err := mime.ParseMediaType(m)
		valid = err == nil && len(m) <= 127 && canonical == m && len(params) == 0 &&
			(strings.HasPrefix(m, "text/") || m == "application/json" || m == "application/javascript" || m == "application/xml")
	}
	if !valid {
		return attachmentFailure("unsupported_media_type")
	}
	return nil
}

// Shared lookup denies other owners, hidden threads and expired retention.
// Large inline bytes are selected only by operations that consume them.
func (s *AttachmentService) withRow(ctx context.Context, a Actor, id uuid.UUID, data, lock bool, fn func(context.Context, pgx.Tx, attachmentRow) error) error {
	if !s.available() {
		return ErrStorageUnavailable
	}
	return s.store.scoped(ctx, a, target{attachments: []uuid.UUID{id}}, func(ctx context.Context, tx pgx.Tx, _ string) error {
		bytesColumn := "NULL::bytea"
		if data {
			bytesColumn = "inline_bytes"
		}
		query := "SELECT " + attachmentColumns + "," + bytesColumn + " FROM tutorhub.lavie_attachments att WHERE " + owner + ` AND id=$3 AND retention_until>now()
 AND (status<>'ready' OR updated_at>now()-interval '24 hours')
 AND (thread_id IS NULL OR EXISTS(SELECT FROM tutorhub.lavie_threads th WHERE th.tenant_id=$1 AND th.owner_user_id=$2 AND th.id=att.thread_id AND th.hidden_at IS NULL))`
		if lock {
			query += " FOR UPDATE OF att"
		}
		r, err := scanAttachmentRow(tx.QueryRow(ctx, query, a.Tenant, a.User, id))
		if err != nil {
			return err
		}
		if e := s.store.features.RequireFeatureForRead(ctx, tx, a.Tenant, featurecontrol.FeatureFileUploads); e != nil {
			return e
		}
		if r.backend == "inline_dev" && !s.inline || r.backend == "b2" && s.objects == nil {
			return ErrStorageUnavailable
		}
		return fn(ctx, tx, r)
	})
}

func (s *AttachmentService) UploadAttachmentBytes(ctx context.Context, a Actor, id uuid.UUID, body io.Reader) error {
	if !s.available() {
		return ErrStorageUnavailable
	}
	if !s.inline {
		return ErrMissing
	}
	var size int64
	if err := s.withRow(ctx, a, id, false, false, func(_ context.Context, _ pgx.Tx, r attachmentRow) error {
		size = r.SizeBytes
		return pendingAttachment(r)
	}); err != nil {
		return err
	}
	data, err := readAttachment(body, size)
	if err != nil {
		return err
	}
	return s.withRow(ctx, a, id, false, true, func(ctx context.Context, tx pgx.Tx, r attachmentRow) error {
		if err := pendingAttachment(r); err != nil {
			return err
		}
		// A retried PUT is immutable once transferred. Finalize may verify
		// this byte snapshot outside a database transaction.
		n, err := tx.Exec(ctx, `UPDATE tutorhub.lavie_attachments SET inline_bytes=$4,updated_at=now() WHERE `+owner+" AND id=$3 AND (inline_bytes IS NULL OR inline_bytes=$4)", a.Tenant, a.User, id, data)
		if err == nil && n.RowsAffected() == 0 {
			return ErrConflict
		}
		return err
	})
}

func pendingAttachment(r attachmentRow) error {
	if r.Status != "pending" || !time.Now().Before(r.expiry) {
		return ErrConflict
	}
	return nil
}

func readAttachment(body io.Reader, size int64) ([]byte, error) {
	if body == nil {
		return nil, ErrConflict
	}
	data, err := io.ReadAll(io.LimitReader(body, size+1))
	if err != nil {
		return nil, err
	}
	if int64(len(data)) != size {
		return nil, attachmentFailure("checksum_mismatch")
	}
	return data, nil
}

func (s *AttachmentService) IssueAttachmentDownload(ctx context.Context, a Actor, id uuid.UUID) (out AttachmentDownload, err error) {
	var row attachmentRow
	err = s.withRow(ctx, a, id, false, false, func(_ context.Context, _ pgx.Tx, r attachmentRow) error {
		if r.Status != "ready" && r.Status != "attached" {
			return ErrConflict
		}
		row = r
		return nil
	})
	if err != nil {
		return out, err
	}
	out.Method = http.MethodGet
	out.ExpiresAt = time.Now().UTC().Add(attachmentDownloadTTL).Truncate(time.Second)
	if row.backend == "inline_dev" {
		expiry := strconv.FormatInt(out.ExpiresAt.Unix(), 10)
		out.URL = attachmentPath(a, id) + "/content?cap=" + expiry + "." + s.signature(a, id, expiry)
		return out, nil
	}
	req, e := s.objects.PresignDownload(ctx, objectstorage.DownloadPresignInput{Key: row.key, VersionID: row.objectVersion, ContentType: row.MediaType, ContentDisposition: "attachment", Expires: attachmentDownloadTTL})
	if e != nil || req.URL == "" || req.Method != http.MethodGet {
		return AttachmentDownload{}, ErrStorageUnavailable
	}
	out.URL = req.URL
	return out, nil
}

func (s *AttachmentService) signature(a Actor, id uuid.UUID, expiry string) string {
	mac := hmac.New(sha256.New, s.downloadKey[:])
	mac.Write(a.Tenant[:])
	mac.Write(a.User[:])
	mac.Write(id[:])
	mac.Write([]byte(expiry))
	return hex.EncodeToString(mac.Sum(nil))
}

func (s *AttachmentService) AttachmentContent(ctx context.Context, a Actor, id uuid.UUID, capability string) (data []byte, media string, err error) {
	if !s.available() {
		return nil, "", ErrStorageUnavailable
	}
	if !s.inline {
		return nil, "", ErrMissing
	}
	exp, sig, ok := strings.Cut(capability, ".")
	t, parseErr := strconv.ParseInt(exp, 10, 64)
	if !ok || parseErr != nil || time.Now().Unix() >= t || !hmac.Equal([]byte(sig), []byte(s.signature(a, id, exp))) {
		return nil, "", ErrMissing
	}
	err = s.withRow(ctx, a, id, true, false, func(_ context.Context, _ pgx.Tx, r attachmentRow) error {
		if r.Status != "ready" && r.Status != "attached" {
			return ErrMissing
		}
		data, media = r.data, r.MediaType
		return nil
	})
	return
}
