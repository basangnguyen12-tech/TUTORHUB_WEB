/* eslint-disable react-refresh/only-export-components -- Cấu hình định tuyến được đặt chung tệp với các thành phần bảo vệ quyền truy cập tuyến đường. */
// Tệp routes.tsx định nghĩa sơ đồ định tuyến trung tâm của ứng dụng Web (React Router):
//   - Tách gói tải lười (lazy-loading) cho các phân hệ nặng như Đăng nhập, Lịch, Tin nhắn, Phòng học WebRTC.
//   - Bảo vệ các tuyến đường cần đăng nhập (ProtectedRoute), cần workspace đang hoạt động (WorkspaceRoute)
//     và kiểm tra quyền hạn/cờ tính năng trước khi hiển thị trang.

import { Navigate, Outlet, type RouteObject, useLocation } from "react-router";
import type { CurrentUser } from "@tutorhub/api-client";
import { Button, ErrorState } from "@tutorhub/ui";
import { RefreshCw } from "lucide-react";
import { Suspense } from "react";
import { AppShell } from "../components/AppShell";
import { PageSkeleton } from "../components/PageSkeleton";
import { DashboardPage } from "../pages/AppPages";
import {
  ClassroomDetailPage,
  ClassroomListPage,
} from "../pages/ClassroomPages";
import {
  WorkspaceOnboardingPage,
  WorkspaceSelectionPage,
} from "../pages/WorkspacePages";
import { ProfileSettingsPage } from "../pages/ProfileSettingsPage";
import { WorkspaceManagementPage } from "../pages/WorkspaceManagementPage";
import { AuditLogPage } from "../pages/AuditLogPage";
import { NotificationCenterPage } from "../pages/NotificationCenterPage";
import { NotificationPreferencesPage } from "../pages/NotificationPreferencesPage";
import {
  MembershipInvitationAcceptedPage,
  MembershipInvitationPage,
} from "../pages/MembershipInvitationPage";
import { ClassInvitationPage } from "../pages/ClassInvitationPage";
import { ExternalCalendarRSVPPage } from "../pages/ExternalCalendarRSVPPage";
import { PublicAvailabilityPollPage } from "../pages/PublicAvailabilityPollPage";
import {
  ForbiddenPage,
  AuthenticationErrorPage,
  LoadingScreen,
  NotFoundPage,
  OfflinePage,
  RouteErrorBoundary,
  SignedOutPage,
} from "../pages/RouteStates";
import { useSession } from "./session";
import { useI18n, type TranslationKey } from "./i18n";
import { lazyPage } from "./lazyPage";
import { useTenantCapabilities } from "./tenantCapabilities";

const SignInPage = lazyPage(() =>
  import("../pages/SignInPage").then((module) => ({
    default: module.SignInPage,
  })),
);
const AccountLinkPage = lazyPage(() =>
  import("../pages/AccountLinkPage").then((module) => ({
    default: module.AccountLinkPage,
  })),
);
const CompleteRegistrationPage = lazyPage(() =>
  import("../pages/CompleteRegistrationPage").then((module) => ({
    default: module.CompleteRegistrationPage,
  })),
);
const DataDeletionStatusPage = lazyPage(() =>
  import("../pages/DataDeletionStatusPage").then((module) => ({
    default: module.DataDeletionStatusPage,
  })),
);
const ClassroomPreJoinPage = lazyPage(() =>
  import("../pages/LiveKitPages").then((module) => ({
    default: module.ClassroomPreJoinPage,
  })),
);
const CalendarPage = lazyPage(() =>
  import("../pages/CalendarPage").then((module) => ({
    default: module.CalendarPage,
  })),
);
const ConversationsPage = lazyPage(() =>
  import("../pages/ConversationsPage").then((module) => ({
    default: module.ConversationsPage,
  })),
);
const AvailabilityPollManagementPage = lazyPage(() =>
  import("../pages/AvailabilityPollManagementPage").then((module) => ({
    default: module.AvailabilityPollManagementPage,
  })),
);
const ClassroomRoomPage = lazyPage(() =>
  import("../pages/LiveKitPages").then((module) => ({
    default: module.ClassroomRoomPage,
  })),
);
const MediaSpacePreJoinPage = lazyPage(() =>
  import("../pages/MediaSpacePages").then((module) => ({
    default: module.MediaSpacePreJoinPage,
  })),
);
const MediaSpaceRoomPage = lazyPage(() =>
  import("../pages/MediaSpaceRoomPage").then((module) => ({
    default: module.MediaSpaceRoomPage,
  })),
);

export interface NavigationItem {
  to: string;
  labelKey: TranslationKey;
  requiredPermission?: CurrentUser["permissions"][number];
  showInSidebar?: boolean;
  tenantless?: boolean;
}

