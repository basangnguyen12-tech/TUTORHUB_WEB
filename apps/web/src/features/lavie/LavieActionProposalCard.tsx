import { useQueryClient } from "@tanstack/react-query";
import {
  confirmLavieAction,
  dismissLavieAction,
  type LavieActionConfirm,
  type LavieActionProposal,
  type LavieThreadDetail,
} from "@tutorhub/api-client";
import {
  CalendarPlus,
  Check,
  Megaphone,
  Pencil,
  Pin,
  Plus,
  School,
  Trash2,
  Vote,
  X,
  type LucideIcon,
} from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import { Link } from "react-router";
import { useI18n, type TranslationKey } from "../../app/i18n";
import { useLavieClasses } from "./lavieClassQueries";
import { useLavieLearning } from "./lavieLearningContext";
import {
  actionDraftOf,
  actionDraftProblems,
  actionErrorKind,
  actionPayloadOf,
  charCount,
  LAVIE_ANNOUNCEMENT_LIMIT,
  LAVIE_ANNOUNCEMENT_TITLE_LIMIT,
  LAVIE_POLL_MAX_OPTIONS,
  LAVIE_POLL_MIN_OPTIONS,
  LAVIE_POLL_OPTION_LIMIT,
  LAVIE_POLL_QUESTION_LIMIT,
  LAVIE_SESSION_TITLE_LIMIT,
  withDecidedAction,
  type LavieActionDraft,
  type LavieActionErrorKind,
  type LavieActionProblem,
} from "./lavieLearningModel";
import { useLavieTenant } from "./laviePreviewCache";
import { lavieBaseUrl, lavieQueryKeys, withLavieWrite } from "./lavieQueries";

/**
 * LAVIE-07B (FR-LAVIE-10 #2, ADR-0049 §7): a class action Lavie proposed —
 * an announcement, a poll or a class session — shown where the server put
 * its `[[action:<id>]]` line. Nothing is written until the user presses
 * "Xác nhận"; the server checks the class role, the exam lock and every
 * limit again. Edits are sent whole (`{ payload }`, never with `null`).
 */

const kindLabels: Record<LavieActionProposal["kind"], TranslationKey> = {
  class_announcement: "lavie.actionKindAnnouncement",
  class_poll: "lavie.actionKindPoll",
  class_session: "lavie.actionKindSession",
};

// LAVIE-UI-REDESIGN-01: monochrome icons instead of 📣 / 🗳️ / 📅.
const kindIcons: Record<LavieActionProposal["kind"], LucideIcon> = {
  class_announcement: Megaphone,
  class_poll: Vote,
  class_session: CalendarPlus,
};

function PinnedNote() {
  const { t } = useI18n();
  return (
    <p className="lavie-action-card__meta lavie-action-card__pinned">
      <Pin aria-hidden="true" />
      {t("lavie.actionPinned")}
    </p>
  );
}

const statusLabels: Record<LavieActionProposal["status"], TranslationKey> = {
  pending: "lavie.actionPending",
  confirmed: "lavie.actionConfirmed",
  dismissed: "lavie.actionDismissed",
};

const errorLabels: Record<LavieActionErrorKind, TranslationKey> = {
  forbidden: "lavie.actionErrorForbidden",
  exam: "lavie.actionErrorExam",
  decided: "lavie.actionErrorDecided",
  conflict: "lavie.actionErrorConflict",
  blocked: "lavie.actionErrorBlocked",
  invalid: "lavie.actionErrorInvalid",
  missing: "lavie.actionErrorMissing",
  unavailable: "lavie.actionErrorUnavailable",
  network: "lavie.actionErrorNetwork",
};

const problemLabels: Record<LavieActionProblem, TranslationKey> = {
  title: "lavie.actionProblemTitle",
  content: "lavie.actionProblemContent",
  question: "lavie.actionProblemQuestion",
  option: "lavie.actionProblemOption",
  optionCount: "lavie.actionProblemOptionCount",
  optionDuplicate: "lavie.actionProblemOptionDuplicate",
  start: "lavie.actionProblemStart",
  end: "lavie.actionProblemEnd",
  range: "lavie.actionProblemRange",
};

