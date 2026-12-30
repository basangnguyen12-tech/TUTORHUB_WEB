// Tệp WorkspaceManagementPage.tsx cài đặt trang Quản trị tổ chức (/app/workspace):
//   - Xem thông tin tổng quan workspace, chuyển đổi hoặc tạo workspace mới.
//   - Mời thành viên qua email và phân quyền vai trò, bật/tắt 22 cờ tính năng & cấu hình 32 hạn mức tài nguyên,
//     thiết lập đăng nhập một lần (SSO) theo tên miền trường học và truy cập nhật ký kiểm toán.

import { APIRequestError, type Tenant } from "@tutorhub/api-client";
import {
  Button,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
  DialogTrigger,
  EmptyState,
  ErrorState,
  ForbiddenState,
  SelectField,
  Skeleton,
  SkeletonGroup,
  StatusBadge,
  TextField,
} from "@tutorhub/ui";
import {
  Archive,
  ArrowRight,
  AtSign,
  Building2,
  Clock,
  History,
  Languages,
  Plus,
  RefreshCw,
  Save,
  ScrollText,
  SlidersHorizontal,
  UserRound,
} from "lucide-react";
import {
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
  type ReactNode,
} from "react";
import { Link } from "react-router";
import { useI18n, type TranslationKey } from "../app/i18n";
import { useAuthProvidersQuery } from "../app/profile";
import { useSession } from "../app/session";
import {
  tenantOperationAvailability,
  useTenantCapabilities,
} from "../app/tenantCapabilities";
import { shouldConcealTenantScopedData } from "../app/tenantDataAccess";
import {
  MembershipInvitationPanel,
  NameMonogram,
  type MonogramTone,
} from "../components/MembershipInvitationPanel";
import { TenantPrivateAlphaEnrollmentPanel } from "../components/TenantPrivateAlphaEnrollmentPanel";
import { TenantFeatureControlsPanel } from "../components/TenantFeatureControlsPanel";
import { TenantSchoolSSOPanel } from "../components/TenantSchoolSSOPanel";
import {
  useArchiveTenant,
  useTenantDetail,
  useTenantList,
  useUpdateTenant,
  useWorkspaceActions,
} from "../app/workspaces";
import "./WorkspacePage.css";

type WorkspaceTone = MonogramTone;

type EditableLocale = "vi" | "en";

interface WorkspaceFormErrors {
  name?: string;
  slug?: string;
  timezone?: string;
}

interface WorkspaceDraftBase {
  locale: EditableLocale;
  name: string;
  slug: string;
  tenantID: string;
  timezone: string;
  version: number;
}

interface WorkspaceDraft {
  base: WorkspaceDraftBase;
  locale: EditableLocale;
  name: string;
  slug: string;
  timezone: string;
}

function workspaceDraftBase(tenant: Tenant): WorkspaceDraftBase {
  return {
    locale: tenant.locale === "en" ? "en" : "vi",
    name: tenant.name,
    slug: tenant.slug,
    tenantID: tenant.id,
    timezone: tenant.timezone,
    version: tenant.version,
  };
}

function workspaceDraft(tenant: Tenant): WorkspaceDraft {
  const base = workspaceDraftBase(tenant);
  return {
    base,
    locale: base.locale,
    name: base.name,
    slug: base.slug,
    timezone: base.timezone,
  };
}

function normalizeWorkspaceSlug(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 63)
    .replace(/-+$/g, "");
}

function workspaceDraftChanged(draft: WorkspaceDraft) {
  return (
    draft.name.trim() !== draft.base.name ||
    normalizeWorkspaceSlug(draft.slug) !== draft.base.slug ||
    draft.locale !== draft.base.locale ||
    draft.timezone.trim() !== draft.base.timezone
  );
}

function isValidTimeZone(timezone: string) {
  try {
    new Intl.DateTimeFormat("en", { timeZone: timezone }).format();
    return true;
  } catch {
    return false;
  }
}

function isConflict(error: Error | null) {
  return error instanceof APIRequestError && error.status === 409;
}

function isForbidden(error: Error | null) {
  return error instanceof APIRequestError && error.status === 403;
}

function tenantStatusKey(status: Tenant["status"]): TranslationKey {
  return status === "archived"
    ? "workspace.statusArchived"
    : status === "suspended"
      ? "workspace.statusSuspended"
      : "workspace.statusActive";
}