// navigationItems khai báo danh sách các mục điều hướng chính trên thanh bên ứng dụng.
export const navigationItems: readonly NavigationItem[] = [
  { to: "/app/home", labelKey: "nav.home" },
  {
    to: "/app/notifications",
    labelKey: "nav.notifications",
    showInSidebar: false,
  },
  { to: "/app/classrooms", labelKey: "nav.classrooms" },
  { to: "/app/messages", labelKey: "nav.messages" },
  { to: "/app/calendar", labelKey: "nav.calendar" },
  {
    to: "/app/workspace",
    labelKey: "nav.workspace",
    requiredPermission: "tenant.view",
  },
  { to: "/app/settings", labelKey: "nav.settings", tenantless: true },
];

// LAVIE_NAVIGATION_ITEM là mục điều hướng dẫn thẳng vào không gian trợ lý học thuật Lavie AI.
export const LAVIE_NAVIGATION_ITEM: NavigationItem = {
  to: "/app/messages/lavie",
  labelKey: "nav.lavie",
};

// isLaviePath kiểm tra đường dẫn hiện tại có thuộc không gian Lavie AI hay không.
export function isLaviePath(pathname: string) {
  const base = LAVIE_NAVIGATION_ITEM.to;
  return pathname === base || pathname.startsWith(`${base}/`);
}

// isTenantlessPath xác định các trang vẫn cho phép mở khi người dùng chưa chọn hoặc chưa có workspace (ví dụ Thiết lập tài khoản).
export function isTenantlessPath(pathname: string) {
  return navigationItems.some(
    (item) =>
      item.tenantless === true &&
      (pathname === item.to || pathname.startsWith(`${item.to}/`)),
  );
}

// getVisibleNavigationItems lọc danh sách mục thanh bên theo quyền hạn thực tế của người dùng đang đăng nhập.
export function getVisibleNavigationItems(
  permissions: CurrentUser["permissions"],
  { hasActiveTenant = true }: { hasActiveTenant?: boolean } = {},
) {
  return navigationItems.filter(
    (item) =>
      item.showInSidebar !== false &&
      (hasActiveTenant || item.tenantless === true) &&
      (!item.requiredPermission ||
        permissions.includes(item.requiredPermission)),
  );
}

// ProtectedRoute chặn người dùng chưa đăng nhập và chuyển hướng về trang /sign-in.
function ProtectedRoute() {
  const session = useSession();
  const location = useLocation();

  if (!navigator.onLine) {
    return <OfflinePage />;
  }

  if (session.status === "loading") {
    return <LoadingScreen />;
  }

  if (session.status === "error") {
    return <AuthenticationErrorPage />;
  }

  if (session.status === "unauthenticated") {
    return <Navigate replace state={{ from: location }} to="/sign-in" />;
  }

  return <Outlet />;
}

// WorkspaceRoute yêu cầu người dùng phải có workspace đang hoạt động hoặc điều hướng sang màn hình chọn/tạo tổ chức.
function WorkspaceRoute() {
  const session = useSession();
  const location = useLocation();
  const currentUser = session.currentUser;

  if (!currentUser) {
    return <AuthenticationErrorPage />;
  }
  if (!currentUser.active_tenant && isTenantlessPath(location.pathname)) {
    return <Outlet />;
  }
  if (!currentUser.active_tenant && currentUser.memberships.length === 0) {
    return <WorkspaceOnboardingPage />;
  }
  if (!currentUser.active_tenant) {
    return <WorkspaceSelectionPage />;
  }

  return <Outlet />;
}

// PermissionRoute kiểm tra quyền cụ thể (ví dụ tenant.view) trước khi cho phép mở trang quản trị.
function PermissionRoute({
  permission,
}: {
  permission: CurrentUser["permissions"][number];
}) {
  const session = useSession();

  if (!session.currentUser?.permissions.includes(permission)) {
    return <Navigate replace to="/forbidden" />;
  }

  return <Outlet />;
}

function NotificationFeatureRoute() {
  const { t } = useI18n();
  const session = useSession();
  const tenantID = session.currentUser?.active_tenant?.id;
  const capabilities = useTenantCapabilities(tenantID, Boolean(tenantID));

  if (capabilities.isPending) {
    return <PageSkeleton />;
  }
  if (capabilities.isError) {
    return (
      <div className="page-content notification-center">
        <ErrorState
          actions={
            <Button
              leadingIcon={<RefreshCw />}
              onClick={() => void capabilities.refetch()}
              variant="secondary"
            >
              {t("state.retry")}
            </Button>
          }
          description={t("notifications.capabilitiesErrorDescription")}
          title={t("notifications.capabilitiesErrorTitle")}
        />
      </div>
    );
  }
  if (capabilities.data?.features.in_app_notifications?.enabled !== true) {
    return <Navigate replace to="/forbidden" />;
  }

  return <Outlet />;
}

