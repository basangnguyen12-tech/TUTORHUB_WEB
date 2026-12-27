import {
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import {
  getHealth,
  type AuthorizedSearchResult,
  type CalendarItem,
  type HomeRecentFile,
  type TenantCapabilities,
} from "@tutorhub/api-client";
import { StatusBadge } from "@tutorhub/ui";
import {
  ArrowRight,
  Bell,
  Building2,
  CalendarDays,
  Check,
  Circle,
  CloudOff,
  FileText,
  Inbox,
  RotateCw,
  Search,
  Settings,
  UserRound,
  X,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentType,
  type ReactNode,
} from "react";
import { Link } from "react-router";
import {
  useHomeMessageUnread,
  useHomeNotificationUnread,
  useHomeRecentFiles,
  useHomeSearch,
  useHomeUpcomingSessions,
  isHomeSearchReady,
} from "../app/homeDashboard";
import { shortcutModifier, useI18n, type TranslationKey } from "../app/i18n";
import {
  getVisibleNavigationItems,
  LAVIE_NAVIGATION_ITEM,
  type NavigationItem,
} from "../app/routes";
import { useSession } from "../app/session";
import { tenantCapabilityQueryKeys } from "../app/tenantCapabilities";
import {
  agendaBucket,
  civilDayIndex,
  createAgendaFormatters,
  dateTileParts,
  sessionTimeText,
} from "../components/classSessionAgenda";
import {
  fileExtension,
  FileTypeIcon,
  resolveFileVisualKind,
} from "../components/FileTypeIcon";
import { LavieMark } from "../components/LavieMark";
import { ClassroomIcon, MessagesIcon } from "../components/SidebarNavIcons";
import "./HomePage.css";

const DAY_MS = 86_400_000;
const SEARCH_DEBOUNCE_MS = 200;

function getApiBaseUrl() {
  return import.meta.env.VITE_API_BASE_URL ?? "/api";
}

/**
 * HOME-BENTO-COLOR-01: each hue stands for one kind of data on this page
 * (HomePage.css): sky sessions, emerald classes, indigo messages and the
 * workspace, amber notifications, rose files.
 */
type HomeTone = "amber" | "emerald" | "indigo" | "rose" | "sky";

type HomeIcon = ComponentType<{
  "aria-hidden"?: "true";
  strokeWidth?: number;
}>;

/**
 * Everything on the page is written in the profile time zone, the one the
 * calendar query already uses. A zone this browser does not know reads as UTC.
 */
function createHomeFormatters(locale: string, timeZone: string) {
  const build = (zone: string) => ({
    agenda: createAgendaFormatters(locale, zone),
    clock: new Intl.DateTimeFormat("en-US", {
      hour: "numeric",
      hourCycle: "h23",
      minute: "numeric",
      timeZone: zone,
    }),
    moment: new Intl.DateTimeFormat(locale, {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: zone,
    }),
    monthDay: new Intl.DateTimeFormat(locale, {
      day: "numeric",
      month: "short",
      timeZone: zone,
    }),
    today: new Intl.DateTimeFormat(locale, {
      day: "numeric",
      month: "long",
      timeZone: zone,
      weekday: "long",
    }),
  });
  try {
    return build(timeZone);
  } catch {
    return build("UTC");
  }
}

type HomeFormatters = ReturnType<typeof createHomeFormatters>;

/** The current time, kept fresh while the page stays open. */
function useMinuteClock() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  return now;
}

function minuteOfDay(now: number, clock: Intl.DateTimeFormat) {
  const parts = clock.formatToParts(now);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((item) => item.type === type)?.value);
  return part("hour") * 60 + part("minute");
}

function greetingKey(minute: number): TranslationKey {
  const hour = Math.floor(minute / 60);
  if (hour < 5 || hour >= 18) return "home.greeting.evening";
  if (hour < 11) return "home.greeting.morning";
  return hour < 13 ? "home.greeting.noon" : "home.greeting.afternoon";
}

type LavieShortcut = "hidden" | "pending" | "shown";

function readLavieShortcut(
  queryClient: QueryClient,
  tenantID: string | undefined,
): LavieShortcut {
  if (!tenantID) return "hidden";
  const state = queryClient.getQueryState<TenantCapabilities>(
    tenantCapabilityQueryKeys.detail(tenantID),
  );
  if (state?.status === "pending" && state.fetchStatus === "fetching") {
    return "pending";
  }
  return state?.status === "success" &&
    state.data?.features.lavie_ai?.enabled === true
    ? "shown"
    : "hidden";
}

