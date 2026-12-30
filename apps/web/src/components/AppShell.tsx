// Tệp AppShell.tsx dựng khung bố cục chung (Layout Shell) cho toàn bộ các trang sau khi đăng nhập:
// kết nối thanh điều hướng bên trái (AppSidebar), phím tắt toàn cục (Ctrl+K mở tìm kiếm nhanh, Ctrl+B thu gọn thanh bên),
// hộp thoại Trợ giúp & phím tắt và vùng hiển thị nội dung trang con có khung tải lười mượt mà.

import { Button, IconButton } from "@tutorhub/ui";
import { Building2, Menu, RefreshCw, X } from "lucide-react";
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  Link,
  Outlet,
  useLocation,
  useNavigate,
  useNavigation,
} from "react-router";
import { useAutoHideScrollbars } from "../app/autoHideScrollbars";
import {
  getVisibleNavigationItems,
  isLaviePath,
  LAVIE_NAVIGATION_ITEM,
  navigationItems,
} from "../app/routes";
import { useI18n } from "../app/i18n";
import { usePageChunkPending } from "../app/lazyPage";
import { useOnlineStatus } from "../app/onlineStatus";
import { isAdminMFARequired, useStepUpRequest } from "../app/security";
import { useSession } from "../app/session";
import { useSidebarCounts } from "../app/sidebarCounts";
import { useWorkspaceActions } from "../app/workspaces";
import { useTenantCapabilities } from "../app/tenantCapabilities";
import { shouldConcealTenantScopedData } from "../app/tenantDataAccess";
import { useApplyShellTheme, useTheme } from "../app/theme";
import { AdminMfaRequiredNotice } from "./AdminMfaRequiredNotice";
import {
  AppSidebar,
  readSidebarCollapsed,
  WorkspaceSwitcher,
  writeSidebarCollapsed,
} from "./AppSidebar";
import { PageSkeleton } from "./PageSkeleton";
import { RouteProgressBar } from "./RouteProgressBar";
import { StepUpAuthDialog } from "./StepUpAuthDialog";
import { SystemSettingsProvider } from "./SystemSettingsCard";

const WorkspaceCommandDialog = lazy(() => import("./WorkspaceCommandDialog"));
const SidebarHelpDialog = lazy(() => import("./SidebarHelpDialog"));

const EDITABLE_TARGET =
  'input, textarea, select, [contenteditable=""], [contenteditable="true"], [role="textbox"], .cm-editor';

// isEditableTarget kiểm tra tiêu điểm bàn phím có đang nằm trong ô nhập liệu hoặc trình soạn mã hay không để tránh đè phím tắt.
function isEditableTarget(target: EventTarget | null) {
  if (!(target instanceof Element)) return false;
  return (
    (target instanceof HTMLElement && target.isContentEditable) ||
    target.closest(EDITABLE_TARGET) !== null
  );
}

// isModifierChord kiểm tra tổ hợp phím tắt Ctrl/Cmd + phím chữ cái chuẩn.
function isModifierChord(event: KeyboardEvent, key: string) {
  return (
    !event.defaultPrevented &&
    !event.isComposing &&
    !event.repeat &&
    !event.altKey &&
    !event.shiftKey &&
    (event.ctrlKey || event.metaKey) &&
    event.key.toLowerCase() === key
  );
}

const COMPACT_SIDEBAR_QUERY = "(max-width: 680px)";