function tenantStatusTone(status: Tenant["status"]) {
  return status === "archived"
    ? ("neutral" as const)
    : status === "suspended"
      ? ("warning" as const)
      : ("success" as const);
}

function roleKey(role: Tenant["role"]): TranslationKey {
  return role === "org_admin"
    ? "shell.role.admin"
    : role === "teacher"
      ? "shell.role.teacher"
      : role === "student"
        ? "shell.role.student"
        : "shell.role.guest";
}

function roleTone(role: Tenant["role"]): WorkspaceTone {
  return role === "org_admin"
    ? "rose"
    : role === "teacher"
      ? "amber"
      : role === "student"
        ? "emerald"
        : "indigo";
}

function localeName(locale: string) {
  return locale === "en" ? "English" : "Tiếng Việt";
}

function mutationMessage(error: unknown, fallback: string) {
  if (error instanceof APIRequestError) {
    return error.problem?.detail ?? error.message;
  }
  return error instanceof Error ? error.message : fallback;
}

// WorkspaceManagementPage kết xuất trang quản trị workspace theo quyền hạn của người xem (quản trị viên thấy đầy đủ 4 phân khu quản lý).
export function WorkspaceManagementPage() {
  const { language, t } = useI18n();
  const session = useSession();
  const activeTenantID = session.currentUser?.active_tenant?.id;
  const tenantList = useTenantList();
  const tenantDetail = useTenantDetail(activeTenantID);
  const tenantCapabilities = useTenantCapabilities(activeTenantID);
  const authProviders = useAuthProvidersQuery();
  const schoolSSOEnabled = authProviders.data?.sso_domains_enabled === true;
  const canManage =
    session.currentUser?.permissions.includes("tenant.manage") ?? false;
  const canManageMembers =
    session.currentUser?.permissions.includes("tenant.manage_members") ?? false;
  const canViewAudit =
    session.currentUser?.permissions.includes("audit.view") ?? false;
  const dateFormatter = useMemo(
    () =>
      new Intl.DateTimeFormat(language === "vi" ? "vi-VN" : "en-US", {
        dateStyle: "medium",
        timeStyle: "short",
      }),
    [language],
  );

  const retryWorkspace = async () => {
    await Promise.all([tenantDetail.refetch(), tenantList.refetch()]);
  };

  if (tenantDetail.isPending) {
    return (
      <div className="page-content workspace-management">
        <SkeletonGroup
          className="ws-loading"
          label={t("workspace.managementLoading")}
        >
          <Skeleton className="ws-loading__hero" />
          <Skeleton height={44} width="min(520px, 100%)" />
          <Skeleton height={300} />
          <Skeleton height={300} />
        </SkeletonGroup>
      </div>
    );
  }

  if (tenantDetail.isError || !tenantDetail.data) {
    const forbidden = isForbidden(tenantDetail.error);
    const State = forbidden ? ForbiddenState : ErrorState;
    return (
      <div className="page-content workspace-management">
        <State
          actions={
            <Button
              leadingIcon={<RefreshCw />}
              onClick={() => void retryWorkspace()}
              variant="secondary"
            >
              {t("state.retry")}
            </Button>
          }
          description={
            forbidden
              ? t("workspace.managementForbiddenDescription")
              : t("workspace.managementLoadErrorDescription")
          }
          title={
            forbidden
              ? t("workspace.managementForbiddenTitle")
              : t("workspace.managementLoadErrorTitle")
          }
        />
      </div>
    );
  }

  const tenant = tenantDetail.data;
  const showSchoolSSO = canManage && schoolSSOEnabled;
  const membersLabel = t(
    showSchoolSSO ? "workspace.sectionMembers" : "workspace.sectionMembersOnly",
  );
  const featuresLabel = t(
    canManage ? "workspace.sectionFeatures" : "capabilities.title",
  );
  const sections: WorkspaceSection[] = [
    {
      id: "ws-overview",
      label: t("workspace.sectionOverview"),
      tone: "amber",
    },
    { id: "ws-features", label: featuresLabel, tone: "sky" },
  ];
  if (canManageMembers || showSchoolSSO) {
    sections.push({ id: "ws-members", label: membersLabel, tone: "emerald" });
  }
  if (canManage) {
    sections.push({
      id: "ws-settings",
      label: t("workspace.sectionSettings"),
      tone: "rose",
    });
  }

  return (
    <div className="page-content workspace-management">
      <WorkspaceHero
        canManage={canManage}
        canViewAudit={canViewAudit}
        tenant={tenant}
      />

      <nav aria-label={t("shell.sectionNav")} className="ws-jump">
        <ul>
          {sections.map(({ id, label, tone }) => (
            <li data-tone={tone} key={id}>
              <a href={`#${id}`}>{label}</a>
            </li>
          ))}
        </ul>
      </nav>

      <div
        className="ws-layout"
        style={
          {
            "--ws-bands": sections.length + (canManage ? 0 : 1),
          } as CSSProperties
        }
      >
        <WorkspaceBand
          id="ws-overview"
          label={t("workspace.sectionOverview")}
          tone="amber"
        >
          <WorkspaceOverview
            canViewAudit={canViewAudit}
            dateFormatter={dateFormatter}
            tenant={tenant}
          />
        </WorkspaceBand>

        <WorkspaceListPanel
          activeTenantID={activeTenantID}
          query={tenantList}
        />

        <WorkspaceBand id="ws-features" label={featuresLabel} tone="sky">
          {canManage && (
            <TenantPrivateAlphaEnrollmentPanel tenantID={tenant.id} />
          )}
          <TenantFeatureControlsPanel
            actorID={session.currentUser?.user.id ?? ""}
            capabilities={tenantCapabilities}
            tenantID={tenant.id}
          />
        </WorkspaceBand>

        {(canManageMembers || showSchoolSSO) && (
          <WorkspaceBand id="ws-members" label={membersLabel} tone="emerald">
            {canManageMembers && (
              <MembershipInvitationPanel
                createAvailability={tenantOperationAvailability(
                  tenantCapabilities,
                  "create_membership_invitation",
                )}
                onRetryCapabilities={() => void tenantCapabilities.refetch()}
                tenantID={tenant.id}
              />
            )}
            {showSchoolSSO && <TenantSchoolSSOPanel tenantID={tenant.id} />}
          </WorkspaceBand>
        )}

        {canManage ? (
          <WorkspaceBand
            id="ws-settings"
            label={t("workspace.sectionSettings")}
            tone="rose"
          >
            <WorkspaceEditForm
              onReload={async () => (await tenantDetail.refetch()).data}
              tenant={tenant}
            />
            {tenant.status === "active" && (
              <WorkspaceArchivePanel
                onReload={() => tenantDetail.refetch()}
                tenant={tenant}
              />
            )}
          </WorkspaceBand>
        ) : (
          <ForbiddenState
            description={t("workspace.manageRestrictedDescription")}
            title={t("workspace.manageRestrictedTitle")}
          />
        )}
      </div>
    </div>
  );
}