function sameDraft(a: LavieActionDraft, b: LavieActionDraft) {
  return JSON.stringify(a) === JSON.stringify(b);
}

function SessionTime({
  endsAt,
  startsAt,
  timezone,
}: {
  endsAt: string;
  startsAt: string;
  timezone: string;
}) {
  const { language } = useI18n();
  const locale = language === "vi" ? "vi-VN" : "en-US";
  let text: string;
  try {
    const day = new Intl.DateTimeFormat(locale, {
      dateStyle: "full",
      timeZone: timezone,
    });
    const time = new Intl.DateTimeFormat(locale, {
      timeStyle: "short",
      timeZone: timezone,
    });
    const start = Date.parse(startsAt);
    const end = Date.parse(endsAt);
    const sameDay = day.format(start) === day.format(end);
    text = `${day.format(start)} · ${time.format(start)}–${
      sameDay ? time.format(end) : `${day.format(end)} ${time.format(end)}`
    }`;
  } catch {
    return (
      <>
        {startsAt} – {endsAt}
      </>
    );
  }
  return (
    <>
      {text} <span className="lavie-action-card__zone">({timezone})</span>
    </>
  );
}

function ProposalView({ proposal }: { proposal: LavieActionProposal }) {
  const { t } = useI18n();
  switch (proposal.kind) {
    case "class_announcement":
      return (
        <div className="lavie-action-card__body">
          {proposal.payload.title && (
            <p className="lavie-action-card__headline">
              {proposal.payload.title}
            </p>
          )}
          <p className="lavie-action-card__text">{proposal.payload.content}</p>
          {proposal.payload.pin_on_create && <PinnedNote />}
        </div>
      );
    case "class_poll":
      return (
        <div className="lavie-action-card__body">
          <p className="lavie-action-card__headline">
            {proposal.payload.question}
          </p>
          <ul className="lavie-action-card__options">
            {proposal.payload.options.map((option, index) => (
              <li key={`${index}-${option}`}>{option}</li>
            ))}
          </ul>
          <p className="lavie-action-card__meta">{t("lavie.actionPollNote")}</p>
          {proposal.payload.pin_on_create && <PinnedNote />}
        </div>
      );
    case "class_session":
      return (
        <div className="lavie-action-card__body">
          <p className="lavie-action-card__headline">
            {proposal.payload.title}
          </p>
          <p className="lavie-action-card__text">
            <SessionTime
              endsAt={proposal.payload.ends_at}
              startsAt={proposal.payload.starts_at}
              timezone={proposal.payload.timezone}
            />
          </p>
        </div>
      );
  }
}

function Field({
  children,
  count,
  id,
  label,
  limit,
  problem,
}: {
  children: ReactNode;
  count?: number;
  id: string;
  label: string;
  limit?: number;
  problem?: string | null;
}) {
  return (
    <div className="lavie-action-card__field">
      <label className="lavie-action-card__label" htmlFor={id}>
        {label}
      </label>
      {children}
      {(limit !== undefined || problem) && (
        <p className="lavie-action-card__hint" id={`${id}-hint`}>
          {problem && (
            <span className="lavie-action-card__problem">{problem} </span>
          )}
          {limit !== undefined && (
            <span data-over={count !== undefined && count > limit}>
              {count}/{limit}
            </span>
          )}
        </p>
      )}
    </div>
  );
}