function AvailabilityPollFeatureRoute() {
  const { t } = useI18n();
  const session = useSession();
  const tenantID = session.currentUser?.active_tenant?.id;
  const capabilities = useTenantCapabilities(tenantID, Boolean(tenantID));

  if (capabilities.isPending) {
    return <PageSkeleton />;
  }
  if (capabilities.isError) {
    return (
      <div className="page-content availability-poll-route-state">
        <ErrorState
          actions={
            <Button
              leadingIcon={<RefreshCw />}
              onClick={() => void capabilities.refetch()}
              variant="secondary"
            >
              {t("state.retry")}
            </Button>
          }
          description={t("availabilityPolls.capabilitiesErrorDescription")}
          title={t("availabilityPolls.capabilitiesErrorTitle")}
        />
      </div>
    );
  }
  if (capabilities.data?.features.availability_polls?.enabled !== true) {
    return <Navigate replace to="/forbidden" />;
  }

  return <Outlet />;
}

function throwSystemError(): never {
  throw new Response("Temporary route error", {
    status: 503,
    statusText: "Service unavailable",
  });
}

// createAppRoutes khởi tạo toàn bộ cây tuyến đường công khai và nội bộ của ứng dụng TutorHub.
export function createAppRoutes(): RouteObject[] {
  return [
    {
      path: "/",
      element: <Navigate replace to="/app/home" />,
    },
    {
      path: "/app",
      element: <ProtectedRoute />,
      hydrateFallbackElement: <LoadingScreen />,
      children: [
        {
          element: <WorkspaceRoute />,
          children: [
            {
              element: <AppShell />,
              errorElement: <RouteErrorBoundary />,
              children: [
                { index: true, element: <Navigate replace to="home" /> },
                { path: "home", element: <DashboardPage /> },
                {
                  path: "classrooms",
                  element: <ClassroomListPage />,
                },
                {
                  path: "classrooms/:classId",
                  element: <ClassroomDetailPage />,
                },
                {
                  path: "classrooms/:classId/prejoin",
                  element: <ClassroomPreJoinPage />,
                },
                {
                  path: "messages",
                  element: <ConversationsPage />,
                },
                {
                  path: "messages/lavie",
                  element: <ConversationsPage />,
                },
                {
                  path: "messages/lavie/:threadId",
                  element: <ConversationsPage />,
                },
                {
                  path: "messages/:conversationId",
                  element: <ConversationsPage />,
                },
                {
                  path: "calendar",
                  element: <CalendarPage />,
                },
                {
                  element: <AvailabilityPollFeatureRoute />,
                  children: [
                    {
                      path: "calendar/availability-polls",
                      element: <AvailabilityPollManagementPage />,
                    },
                  ],
                },
                {
                  path: "settings",
                  element: <ProfileSettingsPage />,
                },
                {
                  element: <NotificationFeatureRoute />,
                  children: [
                    {
                      path: "notifications",
                      element: <NotificationCenterPage />,
                    },
                    {
                      path: "notifications/preferences",
                      element: <NotificationPreferencesPage />,
                    },
                  ],
                },
                {
                  path: "workspace",
                  element: <WorkspaceManagementPage />,
                },
                {
                  element: <PermissionRoute permission="audit.view" />,
                  children: [
                    {
                      path: "workspace/audit",
                      element: <AuditLogPage />,
                    },
                  ],
                },
                {
                  path: "system-error",
                  element: <div aria-hidden="true" />,
                  loader: throwSystemError,
                },
              ],
            },
            {
              path: "classrooms/:classId/room",
              element: <ClassroomRoomPage />,
              errorElement: <RouteErrorBoundary />,
            },
            {
              path: "media/spaces/:spaceId/prejoin",
              element: <MediaSpacePreJoinPage />,
              errorElement: <RouteErrorBoundary />,
            },
            {
              path: "media/spaces/:spaceId/instances/:roomInstanceId/room",
              element: <MediaSpaceRoomPage />,
              errorElement: <RouteErrorBoundary />,
            },
          ],
        },
      ],
    },
    { path: "/forbidden", element: <ForbiddenPage /> },
    { path: "/class-invite", element: <ClassInvitationPage /> },
    { path: "/calendar/respond", element: <ExternalCalendarRSVPPage /> },
    {
      path: "/availability/:publicId",
      element: <PublicAvailabilityPollPage />,
    },
    { path: "/invite", element: <MembershipInvitationPage /> },
    {
      path: "/invite/accepted",
      element: <MembershipInvitationAcceptedPage />,
    },
    {
      path: "/sign-in",
      element: (
        <Suspense fallback={<LoadingScreen />}>
          <SignInPage />
        </Suspense>
      ),
    },
    {
      path: "/account-link",
      element: (
        <Suspense fallback={<LoadingScreen />}>
          <AccountLinkPage />
        </Suspense>
      ),
    },
    {
      path: "/complete-registration",
      element: (
        <Suspense fallback={<LoadingScreen />}>
          <CompleteRegistrationPage />
        </Suspense>
      ),
    },
    {
      path: "/legal/data-deletion",
      element: (
        <Suspense fallback={<LoadingScreen />}>
          <DataDeletionStatusPage />
        </Suspense>
      ),
    },
    { path: "/signed-out", element: <SignedOutPage /> },
    { path: "/offline", element: <OfflinePage /> },
    { path: "*", element: <NotFoundPage /> },
  ];
}