/**
 * Whether the Lavie AI shortcut shows. Reads the capability cache the app
 * shell fills, passively like `useSidebarCounts`: there is no observer, so
 * Home never sends a capability request. Fails closed like the sidebar item;
 * `pending` only keeps the tile's place while the shell is asking.
 */
function useLavieShortcut(tenantID: string | undefined) {
  const queryClient = useQueryClient();
  const subscribe = useCallback(
    (onChange: () => void) => queryClient.getQueryCache().subscribe(onChange),
    [queryClient],
  );
  return useSyncExternalStore(subscribe, () =>
    readLavieShortcut(queryClient, tenantID),
  );
}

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
  const notificationQuery = useHomeNotificationUnread(principal);
  const messageQuery = useHomeMessageUnread(principal);
  const recentFileQuery = useHomeRecentFiles(principal);
  const lavie = useLavieShortcut(activeTenant?.id);
  const minute = minuteOfDay(now, formatters.clock);
  const greeting = t(greetingKey(minute));
  const displayName = currentUser?.user.display_name.trim();
  const role = homeRole(activeTenant?.role);

  return (
    <div className="page-content home-dashboard">
      <header className="home-hero">
        <div className="home-hero__intro">
          <p className="home-hero__greeting">
            {displayName ? `${greeting}, ${displayName}` : greeting}
          </p>
          <h1>{t("home.title")}</h1>
          <dl className="home-facts">
            <HomeFact
              icon={<Building2 aria-hidden="true" />}
              label={t("home.workspace")}
              tone="indigo"
            >
              <span title={activeTenant?.name}>
                {activeTenant?.name ?? t("home.workspaceValue")}
              </span>
            </HomeFact>
            <HomeFact
              icon={<UserRound aria-hidden="true" />}
              label={t("home.role")}
              tone={role.tone}
            >
              <span>{t(role.labelKey)}</span>
            </HomeFact>
            <HomeFact
              icon={<CalendarDays aria-hidden="true" />}
              label={t("home.today")}
              tone="sky"
            >
              <time dateTime={civilDate(now, formatters)}>
                {formatters.today.format(now)}
              </time>
            </HomeFact>
            <div className="home-fact">
              <dt className="sr-only">{t("home.serviceTitle")}</dt>
              <dd>
                <HealthStatus />
              </dd>
            </div>
          </dl>
        </div>
        <DayProtractor minute={minute} />
        <HomeSearch {...principal} formatters={formatters} />
      </header>

      <HomeLaunch
        items={getVisibleNavigationItems(currentUser?.permissions ?? [])}
        lavie={lavie}
      />

      <section
        aria-labelledby="dashboard-cards-title"
        className="home-attention"
      >
        <div className="home-attention__heading">
          <h2 id="dashboard-cards-title">{t("home.dashboard.title")}</h2>
          <p>{t("home.dashboard.description")}</p>
        </div>

        <div className="home-cards">
          <HomeCard
            action={
              upcomingQuery.data?.length ? (
                <Link className="home-card__action" to="/app/calendar">
                  {t("home.viewCalendar")}
                </Link>
              ) : undefined
            }
            icon={<CalendarDays aria-hidden="true" />}
            title={t("home.upcoming.title")}
            tone="sky"
            wide
          >
            <UpcomingContent
              error={upcomingQuery.isError}
              formatters={formatters}
              items={upcomingQuery.data ?? []}
              loading={upcomingQuery.isPending}
              now={now}
              onRetry={() => void upcomingQuery.refetch()}
            />
          </HomeCard>

          <HomeCard
            bare
            icon={<Inbox aria-hidden="true" />}
            title={t("home.unread.title")}
            tone="indigo"
          >
            <ul className="home-kpis">
              <UnreadTile
                count={messageQuery.data?.count}
                error={messageQuery.isError}
                icon={<MessagesIcon aria-hidden="true" />}
                label={t("home.unread.messages")}
                loading={messageQuery.isPending}
                onRetry={() => void messageQuery.refetch()}
                suffix={messageQuery.data?.capped ? "+" : ""}
                to="/app/messages"
                tone="indigo"
              />
              <UnreadTile
                count={notificationQuery.data?.count}
                error={notificationQuery.isError}
                icon={<Bell aria-hidden="true" />}
                label={t("home.unread.notifications")}
                loading={notificationQuery.isPending}
                onRetry={() => void notificationQuery.refetch()}
                suffix={notificationQuery.data?.is_capped ? "+" : ""}
                to="/app/notifications"
                tone="amber"
              />
            </ul>
          </HomeCard>

          <HomeCard
            icon={<FileText aria-hidden="true" />}
            title={t("home.recentFiles.title")}
            tone="rose"
          >
            <RecentFilesContent
              error={recentFileQuery.isError}
              items={recentFileQuery.data ?? []}
              language={language}
              loading={recentFileQuery.isPending}
              onRetry={() => void recentFileQuery.refetch()}
            />
          </HomeCard>
        </div>
      </section>
    </div>
  );
}

