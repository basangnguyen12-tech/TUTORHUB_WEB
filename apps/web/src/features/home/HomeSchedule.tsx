import type { CalendarItem } from "@tutorhub/api-client";
import { Button } from "@tutorhub/ui";
import { CalendarDays, Video } from "lucide-react";
import { useId } from "react";
import { Link, useNavigate } from "react-router";
import type { ClassCoverTheme } from "../../app/classroomPreferences";
import { useI18n } from "../../app/i18n";
import {
  MediaSpaceNotReadyError,
  useLaunchMediaSpace,
} from "../../app/mediaSpaces";
import { ClassCoverArt } from "../../components/ClassCoverArt";
import {
  homeDay,
  nearDayKey,
  sameMonth,
  type HomeFormatters,
} from "./homeFormat";
import {
  HomeSection,
  LoadingLabel,
  PanelEmpty,
  PanelError,
  SkeletonRows,
} from "./HomeParts";
import {
  groupByDay,
  sessionHours,
  sessionPath,
  sessionPhase,
  sessionProgress,
  sessionRoom,
} from "./homeSessions";

export type CoverFor = (classID: string) => ClassCoverTheme;

/** Whether this workspace has live rooms; `pending` while the shell asks. */
export type RoomsState = "off" | "on" | "pending";

interface ScheduleContext {
  coverFor: CoverFor;
  formatters: HomeFormatters;
  now: number;
}

/**
 * The next session as a card of its own, wearing its class's cover, and the
 * ones after it as a short agenda.
 */
export function HomeSchedule({
  error,
  loading,
  onRetry,
  rooms,
  sessions,
  tenantID,
  ...context
}: ScheduleContext & {
  error: boolean;
  loading: boolean;
  onRetry: () => void;
  rooms: RoomsState;
  /** Sessions that are not over, sorted by start. */
  sessions: readonly CalendarItem[];
  tenantID: string | undefined;
}) {
  const { t } = useI18n();
  const title = t("home.upcoming.title");
  const next = sessions.find((item) => item.status === "live") ?? sessions[0];
  const rest = sessions.filter((item) => item !== next);

  let body;
  if (loading) {
    body = (
      <div className="home-schedule__body">
        <LoadingLabel />
        <div aria-hidden="true" className="home-panel home-next">
          <span className="home-bone home-next__cover" />
          <div className="home-next__body home-next__body--loading">
            <span className="home-bone" />
            <span className="home-bone" />
            <span className="home-bone" />
          </div>
        </div>
        <div className="home-panel home-agenda">
          <SkeletonRows rows={3} />
        </div>
      </div>
    );
  } else if (error) {
    body = <PanelError label={title} onRetry={onRetry} />;
  } else if (!next) {
    body = (
      <PanelEmpty
        description={t("home.upcoming.empty")}
        icon={<CalendarDays aria-hidden="true" />}
        title={t("home.upcoming.emptyTitle")}
      />
    );
  } else {
    body = (
      <div className="home-schedule__body">
        <NextSession
          {...context}
          item={next}
          key={next.id}
          rooms={rooms}
          tenantID={tenantID}
        />
        {rest.length > 0 && <Agenda {...context} items={rest} />}
      </div>
    );
  }

  return (
    <HomeSection
      className="home-schedule"
      link={
        <Link className="home-section__link" to="/app/calendar">
          {t("home.viewCalendar")}
        </Link>
      }
      title={title}
    >
      {body}
    </HomeSection>
  );
}

