import type { CalendarItem, ClassroomClass } from "@tutorhub/api-client";
import { CalendarDays, Plus } from "lucide-react";
import { Link } from "react-router";
import { useI18n } from "../../app/i18n";
import { ClassCoverArt } from "../../components/ClassCoverArt";
import { ClassroomIcon } from "../../components/SidebarNavIcons";
import { homeDay, nearDayKey, type HomeFormatters } from "./homeFormat";
import { HomeSection, LoadingLabel, PanelEmpty, PanelError } from "./HomeParts";
import type { CoverFor } from "./HomeSchedule";

/** Two rows of four; the Classrooms page has the rest. */
const CLASS_LIMIT = 8;
/** Up to this many classes, a tile for adding one fills the row. */
const ADD_TILE_LIMIT = 2;

export function HomeClasses({
  canCreate,
  classes,
  coverFor,
  error,
  formatters,
  loading,
  now,
  onRetry,
  sessions,
  sessionsComplete,
}: {
  canCreate: boolean;
  /** Not archived, pinned ones first. */
  classes: readonly ClassroomClass[];
  coverFor: CoverFor;
  error: boolean;
  formatters: HomeFormatters;
  loading: boolean;
  now: number;
  onRetry: () => void;
  sessions: readonly CalendarItem[];
  /** `sessions` is everything ahead, so a class without one has none. */
  sessionsComplete: boolean;
}) {
  const { t } = useI18n();
  const title = t("home.classes.title");
  const addLabel = t(
    canCreate ? "home.classes.addOrJoin" : "home.classes.join",
  );

  let body;
  if (loading) {
    body = (
      <>
        <LoadingLabel />
        <div aria-hidden="true" className="home-classes">
          {[0, 1, 2, 3].map((item) => (
            <div className="home-class" key={item}>
              <span className="home-bone home-class__cover" />
              <span className="home-bone home-class__bone" />
            </div>
          ))}
        </div>
      </>
    );
  } else if (error) {
    body = <PanelError label={title} onRetry={onRetry} />;
  } else if (classes.length === 0) {
    body = (
      <PanelEmpty
        action={
          <Link className="home-pill home-pill--strong" to="/app/classrooms">
            {addLabel}
          </Link>
        }
        description={t(
          canCreate ? "home.classes.emptyCreate" : "home.classes.emptyJoin",
        )}
        icon={<ClassroomIcon />}
        title={t("home.classes.emptyTitle")}
      />
    );
  } else {
    body = (
      <ul className="home-classes">
        {classes.slice(0, CLASS_LIMIT).map((classroom) => {
          const session = sessions.find(
            (item) => item.class_id === classroom.id,
          );
          return (
            <li className="home-row home-class" key={classroom.id}>
              <div className="home-class__cover">
                <ClassCoverArt theme={coverFor(classroom.id)} />
                {classroom.status === "draft" && (
                  <span className="home-class__flag">
                    {t("classroom.statusDraft")}
                  </span>
                )}
              </div>
              <h3>
                <Link
                  title={classroom.title}
                  to={`/app/classrooms/${classroom.id}`}
                >
                  {classroom.title}
                </Link>
              </h3>
              <p className="home-class__meta">
                {session ? (
                  <ClassSessionTime
                    formatters={formatters}
                    now={now}
                    session={session}
                  />
                ) : sessionsComplete && classroom.status === "active" ? (
                  t("home.classes.noSession")
                ) : (
                  classroom.code
                )}
              </p>
            </li>
          );
        })}
        {classes.length <= ADD_TILE_LIMIT && (
          <li className="home-class-add">
            <Link to="/app/classrooms">
              <Plus aria-hidden="true" />
              {addLabel}
            </Link>
          </li>
        )}
      </ul>
    );
  }

  return (
    <HomeSection
      link={
        !loading && !error && classes.length === 0 ? undefined : (
          <Link
            aria-label={t("home.classes.viewAllLabel")}
            className="home-section__link"
            to="/app/classrooms"
          >
            {t("home.viewAll")}
          </Link>
        )
      }
      title={title}
    >
      {body}
    </HomeSection>
  );
}

/** When the class meets next: "Hôm nay, 19:00". */
function ClassSessionTime({
  formatters,
  now,
  session,
}: {
  formatters: HomeFormatters;
  now: number;
  session: CalendarItem;
}) {
  const { t } = useI18n();
  if (session.status === "live") {
    return <span className="home-live">{t("classSession.live")}</span>;
  }
  const startsAt = Date.parse(session.starts_at);
  const nearDay = nearDayKey(
    homeDay(startsAt, formatters),
    homeDay(now, formatters),
  );
  return (
    <>
      <CalendarDays aria-hidden="true" />
      <span className="sr-only">{t("home.classes.nextSession")} </span>
      <time dateTime={session.starts_at}>
        {nearDay ? t(nearDay) : formatters.monthDay.format(startsAt)},{" "}
        {formatters.agenda.time.format(startsAt)}
      </time>
    </>
  );
}