function homeRole(role: string | undefined): {
  labelKey: TranslationKey;
  tone: HomeTone;
} {
  switch (role) {
    case "org_admin":
      return { labelKey: "shell.role.admin", tone: "rose" };
    case "teacher":
      return { labelKey: "shell.role.teacher", tone: "amber" };
    case "student":
      return { labelKey: "shell.role.student", tone: "emerald" };
    default:
      return { labelKey: "shell.role.guest", tone: "indigo" };
  }
}

/** `2026-12-28`: the civil date `instant` falls on in the profile zone. */
function civilDate(instant: number, { agenda }: HomeFormatters) {
  return new Date(civilDayIndex(instant, agenda) * DAY_MS)
    .toISOString()
    .slice(0, 10);
}

function HomeFact({
  children,
  icon,
  label,
  tone,
}: {
  children: ReactNode;
  icon: ReactNode;
  label: string;
  tone: HomeTone;
}) {
  return (
    <div className="home-fact" data-tone={tone}>
      <dt className="sr-only">{label}</dt>
      <dd>
        <span className="home-chip">
          {icon}
          {children}
        </span>
      </dd>
    </div>
  );
}

/** The page's five hues, outermost arc first. */
const protractorArcs: readonly (readonly [HomeTone, number])[] = [
  ["sky", 128],
  ["indigo", 112],
  ["emerald", 96],
  ["amber", 80],
  ["rose", 64],
];

function halfCircle(radius: number) {
  return `M${180 - radius} 190a${radius} ${radius} 0 0 1 ${radius * 2} 0`;
}

/**
 * Decorative: a protractor that reads the time of day. 06:00 is the left end
 * of the scale, noon the top and 18:00 the right end; the moon runs the same
 * arc at night.
 */
function DayProtractor({ minute }: { minute: number }) {
  const night = minute < 6 * 60 || minute >= 18 * 60;
  const elapsed = (minute + (night ? 6 : 18) * 60) % (24 * 60);
  const turn = (elapsed / (12 * 60)) * 180 - 90;
  return (
    <svg
      aria-hidden="true"
      className="home-hero__art"
      focusable="false"
      viewBox="0 0 360 190"
    >
      <path className="home-protractor__plate" d={`${halfCircle(168)}z`} />
      {/* `pathLength` makes one dash unit one degree. */}
      <path
        className="home-protractor__scale"
        d={halfCircle(161)}
        pathLength={180}
        strokeDasharray="0.5 4.5"
        strokeDashoffset={0.25}
        strokeWidth={7}
      />
      <path
        className="home-protractor__scale"
        d={halfCircle(157)}
        pathLength={180}
        strokeDasharray="0.9 29.1"
        strokeDashoffset={0.45}
        strokeWidth={15}
      />
      {protractorArcs.map(([tone, radius]) => (
        <path
          className="home-protractor__arc"
          d={halfCircle(radius)}
          data-tone={tone}
          key={tone}
        />
      ))}
      <g transform={`rotate(${turn} 180 190)`}>
        <circle className="home-protractor__glow" cx={180} cy={40} r={24} />
        <path className="home-protractor__hand" d="M180 190V60" />
        {night ? (
          <path
            className="home-protractor__moon"
            d="M187 25a16 16 0 1 0 8 21 13 13 0 0 1-8-21z"
          />
        ) : (
          <circle className="home-protractor__sun" cx={180} cy={40} r={15} />
        )}
      </g>
      <circle className="home-protractor__pivot" cx={180} cy={190} r={11} />
    </svg>
  );
}

interface LaunchTile {
  descriptionKey: TranslationKey;
  icon: HomeIcon;
  tone: HomeTone;
}

