// Tệp AppPages.tsx cài đặt trang Tổng quan (/app/home):
// hiển thị phiên học sắp diễn ra hoặc đang mở kèm nút vào phòng học, danh sách tin nhắn chưa đọc
// (ẩn nội dung riêng tư khi chia sẻ màn hình), lưới các lớp đang theo học, tệp học liệu mới cập nhật và trạng thái hệ thống.

import {
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { getHealth, type TenantCapabilities } from "@tutorhub/api-client";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import { useClassList } from "../app/classes";
import {
  orderClassesWithPins,
  useClassroomPreferences,
} from "../app/classroomPreferences";
import {
  homeUpcomingLimit,
  useHomeMessageUnread,
  useHomeNotificationUnread,
  useHomeRecentFiles,
  useHomeUpcomingSessions,
} from "../app/homeDashboard";
import { useI18n } from "../app/i18n";
import { useSession } from "../app/session";
import { tenantCapabilityQueryKeys } from "../app/tenantCapabilities";
import { HomeClasses } from "../features/home/HomeClasses";
import { HomeFiles } from "../features/home/HomeFiles";
import {
  civilDate,
  createHomeFormatters,
  greetingKey,
  homeDay,
} from "../features/home/homeFormat";
import { HomeInbox } from "../features/home/HomeInbox";
import { HomeSchedule, type RoomsState } from "../features/home/HomeSchedule";
import { HomeSearch } from "../features/home/HomeSearch";
import "./HomePage.css";

function getApiBaseUrl() {
  return import.meta.env.VITE_API_BASE_URL ?? "/api";
}

// useMinuteClock cập nhật đồng hồ mỗi phút để tính chính xác thời điểm mở nút Vào phòng học trên trang Tổng quan.
function useMinuteClock() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  return now;
}

function readRoomsState(
  queryClient: QueryClient,
  tenantID: string | undefined,
): RoomsState {
  if (!tenantID) return "off";
  const state = queryClient.getQueryState<TenantCapabilities>(
    tenantCapabilityQueryKeys.detail(tenantID),
  );
  if (state?.status === "pending" && state.fetchStatus === "fetching") {
    return "pending";
  }
  return state?.status === "success" &&
    state.data?.features.classroom_media_rooms?.enabled === true
    ? "on"
    : "off";
}

// useRoomsState kiểm tra cờ tính năng phòng học trực tuyến của workspace từ bộ nhớ đệm khả năng hệ thống.
function useRoomsState(tenantID: string | undefined) {
  const queryClient = useQueryClient();
  const subscribe = useCallback(
    (onChange: () => void) => queryClient.getQueryCache().subscribe(onChange),
    [queryClient],
  );
  return useSyncExternalStore(subscribe, () =>
    readRoomsState(queryClient, tenantID),
  );
}