interface WorkspaceSection {
  id: string;
  label: string;
  tone: WorkspaceTone;
}

function WorkspaceBand({
  children,
  id,
  label,
  tone,
}: WorkspaceSection & { children: ReactNode }) {
  const labelID = `${id}-label`;
  return (
    <div
      aria-labelledby={labelID}
      className="ws-band"
      data-tone={tone}
      id={id}
      role="group"
      tabIndex={-1}
    >
      <p className="ws-band__label" id={labelID}>
        {label}
      </p>
      {children}
    </div>
  );
}

// WorkspaceHero hiển thị biểu ngữ thông tin tổ chức đang mở, vai trò hiện tại và các nút thao tác nhanh.
function WorkspaceHero({
  canManage,
  canViewAudit,
  tenant,
}: {
  canManage: boolean;
  canViewAudit: boolean;
  tenant: Tenant;
}) {
  const { t } = useI18n();
  return (
    <header className="ws-hero">
      <AcademyArt />
      <div className="ws-hero__identity">
        <span className="ws-hero__avatar" data-status={tenant.status}>
          <NameMonogram
            className="ws-monogram"
            name={tenant.name}
            tone="amber"
          />
        </span>
        <div className="ws-hero__text">
          <p className="ws-hero__kicker">
            <span className="ws-chip" data-tone="amber">
              <Building2 aria-hidden="true" />
              <span>{t("workspace.managementKicker")}</span>
            </span>
            <strong title={tenant.name}>{tenant.name}</strong>
          </p>
          <h1>{t("workspace.managementTitle")}</h1>
          <p className="ws-hero__description">
            {t("workspace.managementDescription")}
          </p>
          <ul aria-label={t("workspace.heroFacts")} className="ws-chips">
            <li>
              <StatusBadge tone={tenantStatusTone(tenant.status)}>
                {t(tenantStatusKey(tenant.status))}
              </StatusBadge>
            </li>
            <WorkspaceChip icon={<AtSign />} tone="amber">
              {tenant.slug}
            </WorkspaceChip>
            <WorkspaceChip icon={<UserRound />} tone={roleTone(tenant.role)}>
              {t("workspace.heroRole", { role: t(roleKey(tenant.role)) })}
            </WorkspaceChip>
            <WorkspaceChip icon={<Languages />} tone="sky">
              {localeName(tenant.locale)}
            </WorkspaceChip>
            <WorkspaceChip icon={<Clock />} tone="sky">
              {tenant.timezone}
            </WorkspaceChip>
          </ul>
        </div>
      </div>
      {(canManage || canViewAudit) && (
        <div className="ws-hero__actions">
          {canViewAudit && (
            <Link
              className="th-button th-button--secondary th-button--md"
              to="/app/workspace/audit"
            >
              <span aria-hidden="true" className="th-button__icon">
                <ScrollText />
              </span>
              <span>{t("workspace.auditShortcut")}</span>
            </Link>
          )}
          {canManage && <WorkspaceCreateDialog />}
        </div>
      )}
    </header>
  );
}