const launchTiles: Readonly<Record<string, LaunchTile>> = {
  "/app/classrooms": {
    descriptionKey: "home.launch.classrooms",
    icon: ClassroomIcon,
    tone: "emerald",
  },
  "/app/messages": {
    descriptionKey: "home.launch.messages",
    icon: MessagesIcon,
    tone: "indigo",
  },
  // Literal on purpose: routes.tsx imports this module, so its exports are
  // not initialised while this map is built.
  "/app/messages/lavie": {
    descriptionKey: "home.launch.lavie",
    icon: LavieMark,
    tone: "indigo",
  },
  "/app/calendar": {
    descriptionKey: "home.launch.calendar",
    icon: CalendarDays,
    tone: "sky",
  },
  "/app/workspace": {
    descriptionKey: "home.launch.workspace",
    icon: Building2,
    tone: "amber",
  },
  "/app/settings": {
    descriptionKey: "home.launch.settings",
    icon: Settings,
    tone: "rose",
  },
};

/** The sidebar's "Manage" group: smaller tiles that share a column. */
const managementPaths: readonly string[] = ["/app/workspace", "/app/settings"];

/**
 * Shortcuts to every area the sidebar lists, in the same order. Tile size
 * follows the sidebar's groups: learning areas are large, management small.
 */