function DraftEditor({
  draft,
  onChange,
  problems,
}: {
  draft: LavieActionDraft;
  onChange: (draft: LavieActionDraft) => void;
  problems: readonly LavieActionProblem[];
}) {
  const { t } = useI18n();
  const base = useId();
  const problemOf = (key: LavieActionProblem) =>
    problems.includes(key) ? t(problemLabels[key]) : null;
  const inputProps = (id: string, key: LavieActionProblem | null) => ({
    "aria-describedby": `${id}-hint`,
    "aria-invalid": key && problems.includes(key) ? true : undefined,
    className: "lavie-action-card__input",
    id,
  });

  if (draft.kind === "class_announcement") {
    return (
      <div className="lavie-action-card__form">
        <Field
          count={charCount(draft.title.trim())}
          id={`${base}-title`}
          label={t("lavie.actionFieldTitleOptional")}
          limit={LAVIE_ANNOUNCEMENT_TITLE_LIMIT}
          problem={problemOf("title")}
        >
          <input
            {...inputProps(`${base}-title`, "title")}
            onChange={(event) =>
              onChange({ ...draft, title: event.target.value })
            }
            type="text"
            value={draft.title}
          />
        </Field>
        <Field
          count={charCount(draft.content.trim())}
          id={`${base}-content`}
          label={t("lavie.actionFieldContent")}
          limit={LAVIE_ANNOUNCEMENT_LIMIT}
          problem={problemOf("content")}
        >
          <textarea
            {...inputProps(`${base}-content`, "content")}
            onChange={(event) =>
              onChange({ ...draft, content: event.target.value })
            }
            rows={4}
            value={draft.content}
          />
        </Field>
        <label className="lavie-action-card__check">
          <input
            checked={draft.pin}
            onChange={(event) =>
              onChange({ ...draft, pin: event.target.checked })
            }
            type="checkbox"
          />
          <span>{t("lavie.actionFieldPin")}</span>
        </label>
      </div>
    );
  }

  if (draft.kind === "class_poll") {
    const optionProblem =
      problemOf("optionCount") ??
      problemOf("optionDuplicate") ??
      problemOf("option");
    return (
      <div className="lavie-action-card__form">
        <Field
          count={charCount(draft.question.trim())}
          id={`${base}-question`}
          label={t("lavie.actionFieldQuestion")}
          limit={LAVIE_POLL_QUESTION_LIMIT}
          problem={problemOf("question")}
        >
          <input
            {...inputProps(`${base}-question`, "question")}
            onChange={(event) =>
              onChange({ ...draft, question: event.target.value })
            }
            type="text"
            value={draft.question}
          />
        </Field>
        <fieldset
          aria-describedby={`${base}-options-hint`}
          className="lavie-action-card__fieldset"
        >
          <legend className="lavie-action-card__label">
            {t("lavie.actionFieldOptions", {
              max: LAVIE_POLL_MAX_OPTIONS,
              min: LAVIE_POLL_MIN_OPTIONS,
            })}
          </legend>
          <ol className="lavie-action-card__option-list">
            {draft.options.map((option, index) => (
              <li className="lavie-action-card__option" key={index}>
                <input
                  aria-invalid={
                    charCount(option.trim()) === 0 ||
                    charCount(option.trim()) > LAVIE_POLL_OPTION_LIMIT
                      ? true
                      : undefined
                  }
                  aria-label={t("lavie.actionFieldOption", {
                    index: index + 1,
                  })}
                  className="lavie-action-card__input"
                  onChange={(event) =>
                    onChange({
                      ...draft,
                      options: draft.options.map((item, at) =>
                        at === index ? event.target.value : item,
                      ),
                    })
                  }
                  type="text"
                  value={option}
                />
                <button
                  aria-label={t("lavie.actionOptionRemove", {
                    index: index + 1,
                  })}
                  className="lavie-action"
                  disabled={draft.options.length <= LAVIE_POLL_MIN_OPTIONS}
                  onClick={() =>
                    onChange({
                      ...draft,
                      options: draft.options.filter((_, at) => at !== index),
                    })
                  }
                  type="button"
                >
                  <Trash2 aria-hidden="true" />
                </button>
              </li>
            ))}
          </ol>
          <button
            className="lavie-pill"
            disabled={draft.options.length >= LAVIE_POLL_MAX_OPTIONS}
            onClick={() =>
              onChange({ ...draft, options: [...draft.options, ""] })
            }
            type="button"
          >
            <Plus aria-hidden="true" />
            {t("lavie.actionOptionAdd")}
          </button>
          <p className="lavie-action-card__hint" id={`${base}-options-hint`}>
            {optionProblem && (
              <span className="lavie-action-card__problem">
                {optionProblem}{" "}
              </span>
            )}
            {t("lavie.actionPollNote")}
          </p>
        </fieldset>
        <label className="lavie-action-card__check">
          <input
            checked={draft.pin}
            onChange={(event) =>
              onChange({ ...draft, pin: event.target.checked })
            }
            type="checkbox"
          />
          <span>{t("lavie.actionFieldPin")}</span>
        </label>
      </div>
    );
  }

  return (
    <div className="lavie-action-card__form">
      <Field
        count={charCount(draft.title.trim())}
        id={`${base}-title`}
        label={t("lavie.actionFieldSessionTitle")}
        limit={LAVIE_SESSION_TITLE_LIMIT}
        problem={problemOf("title")}
      >
        <input
          {...inputProps(`${base}-title`, "title")}
          onChange={(event) =>
            onChange({ ...draft, title: event.target.value })
          }
          type="text"
          value={draft.title}
        />
      </Field>
      <div className="lavie-action-card__times">
        <Field
          id={`${base}-start`}
          label={t("lavie.actionFieldStart")}
          problem={problemOf("start") ?? problemOf("range")}
        >
          <input
            {...inputProps(`${base}-start`, "start")}
            onChange={(event) =>
              onChange({ ...draft, start: event.target.value })
            }
            type="datetime-local"
            value={draft.start}
          />
        </Field>
        <Field
          id={`${base}-end`}
          label={t("lavie.actionFieldEnd")}
          problem={problemOf("end")}
        >
          <input
            {...inputProps(`${base}-end`, "end")}
            onChange={(event) =>
              onChange({ ...draft, end: event.target.value })
            }
            type="datetime-local"
            value={draft.end}
          />
        </Field>
      </div>
      <p className="lavie-action-card__meta">
        {t("lavie.actionTimezone", { zone: draft.timezone })}
      </p>
    </div>
  );
}