function WorkspaceChip({
  children,
  icon,
  tone,
}: {
  children: string;
  icon: ReactNode;
  tone: WorkspaceTone;
}) {
  return (
    <li className="ws-chip" data-tone={tone}>
      <span aria-hidden="true" className="ws-chip__icon">
        {icon}
      </span>
      <span title={children}>{children}</span>
    </li>
  );
}

const academyColumns: readonly WorkspaceTone[] = [
  "sky",
  "indigo",
  "amber",
  "emerald",
  "rose",
];

function AcademyArt() {
  return (
    <svg
      aria-hidden="true"
      className="ws-hero__art"
      focusable="false"
      viewBox="0 0 320 176"
    >
      <path className="ws-art__plate" d="M160 6 292 58H28z" />
      <path className="ws-art__cut" d="M160 24 226 50H94z" />
      <circle className="ws-art__seal" cx={160} cy={40} r={6} />
      <rect
        className="ws-art__plate"
        height={16}
        rx={2.5}
        width={248}
        x={36}
        y={60}
      />
      <path
        className="ws-art__scale"
        d="M42 65h236"
        strokeDasharray="1 6"
        strokeWidth={7}
      />
      <path
        className="ws-art__scale"
        d="M42 66.5h236"
        strokeDasharray="1.4 33.6"
        strokeWidth={10}
      />
      {academyColumns.map((tone, index) => (
        <g
          data-tone={tone}
          key={tone}
          transform={`translate(${60 + index * 45} 0)`}
        >
          <rect className="ws-art__pencil" height={62} width={20} y={82} />
          <rect className="ws-art__facet" height={62} width={6} x={7} y={82} />
          <rect
            className="ws-art__band"
            height={5}
            rx={1.5}
            width={26}
            x={-3}
            y={78}
          />
          <rect
            className="ws-art__band"
            height={6}
            rx={1.5}
            width={26}
            x={-3}
            y={142}
          />
        </g>
      ))}
      <rect
        className="ws-art__book"
        data-tone="indigo"
        height={13}
        rx={3}
        width={252}
        x={34}
        y={149}
      />
      <rect
        className="ws-art__book"
        data-tone="amber"
        height={16}
        rx={3}
        width={288}
        x={16}
        y={163}
      />
    </svg>
  );
}