function NextSession({
  coverFor,
  formatters,
  item,
  now,
  rooms,
  tenantID,
}: ScheduleContext & {
  item: CalendarItem;
  rooms: RoomsState;
  tenantID: string | undefined;
}) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const launch = useLaunchMediaSpace(tenantID);
  const titleID = useId();
  const startsAt = Date.parse(item.starts_at);
  const phase = sessionPhase(item, now);
  const nearDay = nearDayKey(
    homeDay(startsAt, formatters),
    homeDay(now, formatters),
  );
  const canHost = item.viewer_capabilities?.can_edit === true;
  const when =
    phase === "live"
      ? t("classSession.live")
      : phase === "started"
        ? t("home.next.started")
        : phase === "soon"
          ? t("home.next.soon", {
              count: Math.ceil((startsAt - now) / 60_000),
            })
          : nearDay
            ? t(nearDay)
            : formatters.longDay.format(startsAt);

  return (
    <article
      aria-labelledby={titleID}
      className="home-panel home-next"
      data-phase={phase}
    >
      <div className="home-next__cover">
        <ClassCoverArt theme={coverFor(item.class_id)} />
        {phase === "live" && (
          // The hours next to it say the same in words.
          <span aria-hidden="true" className="home-next__progress">
            <span>
              <span
                style={{ inlineSize: `${sessionProgress(item, now) * 100}%` }}
              />
            </span>
          </span>
        )}
      </div>
      <div className="home-next__body">
        <p className="home-next__when">
          <strong className={phase === "live" ? "home-live" : undefined}>
            {when}
          </strong>
          <time dateTime={item.starts_at}>
            {sessionHours(item, formatters)}
          </time>
        </p>
        <h3 id={titleID}>
          <Link to={sessionPath(item, formatters)}>{item.title}</Link>
        </h3>
        <p className="home-next__class">{item.class_title}</p>
        <div className="home-next__actions">
          {phase !== "later" && rooms !== "off" && (
            <Button
              className="home-cta"
              disabled={rooms === "pending"}
              leadingIcon={<Video />}
              loading={launch.isPending}
              loadingLabel={t("media.launch.opening")}
              onClick={() =>
                launch.mutate(
                  { canStart: canHost, source: sessionRoom(item) },
                  {
                    onSuccess: (space) =>
                      void navigate(`/app/media/spaces/${space.id}/prejoin`, {
                        state: {
                          classTitle: item.class_title,
                          returnTo: "/app/home",
                        },
                      }),
                  },
                )
              }
            >
              {canHost && phase !== "live"
                ? t("media.launch.start")
                : t("media.launch.join")}
            </Button>
          )}
          <Link className="home-pill" to={`/app/classrooms/${item.class_id}`}>
            {t("home.next.openClass")}
          </Link>
        </div>
        {launch.isError && (
          <p className="home-next__error" role="alert">
            {launch.error instanceof MediaSpaceNotReadyError
              ? t("media.launch.notReady")
              : t("media.launch.error")}
          </p>
        )}
      </div>
    </article>
  );
}

/** One entry per day; the date stands once beside that day's sessions. */
function Agenda({
  coverFor,
  formatters,
  items,
  now,
}: ScheduleContext & { items: readonly CalendarItem[] }) {
  const { t } = useI18n();
  const today = homeDay(now, formatters);
  return (
    <ol className="home-panel home-agenda">
      {groupByDay(items, formatters).map(({ day, items: sessions }) => {
        const startsAt = Date.parse(sessions[0]?.starts_at ?? "");
        const nearDay = nearDayKey(day, today);
        return (
          <li className="home-agenda__day" key={day}>
            <span
              aria-hidden="true"
              className="home-agenda__date"
              data-today={day === today ? "true" : undefined}
            >
              <span>
                {(sameMonth(day, today)
                  ? formatters.day
                  : formatters.dayMonth
                ).format(startsAt)}
              </span>
              <small>{formatters.agenda.weekdayShort.format(startsAt)}</small>
            </span>
            <span className="sr-only">
              {nearDay ? t(nearDay) : formatters.longDay.format(startsAt)}
            </span>
            <ul>
              {sessions.map((item) => (
                <li
                  className="home-row home-agenda__session"
                  data-cover={coverFor(item.class_id)}
                  key={item.id}
                >
                  <Link title={item.title} to={sessionPath(item, formatters)}>
                    {item.title}
                  </Link>
                  <p>
                    <time dateTime={item.starts_at}>
                      {formatters.agenda.time.format(
                        Date.parse(item.starts_at),
                      )}
                    </time>
                    <span title={item.class_title}>{item.class_title}</span>
                  </p>
                </li>
              ))}
            </ul>
          </li>
        );
      })}
    </ol>
  );
}