export function LavieActionProposalCard({
  messageID,
  proposal,
}: {
  messageID: string | null;
  proposal: LavieActionProposal;
}) {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const tenantID = useLavieTenant();
  const control = useLavieLearning();
  const classes = useLavieClasses(tenantID, Boolean(tenantID));
  const headingID = useId();
  const lockedID = useId();
  const [decided, setDecided] = useState<LavieActionProposal | null>(null);
  const [draft, setDraft] = useState<LavieActionDraft | null>(null);
  const [busy, setBusy] = useState<"confirm" | "dismiss" | null>(null);
  const [error, setError] = useState<LavieActionErrorKind | null>(null);

  const shown =
    proposal.status !== "pending" ? proposal : (decided ?? proposal);
  const pending = shown.status === "pending";
  const KindIcon = kindIcons[shown.kind];
  const original = actionDraftOf(proposal);
  const edited = draft !== null && !sameDraft(draft, original);
  const problems = draft ? actionDraftProblems(draft) : [];
  const locked = control?.lockedReason ?? null;
  const classTitle =
    classes.data?.items.find((item) => item.class_id === shown.target_class_id)
      ?.class_title ?? null;

  const settle = (next: LavieActionProposal) => {
    setDecided(next);
    setDraft(null);
    if (!messageID) return;
    queryClient.setQueriesData<LavieThreadDetail>(
      { queryKey: [...lavieQueryKeys.all(tenantID), "thread"] },
      (detail) => detail && withDecidedAction(detail, messageID, next),
    );
  };

  const fail = (reason: unknown) => {
    const kind = actionErrorKind(reason);
    setError(kind);
    if (kind === "decided" || kind === "missing") {
      // Decided elsewhere (another tab): show what the server holds now.
      void queryClient.invalidateQueries({
        queryKey: [...lavieQueryKeys.all(tenantID), "thread"],
      });
    }
  };

  const confirm = async () => {
    if (busy || locked || !tenantID) return;
    let body: LavieActionConfirm = {};
    if (draft && edited) {
      const payload = actionPayloadOf(draft);
      if (!payload) return;
      body = { payload };
    }
    setBusy("confirm");
    setError(null);
    try {
      const result = await withLavieWrite((csrf) =>
        confirmLavieAction(tenantID, proposal.id, body, csrf, {
          baseUrl: lavieBaseUrl(),
        }),
      );
      settle(result);
      control?.announce(t("lavie.actionConfirmedAnnounce"));
    } catch (reason) {
      fail(reason);
    } finally {
      setBusy(null);
    }
  };

  const dismiss = async () => {
    if (busy || locked || !tenantID) return;
    setBusy("dismiss");
    setError(null);
    try {
      const result = await withLavieWrite((csrf) =>
        dismissLavieAction(tenantID, proposal.id, csrf, {
          baseUrl: lavieBaseUrl(),
        }),
      );
      settle(result);
      control?.announce(t("lavie.actionDismissedAnnounce"));
    } catch (reason) {
      fail(reason);
    } finally {
      setBusy(null);
    }
  };

  const confirmBlocked =
    busy !== null || locked !== null || (draft !== null && problems.length > 0);

  return (
    <div
      aria-labelledby={headingID}
      className="lavie-action-card"
      data-kind={shown.kind}
      data-proposal-id={shown.id}
      data-status={shown.status}
      role="group"
    >
      <div className="lavie-action-card__top">
        <p className="lavie-action-card__kind" id={headingID}>
          <KindIcon aria-hidden="true" className="lavie-action-card__icon" />
          {t(kindLabels[shown.kind])}
        </p>
        <p className="lavie-action-card__status" role="status">
          {t(statusLabels[shown.status])}
        </p>
      </div>
      <p className="lavie-action-card__target">
        <School aria-hidden="true" />
        {classTitle
          ? t("lavie.actionTarget", { class: classTitle })
          : t("lavie.actionTargetUnknown")}
      </p>
      {pending && draft ? (
        <DraftEditor draft={draft} onChange={setDraft} problems={problems} />
      ) : (
        <ProposalView proposal={shown} />
      )}
      {error && (
        <p className="lavie-action-card__error" role="alert">
          {t(errorLabels[error])}
        </p>
      )}
      {pending && locked && (
        <p className="lavie-action-card__locked" id={lockedID}>
          {locked}
        </p>
      )}
      {pending ? (
        <div className="lavie-action-card__actions">
          {draft ? (
            <button
              className="lavie-pill"
              disabled={busy !== null}
              onClick={() => {
                setDraft(null);
                setError(null);
              }}
              type="button"
            >
              <X aria-hidden="true" />
              {t("lavie.actionEditCancel")}
            </button>
          ) : (
            <button
              className="lavie-pill"
              disabled={busy !== null}
              onClick={() => {
                setDraft(original);
                setError(null);
              }}
              type="button"
            >
              <Pencil aria-hidden="true" />
              {t("lavie.actionEdit")}
            </button>
          )}
          <button
            aria-describedby={locked ? lockedID : undefined}
            className="lavie-pill"
            disabled={busy !== null || locked !== null}
            onClick={() => void dismiss()}
            type="button"
          >
            {busy === "dismiss"
              ? t("lavie.actionDismissing")
              : t("lavie.actionDismiss")}
          </button>
          <button
            aria-describedby={locked ? lockedID : undefined}
            className="lavie-pill lavie-pill--primary"
            disabled={confirmBlocked}
            onClick={() => void confirm()}
            type="button"
          >
            <Check aria-hidden="true" />
            {busy === "confirm"
              ? t("lavie.actionConfirming")
              : t("lavie.actionConfirm")}
          </button>
        </div>
      ) : shown.status === "confirmed" ? (
        <p className="lavie-action-card__done">
          <Link
            className="lavie-action-card__link"
            to={
              shown.kind === "class_session"
                ? "/app/calendar"
                : `/app/classrooms/${shown.target_class_id}`
            }
          >
            {shown.kind === "class_session"
              ? t("lavie.actionOpenCalendar")
              : t("lavie.actionOpenClass")}
          </Link>
        </p>
      ) : null}
    </div>
  );
}