// WorkspaceOverview hiển thị các thông số cấu hình cơ bản của tổ chức (mã định danh, ngôn ngữ, múi giờ, trạng thái).
function WorkspaceOverview({
  canViewAudit,
  dateFormatter,
  tenant,
}: {
  canViewAudit: boolean;
  dateFormatter: Intl.DateTimeFormat;
  tenant: Tenant;
}) {
  const { t } = useI18n();
  return (
    <section
      aria-labelledby="workspace-overview-title"
      className="ws-card"
      data-tone="amber"
    >
      <div className="ws-card__header">
        <span aria-hidden="true" className="ws-badge">
          <Building2 />
        </span>
        <div>
          <h2 id="workspace-overview-title">{t("workspace.overviewTitle")}</h2>
          <p>{t("workspace.overviewDescription")}</p>
        </div>
      </div>
      <div className="ws-card__body">
        <dl className="ws-facts">
          <WorkspaceFact
            icon={<Building2 />}
            label={t("workspace.nameLabel")}
            tone="amber"
          >
            {tenant.name}
          </WorkspaceFact>
          <WorkspaceFact
            icon={<AtSign />}
            label={t("workspace.slugLabel")}
            tone="amber"
          >
            {tenant.slug}
          </WorkspaceFact>
          <WorkspaceFact
            icon={<Languages />}
            label={t("workspace.localeLabel")}
            tone="sky"
          >
            {localeName(tenant.locale)}
          </WorkspaceFact>
          <WorkspaceFact
            icon={<Clock />}
            label={t("workspace.timezoneLabel")}
            tone="sky"
          >
            {tenant.timezone}
          </WorkspaceFact>
          <WorkspaceFact
            icon={<UserRound />}
            label={t("workspace.roleLabel")}
            tone={roleTone(tenant.role)}
          >
            {t(roleKey(tenant.role))}
          </WorkspaceFact>
          <WorkspaceFact
            icon={<History />}
            label={t("workspace.updatedLabel")}
            tone="indigo"
          >
            {dateFormatter.format(new Date(tenant.updated_at))}
          </WorkspaceFact>
        </dl>
        {canViewAudit && (
          <Link
            className="ws-audit"
            data-tone="indigo"
            to="/app/workspace/audit"
          >
            <span aria-hidden="true" className="ws-badge">
              <ScrollText />
            </span>
            <span className="ws-audit__text">
              <strong>{t("workspace.auditLink")}</strong>
              <small>{t("workspace.auditLinkDescription")}</small>
            </span>
            <ArrowRight aria-hidden="true" className="ws-audit__arrow" />
          </Link>
        )}
      </div>
    </section>
  );
}

function WorkspaceFact({
  children,
  icon,
  label,
  tone,
}: {
  children: string;
  icon: ReactNode;
  label: string;
  tone: WorkspaceTone;
}) {
  return (
    <div className="ws-fact" data-tone={tone}>
      <dt>
        <span aria-hidden="true" className="ws-fact__icon">
          {icon}
        </span>
        {label}
      </dt>
      <dd>{children}</dd>
    </div>
  );
}