function HomeLaunch({
  items,
  lavie,
}: {
  items: readonly NavigationItem[];
  lavie: LavieShortcut;
}) {
  const { t } = useI18n();
  const descriptionID = useId();
  const tiles = items
    .filter((item) => item.to !== "/app/home")
    .flatMap((item) =>
      item.to === "/app/messages" && lavie !== "hidden"
        ? [item, LAVIE_NAVIGATION_ITEM]
        : [item],
    );
  const canStack =
    tiles.filter((item) => managementPaths.includes(item.to)).length > 1;

  return (
    <nav aria-label={t("home.quickLinks")} className="home-launch">
      <ul data-count={tiles.length}>
        {tiles.map((item) => {
          const isLavie = item.to === LAVIE_NAVIGATION_ITEM.to;
          if (isLavie && lavie === "pending") {
            return (
              <li aria-hidden="true" key={item.to}>
                <span className="home-tile home-tile--pending" />
              </li>
            );
          }
          const tile = launchTiles[item.to];
          const Icon = tile?.icon ?? Circle;
          const tileID = `${descriptionID}${item.to}`;
          return (
            <li
              data-compact={
                canStack && managementPaths.includes(item.to)
                  ? "true"
                  : undefined
              }
              data-tone={tile?.tone ?? "indigo"}
              key={item.to}
            >
              <Link
                aria-describedby={tile ? tileID : undefined}
                aria-label={t("home.openModule", { module: t(item.labelKey) })}
                className={isLavie ? "home-tile home-tile--lavie" : "home-tile"}
                to={item.to}
              >
                <span className="home-badge">
                  <Icon aria-hidden="true" strokeWidth={1.9} />
                </span>
                <span className="home-tile__label">{t(item.labelKey)}</span>
                {tile && (
                  <span className="home-tile__description" id={tileID}>
                    {t(tile.descriptionKey)}
                  </span>
                )}
                <ArrowRight aria-hidden="true" className="home-tile__arrow" />
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function HomeCard({
  action,
  bare = false,
  children,
  icon,
  title,
  tone,
  wide = false,
}: {
  action?: ReactNode;
  /** The content brings its own coloured blocks instead of a white sheet. */
  bare?: boolean;
  children: ReactNode;
  icon: ReactNode;
  title: string;
  tone: HomeTone;
  /** Takes the full row when the cards share two columns. */
  wide?: boolean;
}) {
  return (
    <article
      className={[
        "home-card",
        bare && "home-card--bare",
        wide && "home-card--wide",
      ]
        .filter(Boolean)
        .join(" ")}
      data-tone={tone}
    >
      <header className="home-card__header">
        <span className="home-badge">{icon}</span>
        <h3>{title}</h3>
        {action}
      </header>
      {bare ? children : <div className="home-card__sheet">{children}</div>}
    </article>
  );
}

function UpcomingContent({
  error,
  formatters,
  items,
  loading,
  now,
  onRetry,
}: {
  error: boolean;
  formatters: HomeFormatters;
  items: readonly CalendarItem[];
  loading: boolean;
  now: number;
  onRetry: () => void;
}) {
  const { t } = useI18n();
  const { agenda } = formatters;
  if (loading) return <CardSkeleton />;
  if (error)
    return <CardError label={t("home.upcoming.title")} onRetry={onRetry} />;
  if (items.length === 0) {
    return (
      <CardEmpty
        action={
          <Link className="home-pill-link" to="/app/calendar">
            {t("home.viewCalendar")}
            <ArrowRight aria-hidden="true" />
          </Link>
        }
        art={<EmptyScheduleArt />}
        description={t("home.upcoming.empty")}
        title={t("home.upcoming.emptyTitle")}
      />
    );
  }
  const today = civilDayIndex(now, agenda);
  return (
    <ol className="home-list">
      {items.map((item) => {
        const startsAt = Date.parse(item.starts_at);
        const tile = dateTileParts(startsAt, agenda);
        const { kind } = agendaBucket(civilDayIndex(startsAt, agenda), today);
        const day =
          kind === "today"
            ? t("classSession.groupToday")
            : kind === "tomorrow"
              ? t("classSession.groupTomorrow")
              : formatters.monthDay.format(startsAt);
        const hours = Number.isNaN(Date.parse(item.ends_at))
          ? agenda.time.format(startsAt)
          : sessionTimeText(item.starts_at, item.ends_at, agenda);
        const live = item.status === "live";
        return (
          <li className="home-row" key={item.id}>
            <span
              aria-hidden="true"
              className="home-day"
              data-tone={live ? "emerald" : undefined}
            >
              <span className="home-day__weekday">{tile.weekday}</span>
              <span className="home-day__number">{tile.day}</span>
            </span>
            <div className="home-list__body">
              <Link to="/app/calendar">{item.title}</Link>
              <span className="home-list__meta">
                {live && (
                  <span className="home-live">{t("classSession.live")}</span>
                )}
                <time
                  data-today={kind === "today" && !live ? "true" : undefined}
                  dateTime={item.starts_at}
                >
                  {live ? hours : `${day}, ${hours}`}
                </time>
                <span className="home-class-chip" title={item.class_title}>
                  {item.class_title}
                </span>
              </span>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function RecentFilesContent({
  error,
  items,
  language,
  loading,
  onRetry,
}: {
  error: boolean;
  items: readonly HomeRecentFile[];
  language: "en" | "vi";
  loading: boolean;
  onRetry: () => void;
}) {
  const { t } = useI18n();
  if (loading) return <CardSkeleton />;
  if (error)
    return <CardError label={t("home.recentFiles.title")} onRetry={onRetry} />;
  if (items.length === 0) {
    return (
      <CardEmpty
        action={
          <Link className="home-pill-link" to="/app/classrooms">
            {t("home.viewClassrooms")}
            <ArrowRight aria-hidden="true" />
          </Link>
        }
        art={<EmptyFilesArt />}
        description={t("home.recentFiles.empty")}
        title={t("home.recentFiles.emptyTitle")}
      />
    );
  }
  return (
    <ul className="home-list">
      {items.map((file) => (
        <li className="home-row" key={file.id}>
          <HomeFileIcon
            mediaType={file.declared_media_type}
            name={file.display_name}
          />
          <div className="home-list__body">
            <Link to={`/app/classrooms/${file.class_id}#class-files-title`}>
              {file.display_name}
            </Link>
            <span className="home-list__meta">
              <span className="home-class-chip" title={file.class_title}>
                {file.class_title}
              </span>
              <span className="home-list__size">
                {formatBytes(file.size_bytes, language)}
              </span>
            </span>
          </div>
        </li>
      ))}
    </ul>
  );
}

/** The colour artwork in `/images/file-types` that names this exact format. */
function fileArtwork(name: string, mediaType: string) {
  const extension = fileExtension(name);
  switch (resolveFileVisualKind(name, mediaType)) {
    case "pdf":
      return "pdf";
    case "word":
      return "doc";
    case "excel":
      return extension === "csv" ? null : "xls";
    case "image":
      return extension === "png" || mediaType === "image/png" ? "png" : null;
    case "code":
      return extension === "html" ||
        extension === "htm" ||
        mediaType.startsWith("text/html")
        ? "html"
        : null;
    default:
      return null;
  }
}

/** Decorative; formats without artwork keep the shared colour-coded tile. */
function HomeFileIcon({
  mediaType,
  name,
}: {
  mediaType: string;
  name: string;
}) {
  const artwork = fileArtwork(name, mediaType);
  return artwork ? (
    <img
      alt=""
      className="home-file__artwork"
      decoding="async"
      height={38}
      src={`/images/file-types/${artwork}.svg`}
      width={38}
    />
  ) : (
    <FileTypeIcon fileName={name} mediaType={mediaType} />
  );
}

function UnreadTile({
  count = 0,
  error,
  icon,
  label,
  loading,
  onRetry,
  suffix,
  to,
  tone,
}: {
  count: number | undefined;
  error: boolean;
  icon: ReactNode;
  label: string;
  loading: boolean;
  onRetry: () => void;
  suffix: string;
  to: string;
  tone: HomeTone;
}) {
  const { t } = useI18n();
  const waiting = count > 0;
  return (
    <li className="home-row home-kpi" data-tone={tone}>
      <div className="home-kpi__heading">
        <span className="home-badge">{icon}</span>
        <Link aria-label={t("home.openModule", { module: label })} to={to}>
          {label}
        </Link>
      </div>
      <div className="home-kpi__value">
        {loading ? (
          <span className="home-kpi__skeleton" role="status">
            <span className="sr-only">{t("home.loading")}</span>
          </span>
        ) : error ? (
          <>
            <span className="home-kpi__state">{t("home.unread.error")}</span>
            <RetryButton label={label} onRetry={onRetry} />
          </>
        ) : (
          <>
            {/* `img` lets the short number carry its full spoken label. */}
            <strong aria-label={t("home.unread.count", { count })} role="img">
              {count}
              {suffix}
            </strong>
            <span
              className="home-kpi__state"
              data-waiting={waiting ? "true" : undefined}
            >
              {!waiting && <Check aria-hidden="true" />}
              {t(waiting ? "home.unread.waiting" : "home.unread.clear")}
            </span>
          </>
        )}
      </div>
    </li>
  );
}

function RetryButton({
  label,
  onRetry,
}: {
  label: string;
  onRetry: () => void;
}) {
  const { t } = useI18n();
  return (
    <button
      aria-label={t("home.retryArea", { area: label })}
      className="home-retry"
      onClick={onRetry}
      type="button"
    >
      <RotateCw aria-hidden="true" />
      {t("home.retryShort")}
    </button>
  );
}

function CardSkeleton() {
  const { t } = useI18n();
  return (
    <div role="status">
      <span className="sr-only">{t("home.loading")}</span>
      <SkeletonRows />
    </div>
  );
}

function SkeletonRows() {
  return (
    <div aria-hidden="true" className="home-skeleton">
      {[0, 1, 2, 3].map((row) => (
        <div className="home-skeleton__row" key={row}>
          <span />
          <span />
          <span />
        </div>
      ))}
    </div>
  );
}

function CardError({ label, onRetry }: { label: string; onRetry: () => void }) {
  const { t } = useI18n();
  return (
    <div className="home-error" role="alert">
      <CloudOff aria-hidden="true" strokeWidth={1.8} />
      <p>{t("home.cardError")}</p>
      <RetryButton label={label} onRetry={onRetry} />
    </div>
  );
}

function CardEmpty({
  action,
  art,
  description,
  title,
}: {
  action: ReactNode;
  art: ReactNode;
  description: string;
  title: string;
}) {
  return (
    <div className="home-empty">
      {art}
      <strong>{title}</strong>
      <p>{description}</p>
      {action}
    </div>
  );
}

/** A blank desk-calendar page under a small sun. */
function EmptyScheduleArt() {
  return (
    <svg
      aria-hidden="true"
      className="home-empty__art"
      focusable="false"
      viewBox="0 0 160 112"
    >
      <circle className="home-paint-tint" cx={80} cy={58} r={50} />
      <circle
        className="home-paint-fill"
        cx={120}
        cy={28}
        data-tone="amber"
        r={13}
      />
      <rect
        className="home-paint-outline"
        height={70}
        rx={11}
        width={78}
        x={41}
        y={28}
      />
      <path
        className="home-paint-fill"
        d="M41 39a11 11 0 0 1 11-11h56a11 11 0 0 1 11 11v8H41z"
      />
      <g className="home-paint-fill" data-tone="indigo">
        <rect height={15} rx={2.5} width={5} x={58} y={20} />
        <rect height={15} rx={2.5} width={5} x={97} y={20} />
      </g>
      <g className="home-paint-strong">
        <rect height={11} rx={3.5} width={13} x={50} y={56} />
        <rect height={11} rx={3.5} width={13} x={97} y={56} />
        <rect height={11} rx={3.5} width={13} x={50} y={75} />
        <rect height={11} rx={3.5} width={13} x={73.5} y={75} />
      </g>
      <rect
        className="home-paint-line"
        data-tone="emerald"
        height={11}
        rx={3.5}
        width={13}
        x={73.5}
        y={56}
      />
      <rect
        className="home-paint-line"
        data-tone="rose"
        height={11}
        rx={3.5}
        width={13}
        x={97}
        y={75}
      />
    </svg>
  );
}

/** An open folder with two sheets on their way in. */
function EmptyFilesArt() {
  return (
    <svg
      aria-hidden="true"
      className="home-empty__art"
      focusable="false"
      viewBox="0 0 160 112"
    >
      <circle className="home-paint-tint" cx={80} cy={58} r={50} />
      <path
        className="home-paint-fill"
        d="M38 46a8 8 0 0 1 8-8h20l8 9h40a8 8 0 0 1 8 8v33H38z"
      />
      <g transform="rotate(-9 66 42)">
        <rect
          className="home-paint-outline"
          data-tone="indigo"
          height={52}
          rx={5}
          width={38}
          x={48}
          y={17}
        />
        <g className="home-paint-line" data-tone="indigo">
          <rect height={4} rx={2} width={24} x={55} y={26} />
          <rect height={4} rx={2} width={17} x={55} y={34} />
        </g>
      </g>
      <g transform="rotate(8 98 42)">
        <rect
          className="home-paint-outline"
          data-tone="emerald"
          height={52}
          rx={5}
          width={38}
          x={78}
          y={22}
        />
        <g className="home-paint-line" data-tone="emerald">
          <rect height={4} rx={2} width={24} x={85} y={31} />
          <rect height={4} rx={2} width={15} x={85} y={39} />
        </g>
      </g>
      <path
        className="home-paint-line"
        d="M32 62a6 6 0 0 1 6-6h84a6 6 0 0 1 6 7l-5 28a8 8 0 0 1-8 7H45a8 8 0 0 1-8-7z"
      />
    </svg>
  );
}

function HomeSearch({
  formatters,
  tenantID,
  userID,
}: {
  formatters: HomeFormatters;
  tenantID: string | undefined;
  userID: string | undefined;
}) {
  const { t } = useI18n();
  const inputID = useId();
  const hintID = useId();
  const searchRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [searchText, setSearchText] = useState("");
  const [settledTerm, setSettledTerm] = useState("");
  const [dismissed, setDismissed] = useState(false);
  const term = searchText.trim();

  // The request waits for a short pause in typing.
  useEffect(() => {
    const timer = window.setTimeout(
      () => setSettledTerm(term),
      SEARCH_DEBOUNCE_MS,
    );
    return () => window.clearTimeout(timer);
  }, [term]);

  const searchQuery = useHomeSearch({ query: settledTerm, tenantID, userID });
  const open = isHomeSearchReady(term) && !dismissed;

  // The results float over the page, so moving on puts them away.
  useEffect(() => {
    if (!open) return undefined;
    const dismiss = (event: Event) => {
      if (
        event.target instanceof Node &&
        !searchRef.current?.contains(event.target)
      ) {
        setDismissed(true);
      }
    };
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismiss);
    };
  }, [open]);

  const clear = () => {
    setSearchText("");
    setDismissed(false);
    inputRef.current?.focus();
  };

  return (
    <div
      aria-label={t("home.search.title")}
      className="home-search"
      onKeyDown={(event) => {
        if (
          event.key !== "Escape" ||
          event.nativeEvent.isComposing ||
          searchText === ""
        ) {
          return;
        }
        event.preventDefault();
        clear();
      }}
      ref={searchRef}
      role="search"
    >
      <div className="home-search__field">
        <span className="home-search__icon">
          <Search aria-hidden="true" />
        </span>
        <label className="sr-only" htmlFor={inputID}>
          {t("home.search.label")}
        </label>
        <input
          aria-describedby={hintID}
          autoComplete="off"
          id={inputID}
          maxLength={100}
          onChange={(event) => {
            setSearchText(event.target.value);
            setDismissed(false);
          }}
          onFocus={() => setDismissed(false)}
          placeholder={t("home.search.placeholder")}
          ref={inputRef}
          type="search"
          value={searchText}
        />
        <span className="sr-only" id={hintID}>
          {t("home.search.description")}
        </span>
        {searchText ? (
          <button
            aria-label={t("home.search.clear")}
            className="home-search__clear"
            onClick={clear}
            type="button"
          >
            <X aria-hidden="true" />
          </button>
        ) : (
          // A reminder of the shell's quick search, which this field is not.
          <kbd aria-hidden="true" className="home-search__shortcut">
            {shortcutModifier().label} K
          </kbd>
        )}
      </div>
      <SearchResults
        busy={
          settledTerm !== term ||
          searchQuery.isPending ||
          (searchQuery.isError && searchQuery.isFetching)
        }
        error={settledTerm === term && searchQuery.isError}
        formatters={formatters}
        items={searchQuery.data?.items}
        onRetry={() => void searchQuery.refetch()}
        open={open}
        term={term}
      />
    </div>
  );
}

const searchKinds: Readonly<
  Record<
    AuthorizedSearchResult["kind"],
    { icon: HomeIcon; labelKey: TranslationKey; tone: HomeTone }
  >
> = {
  conversation: {
    icon: MessagesIcon,
    labelKey: "home.search.kindConversation",
    tone: "indigo",
  },
  file: { icon: FileText, labelKey: "home.search.kindFile", tone: "rose" },
  session: {
    icon: CalendarDays,
    labelKey: "home.search.kindSession",
    tone: "sky",
  },
};

function SearchResults({
  busy,
  error,
  formatters,
  items,
  onRetry,
  open,
  term,
}: {
  busy: boolean;
  error: boolean;
  formatters: HomeFormatters;
  items: readonly AuthorizedSearchResult[] | undefined;
  onRetry: () => void;
  open: boolean;
  term: string;
}) {
  const { t } = useI18n();
  const empty = !busy && !error && items?.length === 0;
  const status =
    !open || (error && !busy)
      ? ""
      : busy
        ? t("home.search.loading")
        : empty
          ? t("home.search.empty", { query: term })
          : t("home.search.count", { count: items?.length ?? 0 });

  // The status line stays mounted so its changes are announced.
  return (
    <div
      className={
        !open
          ? "sr-only"
          : empty
            ? "home-results home-results--empty"
            : "home-results"
      }
    >
      <p className="home-results__status" role="status">
        {status}
      </p>
      {open && error && !busy && (
        <div className="home-results__error" data-tone="rose" role="alert">
          <span>{t("home.search.error")}</span>
          <RetryButton label={t("home.search.title")} onRetry={onRetry} />
        </div>
      )}
      {open && empty && (
        <p className="home-results__hint">{t("home.search.emptyHint")}</p>
      )}
      {open && busy && !items?.length && (
        <div data-tone="indigo">
          <SkeletonRows />
        </div>
      )}
      {open && !error && Boolean(items?.length) && (
        <ul
          aria-busy={busy}
          aria-label={t("home.search.results")}
          className="home-results__list"
        >
          {items?.map((item) => {
            const { icon: Icon, labelKey, tone } = searchKinds[item.kind];
            return (
              <li
                className="home-row home-result"
                data-tone={tone}
                key={`${item.kind}-${item.id}`}
              >
                <span className="home-badge">
                  <Icon aria-hidden="true" strokeWidth={1.9} />
                </span>
                <div className="home-result__body">
                  <Link to={searchResultLink(item)}>{item.title}</Link>
                  <span className="home-result__meta">
                    <span>{searchContext(item, t)}</span>
                    <time dateTime={item.occurred_at}>
                      {formatters.moment.format(Date.parse(item.occurred_at))}
                    </time>
                  </span>
                </div>
                <span className="home-kind" data-kind={item.kind}>
                  {t(labelKey)}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function searchResultLink(item: AuthorizedSearchResult) {
  if (item.kind === "conversation") return `/app/messages/${item.id}`;
  if (item.kind === "file" && item.class_id) {
    return `/app/classrooms/${item.class_id}#class-files-title`;
  }
  return "/app/calendar";
}

function searchContext(
  item: AuthorizedSearchResult,
  t: ReturnType<typeof useI18n>["t"],
) {
  if (item.kind !== "conversation") return item.context;
  return item.context === "direct"
    ? t("home.search.directConversation")
    : t("home.search.classConversation");
}

function formatBytes(value: number, language: "en" | "vi") {
  if (value < 1_000_000) return `${Math.max(1, Math.round(value / 1000))} KB`;
  return `${new Intl.NumberFormat(language === "vi" ? "vi-VN" : "en-US", {
    maximumFractionDigits: 1,
  }).format(value / 1_000_000)} MB`;
}

function HealthStatus() {
  const { t } = useI18n();
  const healthQuery = useQuery({
    queryKey: ["core-api", "health"],
    queryFn: ({ signal }) => getHealth({ baseUrl: getApiBaseUrl(), signal }),
  });

  if (healthQuery.isPending) {
    return <span className="health-skeleton">{t("home.serviceLoading")}</span>;
  }
  if (healthQuery.isSuccess) {
    return (
      <StatusBadge tone="success">
        {t("home.serviceReady", { environment: healthQuery.data.environment })}
      </StatusBadge>
    );
  }
  return <StatusBadge tone="danger">{t("home.serviceError")}</StatusBadge>;
}