// DashboardPage hợp nhất dữ liệu lịch học, hội thoại chưa đọc, lớp học và học liệu gần đây trên màn hình Tổng quan.
export function DashboardPage() {
  const { language, t } = useI18n();
  const session = useSession();
  const now = useMinuteClock();
  const currentUser = session.currentUser;
  const activeTenant = currentUser?.active_tenant;
  const principal = {
    tenantID: activeTenant?.id,
    userID: currentUser?.user.id,
  };
  const timezone = currentUser?.user.timezone ?? "UTC";
  const formatters = useMemo(
    () => createHomeFormatters(language === "vi" ? "vi-VN" : "en-US", timezone),
    [language, timezone],
  );
  const upcomingQuery = useHomeUpcomingSessions({ ...principal, timezone });
  const classesQuery = useClassList(activeTenant?.id);
  const notificationQuery = useHomeNotificationUnread(principal);
  const messageQuery = useHomeMessageUnread(principal);
  const recentFileQuery = useHomeRecentFiles(principal);
  const rooms = useRoomsState(activeTenant?.id);
  const { coverFor, preferences } = useClassroomPreferences(
    activeTenant?.id,
    currentUser?.user.id,
  );
  const classes = useMemo(
    () =>
      orderClassesWithPins(
        (classesQuery.data?.pages ?? [])
          .flatMap((page) => page.items)
          .filter((classroom) => classroom.status !== "archived"),
        preferences,
      ),
    [classesQuery.data?.pages, preferences],
  );
  const sessions = (upcomingQuery.data ?? []).filter(
    (item) => !(Date.parse(item.ends_at) <= now),
  );
  const sessionsComplete =
    upcomingQuery.isSuccess && upcomingQuery.data.length < homeUpcomingLimit;

  const today = homeDay(now, formatters);
  const sessionsToday = sessions.filter(
    (item) => homeDay(Date.parse(item.starts_at), formatters) <= today,
  ).length;
  const greeting = t(greetingKey(now, formatters));
  const displayName = currentUser?.user.display_name.trim();

  return (
    <div className="page-content home-dashboard">
      <header className="home-header">
        <h1 className="sr-only">{t("home.title")}</h1>
        <div>
          <p className="home-header__greeting">
            {displayName ? `${greeting}, ${displayName}` : greeting}
          </p>
          <p className="home-header__day">
            <time dateTime={civilDate(today)}>
              {formatters.longDay.format(now)}
            </time>
            <span className="home-header__workspace">{activeTenant?.name}</span>
            {upcomingQuery.isSuccess && sessions.length > 0 && (
              <span>
                {sessionsToday === 0
                  ? t("home.today.none")
                  : sessionsToday === homeUpcomingLimit
                    ? t("home.today.atLeast", { count: sessionsToday })
                    : t("home.today.some", { count: sessionsToday })}
              </span>
            )}
          </p>
        </div>
        <HomeSearch {...principal} formatters={formatters} />
      </header>

      <div className="home-now">
        <HomeSchedule
          coverFor={coverFor}
          error={upcomingQuery.isError}
          formatters={formatters}
          loading={upcomingQuery.isPending}
          now={now}
          onRetry={() => void upcomingQuery.refetch()}
          rooms={rooms}
          sessions={sessions}
          tenantID={activeTenant?.id}
        />
        <HomeInbox
          coverFor={coverFor}
          messages={{
            data: messageQuery.data,
            error: messageQuery.isError,
            loading: messageQuery.isPending,
            onRetry: () => void messageQuery.refetch(),
          }}
          notifications={{
            data: notificationQuery.data && {
              capped: notificationQuery.data.is_capped,
              count: notificationQuery.data.count,
            },
            error: notificationQuery.isError,
            loading: notificationQuery.isPending,
            onRetry: () => void notificationQuery.refetch(),
          }}
        />
      </div>

      <HomeClasses
        canCreate={currentUser?.permissions.includes("class.create") ?? false}
        classes={classes}
        coverFor={coverFor}
        error={classesQuery.isError}
        formatters={formatters}
        loading={classesQuery.isPending}
        now={now}
        onRetry={() => void classesQuery.refetch()}
        sessions={upcomingQuery.isError ? [] : sessions}
        sessionsComplete={sessionsComplete}
      />

      <HomeFiles
        error={recentFileQuery.isError}
        files={recentFileQuery.data ?? []}
        formatters={formatters}
        loading={recentFileQuery.isPending}
        now={now}
        onRetry={() => void recentFileQuery.refetch()}
      />

      <HealthStatus />
    </div>
  );
}

// HealthStatus hiển thị chỉ báo trạng thái kết nối dịch vụ máy chủ ở chân trang Tổng quan.
function HealthStatus() {
  const { t } = useI18n();
  const healthQuery = useQuery({
    queryKey: ["core-api", "health"],
    queryFn: ({ signal }) => getHealth({ baseUrl: getApiBaseUrl(), signal }),
  });
  return (
    <p
      className="home-status"
      data-status={healthQuery.isPending ? "pending" : healthQuery.status}
    >
      {healthQuery.isPending
        ? t("home.serviceLoading")
        : healthQuery.isSuccess
          ? t("home.serviceReady")
          : t("home.serviceError")}
    </p>
  );
}