// WorkspaceCreateDialog hiển thị hộp thoại khởi tạo một không gian tổ chức (workspace) mới.
function WorkspaceCreateDialog() {
  const { t } = useI18n();
  const { createWorkspace } = useWorkspaceActions();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [slugOverride, setSlugOverride] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const nameInput = useRef<HTMLInputElement>(null);
  const slugInput = useRef<HTMLInputElement>(null);
  const slug = slugOverride ?? normalizeWorkspaceSlug(name);
  const normalizedName = name.trim();
  const nameLength = Array.from(normalizedName).length;
  const validName = nameLength >= 2 && nameLength <= 120;
  const validSlug = /^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(slug);
  const valid = validName && validSlug;

  const reset = () => {
    setName("");
    setSlugOverride(null);
    setSubmitted(false);
    createWorkspace.reset();
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitted(true);
    if (!valid || createWorkspace.isPending) {
      if (!validName) {
        nameInput.current?.focus();
      } else if (!validSlug) {
        slugInput.current?.focus();
      }
      return;
    }
    createWorkspace.mutate(
      { name: normalizedName, slug },
      {
        onSuccess: () => {
          setOpen(false);
          reset();
        },
      },
    );
  };

  return (
    <Dialog
      onOpenChange={(nextOpen) => {
        if (createWorkspace.isPending) {
          return;
        }
        setOpen(nextOpen);
        if (!nextOpen) {
          reset();
        }
      }}
      open={open}
    >
      <DialogTrigger asChild>
        <Button leadingIcon={<Plus />}>
          {t("workspace.createAnotherAction")}
        </Button>
      </DialogTrigger>
      <DialogContent
        closeLabel={t("workspace.createCloseLabel")}
        icon={<Building2 />}
      >
        <DialogTitle>{t("workspace.createAnotherTitle")}</DialogTitle>
        <DialogDescription>
          {t("workspace.createAnotherDescription")}
        </DialogDescription>
        <form
          className="workspace-create-dialog__form"
          noValidate
          onSubmit={submit}
        >
          <TextField
            autoComplete="organization"
            autoFocus
            error={
              submitted && !validName
                ? t("workspace.nameValidation")
                : undefined
            }
            label={t("workspace.nameLabel")}
            maxLength={120}
            onChange={(event) => setName(event.target.value)}
            placeholder={t("workspace.namePlaceholder")}
            ref={nameInput}
            required
            value={name}
          />
          <TextField
            autoCapitalize="none"
            autoComplete="off"
            error={
              submitted && !validSlug
                ? t("workspace.slugValidation")
                : undefined
            }
            hint={t("workspace.slugHelp")}
            label={t("workspace.slugLabel")}
            maxLength={63}
            onChange={(event) =>
              setSlugOverride(normalizeWorkspaceSlug(event.target.value))
            }
            required
            ref={slugInput}
            spellCheck={false}
            value={slug}
          />
          {createWorkspace.isError && (
            <p className="ws-notice ws-notice--danger" role="alert">
              {mutationMessage(
                createWorkspace.error,
                t("workspace.createError"),
              )}
            </p>
          )}
          <DialogFooter>
            <DialogClose asChild>
              <Button disabled={createWorkspace.isPending} variant="secondary">
                {t("workspace.cancelAction")}
              </Button>
            </DialogClose>
            <Button
              loading={createWorkspace.isPending}
              loadingLabel={t("workspace.creating")}
              type="submit"
            >
              {t("workspace.createAction")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// WorkspaceEditForm cho phép quản trị viên cập nhật tên hiển thị, mã đường dẫn (slug) và múi giờ mặc định của tổ chức.
function WorkspaceEditForm({
  onReload,
  tenant,
}: {
  onReload: () => Promise<Tenant | undefined>;
  tenant: Tenant;
}) {
  const { t } = useI18n();
  const updateTenant = useUpdateTenant();
  const [draftOverride, setDraftOverride] = useState<WorkspaceDraft | null>(
    null,
  );
  const [errors, setErrors] = useState<WorkspaceFormErrors>({});
  const [feedback, setFeedback] = useState<string | null>(null);

  const draft =
    draftOverride?.base.tenantID === tenant.id &&
    workspaceDraftChanged(draftOverride)
      ? draftOverride
      : workspaceDraft(tenant);
  const { base, locale, name, slug, timezone } = draft;

  const updateDraft = (change: Partial<Omit<WorkspaceDraft, "base">>) => {
    setDraftOverride((current) => {
      const source =
        current?.base.tenantID === tenant.id && workspaceDraftChanged(current)
          ? current
          : workspaceDraft(tenant);
      return { ...source, ...change };
    });
  };

  const normalizedName = name.trim();
  const normalizedSlug = normalizeWorkspaceSlug(slug);
  const normalizedTimezone = timezone.trim();
  const changed = workspaceDraftChanged(draft);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextErrors: WorkspaceFormErrors = {};
    const nameLength = Array.from(normalizedName).length;
    if (nameLength < 2 || nameLength > 120) {
      nextErrors.name = t("workspace.nameValidation");
    }
    if (!/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(normalizedSlug)) {
      nextErrors.slug = t("workspace.slugValidation");
    }
    if (
      !normalizedTimezone ||
      normalizedTimezone.length > 100 ||
      !isValidTimeZone(normalizedTimezone)
    ) {
      nextErrors.timezone = t("workspace.timezoneValidation");
    }
    setErrors(nextErrors);
    setFeedback(null);
    if (Object.keys(nextErrors).length > 0 || !changed) {
      return;
    }

    updateTenant.mutate(
      {
        tenantID: tenant.id,
        input: {
          expected_version: base.version,
          name: normalizedName,
          slug: normalizedSlug,
          locale,
          timezone: normalizedTimezone,
        },
      },
      {
        onSuccess: () => {
          setDraftOverride(null);
          setFeedback(t("workspace.updateSuccess"));
        },
      },
    );
  };

  const reloadLatest = async () => {
    const latest = await onReload();
    if (latest) {
      setDraftOverride(null);
      setErrors({});
    }
    updateTenant.reset();
    setFeedback(null);
  };

  return (
    <section
      aria-labelledby="workspace-edit-title"
      className="ws-card"
      data-tone="amber"
    >
      <div className="ws-card__header">
        <span aria-hidden="true" className="ws-badge">
          <SlidersHorizontal />
        </span>
        <div>
          <h2 id="workspace-edit-title">{t("workspace.editTitle")}</h2>
          <p>{t("workspace.editDescription")}</p>
        </div>
      </div>
      <form className="ws-card__body ws-form" onSubmit={submit}>
        <TextField
          autoComplete="organization"
          error={errors.name}
          label={t("workspace.nameLabel")}
          maxLength={120}
          onChange={(event) => updateDraft({ name: event.target.value })}
          required
          value={name}
        />
        <TextField
          autoCapitalize="none"
          autoComplete="off"
          error={errors.slug}
          hint={t("workspace.slugHelp")}
          label={t("workspace.slugLabel")}
          maxLength={63}
          onChange={(event) =>
            updateDraft({ slug: normalizeWorkspaceSlug(event.target.value) })
          }
          required
          spellCheck={false}
          value={slug}
        />
        <SelectField
          ariaLabel={t("workspace.localeLabel")}
          label={t("workspace.localeLabel")}
          onValueChange={(value) =>
            updateDraft({ locale: value as EditableLocale })
          }
          options={[
            { label: "Tiếng Việt", value: "vi" },
            { label: "English", value: "en" },
          ]}
          value={locale}
        />
        <TextField
          autoComplete="off"
          error={errors.timezone}
          hint={t("workspace.timezoneHelp")}
          label={t("workspace.timezoneLabel")}
          maxLength={100}
          onChange={(event) => updateDraft({ timezone: event.target.value })}
          required
          value={timezone}
        />

        {updateTenant.isError && (
          <div className="ws-notice ws-notice--danger" role="alert">
            <span>
              {isConflict(updateTenant.error)
                ? t("workspace.updateConflict")
                : isForbidden(updateTenant.error)
                  ? t("workspace.updateForbidden")
                  : t("workspace.updateError")}
            </span>
            {isConflict(updateTenant.error) && (
              <Button
                onClick={() => void reloadLatest()}
                size="sm"
                variant="secondary"
              >
                {t("workspace.reloadLatest")}
              </Button>
            )}
          </div>
        )}

        {feedback && (
          <p className="ws-notice ws-notice--success" role="status">
            {feedback}
          </p>
        )}

        <div className="ws-form__actions">
          <Button
            disabled={!changed}
            leadingIcon={<Save />}
            loading={updateTenant.isPending}
            loadingLabel={t("workspace.updating")}
            type="submit"
          >
            {t("workspace.updateAction")}
          </Button>
        </div>
      </form>
    </section>
  );
}

// WorkspaceArchivePanel cung cấp vùng thao tác lưu trữ tổ chức có bước xác nhận an toàn dành riêng cho quản trị viên.
function WorkspaceArchivePanel({
  onReload,
  tenant,
}: {
  onReload: () => Promise<unknown>;
  tenant: Tenant;
}) {
  const { t } = useI18n();
  const archiveTenant = useArchiveTenant();
  const [open, setOpen] = useState(false);

  const reloadLatest = async () => {
    await onReload();
    archiveTenant.reset();
    setOpen(false);
  };

  return (
    <section
      aria-labelledby="workspace-archive-title"
      className="ws-card ws-danger"
      data-tone="rose"
    >
      <span aria-hidden="true" className="ws-badge">
        <Archive />
      </span>
      <div>
        <h2 id="workspace-archive-title">{t("workspace.archiveTitle")}</h2>
        <p>{t("workspace.archiveDescription")}</p>
      </div>
      <Dialog
        onOpenChange={(nextOpen) => {
          if (!archiveTenant.isPending) {
            setOpen(nextOpen);
            if (!nextOpen) {
              archiveTenant.reset();
            }
          }
        }}
        open={open}
      >
        <DialogTrigger asChild>
          <Button leadingIcon={<Archive />} variant="danger">
            {t("workspace.archiveAction")}
          </Button>
        </DialogTrigger>
        <DialogContent
          closeLabel={t("workspace.archiveCloseLabel")}
          icon={<Archive />}
        >
          <DialogTitle>{t("workspace.archiveConfirmTitle")}</DialogTitle>
          <DialogDescription>
            {t("workspace.archiveConfirmDescription", { name: tenant.name })}
          </DialogDescription>
          <p className="ws-notice ws-notice--warning">
            {t("workspace.archiveWarning")}
          </p>

          {archiveTenant.isError && (
            <div className="ws-notice ws-notice--danger" role="alert">
              <span>
                {isConflict(archiveTenant.error)
                  ? t("workspace.archiveConflict")
                  : isForbidden(archiveTenant.error)
                    ? t("workspace.archiveForbidden")
                    : t("workspace.archiveError")}
              </span>
              {isConflict(archiveTenant.error) && (
                <Button
                  onClick={() => void reloadLatest()}
                  size="sm"
                  variant="secondary"
                >
                  {t("workspace.reloadLatest")}
                </Button>
              )}
            </div>
          )}

          <DialogFooter>
            <DialogClose asChild>
              <Button disabled={archiveTenant.isPending} variant="secondary">
                {t("workspace.cancelAction")}
              </Button>
            </DialogClose>
            <Button
              loading={archiveTenant.isPending}
              loadingLabel={t("workspace.archiving")}
              onClick={() =>
                archiveTenant.mutate({
                  tenantID: tenant.id,
                  input: { expected_version: tenant.version },
                })
              }
              variant="danger"
            >
              {t("workspace.archiveConfirmAction")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}

// WorkspaceListPanel hiển thị danh sách tất cả các workspace mà tài khoản đang tham gia để chuyển đổi nhanh.
function WorkspaceListPanel({
  activeTenantID,
  query,
}: {
  activeTenantID: string | undefined;
  query: ReturnType<typeof useTenantList>;
}) {
  const { t } = useI18n();
  const tenantListDataConcealed = shouldConcealTenantScopedData(query.error);

  return (
    <aside
      aria-labelledby="workspace-list-title"
      className="ws-card ws-switcher"
      data-tone="amber"
    >
      <div className="ws-card__header">
        <div>
          <h2 id="workspace-list-title">{t("workspace.listTitle")}</h2>
          <p>{t("workspace.listDescription")}</p>
        </div>
      </div>

      <div className="ws-card__body">
        {query.isPending && (
          <SkeletonGroup label={t("workspace.listLoading")}>
            <Skeleton height={72} />
            <Skeleton height={72} />
          </SkeletonGroup>
        )}

        {query.isError && (
          <ErrorState
            actions={
              <Button
                onClick={() => void query.refetch()}
                size="sm"
                variant="secondary"
              >
                {t("state.retry")}
              </Button>
            }
            description={t("workspace.listErrorDescription")}
            title={t("workspace.listErrorTitle")}
          />
        )}

        {!tenantListDataConcealed &&
          query.isSuccess &&
          query.data.items.length === 0 && (
            <EmptyState
              description={t("workspace.listEmptyDescription")}
              title={t("workspace.listEmptyTitle")}
            />
          )}

        {!tenantListDataConcealed &&
          query.data &&
          query.data.items.length > 0 && (
            <ul className="ws-switcher__list">
              {query.data.items.map((tenant) => {
                const active = tenant.id === activeTenantID;
                return (
                  <li
                    className="ws-workspace"
                    data-active={active || undefined}
                    key={tenant.id}
                  >
                    <NameMonogram
                      className="ws-monogram"
                      name={tenant.name}
                      seed={tenant.slug}
                      tone={active ? "amber" : undefined}
                    />
                    <div className="ws-workspace__body">
                      <p>
                        <strong title={tenant.name}>{tenant.name}</strong>
                        {active && (
                          <span className="ws-workspace__active">
                            {t("workspace.activeShort")}
                          </span>
                        )}
                      </p>
                      <p>
                        <small title={tenant.slug}>{tenant.slug}</small>
                        <StatusBadge tone={tenantStatusTone(tenant.status)}>
                          {t(tenantStatusKey(tenant.status))}
                        </StatusBadge>
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
      </div>
    </aside>
  );
}