function subscribeCompactSidebar(onChange: () => void) {
  if (typeof window.matchMedia !== "function") return () => undefined;
  const query = window.matchMedia(COMPACT_SIDEBAR_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

function getCompactSidebarSnapshot() {
  return (
    typeof window.matchMedia === "function" &&
    window.matchMedia(COMPACT_SIDEBAR_QUERY).matches
  );
}

// useCompactSidebar theo dõi kích thước màn hình để chuyển thanh bên sang dạng ngăn kéo trên điện thoại (≤ 680px).
function useCompactSidebar() {
  return useSyncExternalStore(
    subscribeCompactSidebar,
    getCompactSidebarSnapshot,
    () => false,
  );
}

// AppShell điều phối khung ứng dụng chính, trạng thái thanh bên, tìm kiếm nhanh Ctrl+K và khu vực hiển thị trang hiện hành.
export function AppShell() {
  const { t } = useI18n();
  const session = useSession();
  const navigate = useNavigate();
  const { switchWorkspace } = useWorkspaceActions({
    onSwitchSuccess: () => navigate("/app/home", { replace: true }),
  });
  const location = useLocation();
  const navigation = useNavigation();
  const pageChunkPending = usePageChunkPending();
  const isOnline = useOnlineStatus();
  const stepUp = useStepUpRequest();
  const { isDark, toggleTheme } = useTheme();
  useApplyShellTheme();
  const [isNavigationOpen, setIsNavigationOpen] = useState(false);
  const isCompact = useCompactSidebar();
  const [wasCompact, setWasCompact] = useState(isCompact);
  const [sidebarCollapsed, setSidebarCollapsed] =
    useState(readSidebarCollapsed);
  const [commandOpen, setCommandOpen] = useState(false);
  const [commandMounted, setCommandMounted] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [helpMounted, setHelpMounted] = useState(false);
  const [helpReturnFocus, setHelpReturnFocus] = useState<HTMLElement | null>(
    null,
  );
  const commandOpenerRef = useRef<HTMLElement | null>(null);
  const menuToggleRef = useRef<HTMLButtonElement>(null);
  const restoreMenuFocus = useRef(false);
  const activeTenant = session.currentUser?.active_tenant;
  const currentUserID = session.currentUser?.user.id;
  const visibleNavigationItems = getVisibleNavigationItems(
    session.currentUser?.permissions ?? [],
    { hasActiveTenant: Boolean(activeTenant) },
  );
  const onSettingsPage = location.pathname.startsWith("/app/settings");
  const tenantCapabilities = useTenantCapabilities(
    activeTenant?.id,
    Boolean(activeTenant?.id),
  );
  const notificationEnabled =
    tenantCapabilities.data?.features.in_app_notifications?.enabled === true;
  const lavieEnabled =
    Boolean(activeTenant) &&
    !tenantCapabilities.isError &&
    tenantCapabilities.data?.features.lavie_ai?.enabled === true;
  const notificationTenantID =
    notificationEnabled && activeTenant ? activeTenant.id : null;
  const tenantConcealed = shouldConcealTenantScopedData(
    tenantCapabilities.error,
  );
  const sidebarCounts = useSidebarCounts({
    concealed: tenantConcealed,
    tenantID: activeTenant?.id,
    timezone: session.currentUser?.user.timezone,
    userID: currentUserID,
  });
  const systemSettings = useMemo(
    () => ({ notificationTenantID }),
    [notificationTenantID],
  );
  useAutoHideScrollbars();
  const activeMemberships =
    session.currentUser?.memberships.filter(
      (membership) => membership.status === "active",
    ) ?? [];
  const tenantOptions = activeMemberships.length
    ? activeMemberships
    : activeTenant?.status === "active"
      ? [activeTenant]
      : [];

  const currentItem =
    lavieEnabled && isLaviePath(location.pathname)
      ? LAVIE_NAVIGATION_ITEM
      : navigationItems.find((item) => location.pathname.startsWith(item.to));
  const role = session.currentUser?.active_tenant?.role ?? "guest";
  const roleLabel =
    role === "org_admin"
      ? t("shell.role.admin")
      : role === "teacher"
        ? t("shell.role.teacher")
        : role === "student"
          ? t("shell.role.student")
          : t("shell.role.guest");
  const displayName =
    session.currentUser?.user.display_name || t("shell.profile");
  const drawerActive = isNavigationOpen && isCompact;

  const closeNavigation = useCallback((restoreFocus: boolean) => {
    restoreMenuFocus.current = restoreFocus;
    setIsNavigationOpen(false);
  }, []);

  const updateSidebarCollapsed = useCallback((next: boolean) => {
    writeSidebarCollapsed(next);
    setSidebarCollapsed(next);
  }, []);

  const openCommand = useCallback(() => {
    const focused = document.activeElement;
    commandOpenerRef.current =
      focused instanceof HTMLElement && focused !== document.body
        ? focused
        : null;
    setCommandMounted(true);
    setCommandOpen(true);
  }, []);

  const openHelp = useCallback((opener: HTMLElement | null) => {
    setHelpReturnFocus(opener);
    setHelpMounted(true);
    setHelpOpen(true);
  }, []);

  const onLaviePage = lavieEnabled && isLaviePath(location.pathname);

  useEffect(() => {
    if (isCompact) return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      if (!isModifierChord(event, "b")) return;
      if (document.querySelector(".th-dialog-content, .th-menu-content")) {
        return;
      }
      if (
        isEditableTarget(event.target) ||
        isEditableTarget(document.activeElement)
      ) {
        return;
      }
      event.preventDefault();
      updateSidebarCollapsed(!sidebarCollapsed);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isCompact, sidebarCollapsed, updateSidebarCollapsed]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!isModifierChord(event, "k") || onLaviePage) return;
      if (commandOpen) {
        event.preventDefault();
        setCommandOpen(false);
        return;
      }
      if (document.querySelector(".th-dialog-content")) return;
      event.preventDefault();
      openCommand();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [commandOpen, onLaviePage, openCommand]);

  if (wasCompact !== isCompact) {
    setWasCompact(isCompact);
    if (!isCompact) setIsNavigationOpen(false);
  }

  useEffect(() => {
    if (!isNavigationOpen && restoreMenuFocus.current) {
      restoreMenuFocus.current = false;
      menuToggleRef.current?.focus();
    }
  }, [isNavigationOpen]);

  return (
    <div className="app-shell">
      <a
        className="skip-link"
        href="#main-content"
        inert={drawerActive || undefined}
      >
        {t("shell.skip")}
      </a>

      <AppSidebar
        accountEmail={session.currentUser?.user.email}
        avatarUrl={session.currentUser?.user.avatar_url}
        collapsed={sidebarCollapsed}
        counts={sidebarCounts}
        displayName={displayName}
        helpOpen={helpOpen}
        isCompact={isCompact}
        isOnline={isOnline}
        isOpen={isNavigationOpen}
        items={visibleNavigationItems}
        lavieEnabled={lavieEnabled}
        notificationsEnabled={notificationEnabled && Boolean(activeTenant)}
        onClose={closeNavigation}
        onCollapsedChange={updateSidebarCollapsed}
        onOpenHelp={openHelp}
        onOpenSearch={openCommand}
        onSignOut={() => void session.signOut()}
        roleLabel={roleLabel}
        workspaceSwitcher={
          <WorkspaceSwitcher
            activeTenant={activeTenant}
            isPending={switchWorkspace.isPending}
            onSelect={(tenantID) => {
              if (!switchWorkspace.isPending && tenantID !== activeTenant?.id) {
                switchWorkspace.mutate(tenantID);
              }
            }}
            options={tenantOptions}
          />
        }
      />

      <div className="app-workspace" inert={drawerActive || undefined}>
        <header className="app-topbar">
          <div className="app-topbar__context">
            <IconButton
              aria-expanded={isNavigationOpen}
              className="menu-toggle"
              label={
                isNavigationOpen
                  ? t("shell.closeNavigation")
                  : t("shell.openNavigation")
              }
              onClick={() => setIsNavigationOpen((open) => !open)}
              ref={menuToggleRef}
              size="sm"
              variant="secondary"
            >
              {isNavigationOpen ? <X /> : <Menu />}
            </IconButton>
            <span className="app-topbar__eyebrow">{t("brand.product")}</span>
            <strong>
              {currentItem ? t(currentItem.labelKey) : t("nav.home")}
            </strong>
          </div>
        </header>

        {switchWorkspace.isPending && (
          <p className="visually-hidden" role="status">
            {t("workspace.switching")}
          </p>
        )}

        {switchWorkspace.isError &&
          isAdminMFARequired(switchWorkspace.error) && (
            <section className="workspace-admin-mfa">
              <AdminMfaRequiredNotice
                onVerify={() => {
                  const tenantID = switchWorkspace.variables;
                  stepUp.request(
                    () => {
                      if (tenantID) switchWorkspace.mutate(tenantID);
                    },
                    { requireAal2: true },
                  );
                }}
                showSettingsLink={!onSettingsPage}
              />
            </section>
          )}

        {switchWorkspace.isError &&
          !isAdminMFARequired(switchWorkspace.error) && (
            <section className="workspace-switch-error" role="alert">
              <span>{t("workspace.selectError")}</span>
              <Button
                disabled={!switchWorkspace.variables}
                onClick={() => {
                  if (switchWorkspace.variables) {
                    switchWorkspace.mutate(switchWorkspace.variables);
                  }
                }}
                size="sm"
                variant="secondary"
              >
                {t("state.retry")}
              </Button>
            </section>
          )}

        {!isOnline && (
          <section className="connectivity-notice" role="status">
            <div>
              <strong>{t("shell.offline")}</strong>
              <p>{t("shell.offlineMessage")}</p>
            </div>
            <Button
              leadingIcon={<RefreshCw />}
              onClick={() => window.location.reload()}
              size="sm"
              variant="secondary"
            >
              {t("shell.retryConnection")}
            </Button>
          </section>
        )}

        <main id="main-content" tabIndex={-1}>
          <RouteProgressBar
            active={navigation.state !== "idle" || pageChunkPending}
          />
          {!activeTenant && (
            <section
              aria-labelledby="tenantless-notice-title"
              className="tenantless-notice"
            >
              <div>
                <h2 id="tenantless-notice-title">
                  {t("shell.noWorkspaceTitle")}
                </h2>
                <p>{t("shell.noWorkspace")}</p>
              </div>
              <Link
                className="th-button th-button--secondary th-button--sm tenantless-notice__link"
                to="/app/home"
              >
                <span aria-hidden="true" className="th-button__icon">
                  <Building2 />
                </span>
                <span>{t("shell.chooseWorkspace")}</span>
              </Link>
            </section>
          )}
          <SystemSettingsProvider value={systemSettings}>
            <Suspense fallback={<PageSkeleton />}>
              <Outlet />
            </Suspense>
          </SystemSettingsProvider>
        </main>
      </div>

      <StepUpAuthDialog {...stepUp.dialog} />

      <Suspense fallback={null}>
        {commandMounted && (
          <WorkspaceCommandDialog
            canCollapseSidebar={!isCompact}
            canViewAudit={
              Boolean(activeTenant) &&
              (session.currentUser?.permissions ?? []).includes("audit.view")
            }
            isDark={isDark}
            items={visibleNavigationItems}
            lavieEnabled={lavieEnabled}
            notificationsEnabled={notificationEnabled && Boolean(activeTenant)}
            onNavigate={() => closeNavigation(false)}
            onOpenChange={setCommandOpen}
            onOpenHelp={() => openHelp(commandOpenerRef.current)}
            onToggleSidebar={() => updateSidebarCollapsed(!sidebarCollapsed)}
            onToggleTheme={toggleTheme}
            open={commandOpen}
            returnFocusRef={commandOpenerRef}
            searchTenantID={
              activeTenant && !tenantConcealed ? activeTenant.id : undefined
            }
            searchUserID={currentUserID}
            sidebarCollapsed={sidebarCollapsed}
          />
        )}
      </Suspense>
      <Suspense fallback={null}>
        {helpMounted && (
          <SidebarHelpDialog
            isOnline={isOnline}
            lavieEnabled={lavieEnabled}
            onNavigate={() => closeNavigation(false)}
            onOpenChange={setHelpOpen}
            open={helpOpen}
            returnFocus={helpReturnFocus}
            roleLabel={roleLabel}
            workspaceName={activeTenant?.name}
          />
        )}
      </Suspense>
    </div>
  );
}
