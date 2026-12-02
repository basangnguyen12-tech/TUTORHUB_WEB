import type { LavieMessage, LavieMode } from "@tutorhub/api-client";
import {
  Check,
  ChevronLeft,
  CircleStop,
  ChevronRight,
  Copy,
  Pencil,
  RotateCcw,
  ShieldAlert,
  ThumbsDown,
  ThumbsUp,
  TriangleAlert,
} from "lucide-react";
import {
  memo,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { useI18n, type TranslationKey } from "../../app/i18n";
import { useLavieRunSnapshot } from "./lavieHooks";
import { LavieMarkdown } from "./LavieMarkdown";
import { branchPosition, isComposingKey, LAVIE_TEXT_LIMIT } from "./lavieModel";
import { isLavieRunActive, type LavieRunError } from "./lavieRunStore";

const COPIED_MS = 2_000;

export type LavieAnnounce = (text: string) => void;

function useCopy(announce: LavieAnnounce) {
  const { t } = useI18n();
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const timer = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    },
    [],
  );
  const copy = async (text: string) => {
    let next: "copied" | "failed" = "copied";
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      next = "failed";
    }
    setState(next);
    announce(t(next === "copied" ? "lavie.copied" : "lavie.copyFailed"));
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      timer.current = null;
      setState("idle");
    }, COPIED_MS);
  };
  return { copy, state };
}

function CopyButton({
  announce,
  text,
}: {
  announce: LavieAnnounce;
  text: string;
}) {
  const { t } = useI18n();
  const { copy, state } = useCopy(announce);
  const label =
    state === "copied"
      ? t("lavie.copied")
      : state === "failed"
        ? t("lavie.copyFailed")
        : t("lavie.copy");
  return (
    <button
      aria-label={label}
      className="lavie-action"
      data-state={state === "idle" ? undefined : state}
      data-tooltip={label}
      onClick={() => void copy(text)}
      type="button"
    >
      {state === "copied" ? (
        <Check aria-hidden="true" />
      ) : (
        <Copy aria-hidden="true" />
      )}
    </button>
  );
}

export function LavieBranchSwitcher({
  disabled,
  message,
  onSelect,
}: {
  disabled: boolean;
  message: LavieMessage;
  onSelect: (siblingID: string) => void;
}) {
  const { t } = useI18n();
  const { index, total } = branchPosition(message);
  if (total < 2) return null;
  const previous = message.sibling_ids[index - 2];
  const next = message.sibling_ids[index];
  return (
    <div
      aria-label={t("lavie.branchLabel", { index, total })}
      className="lavie-branch"
      role="group"
    >
      <button
        aria-label={t("lavie.branchPrevious")}
        className="lavie-action"
        disabled={disabled || !previous}
        onClick={() => previous && onSelect(previous)}
        type="button"
      >
        <ChevronLeft aria-hidden="true" />
      </button>
      <span aria-hidden="true" className="lavie-branch__position">
        {index}/{total}
      </span>
      <button
        aria-label={t("lavie.branchNext")}
        className="lavie-action"
        disabled={disabled || !next}
        onClick={() => next && onSelect(next)}
        type="button"
      >
        <ChevronRight aria-hidden="true" />
      </button>
    </div>
  );
}

function LavieReasoning({
  elapsedMs,
  summary,
  thinking,
}: {
  elapsedMs: number | null;
  summary: string;
  thinking: boolean;
}) {
  const { t } = useI18n();
  const seconds =
    elapsedMs === null ? null : Math.max(1, Math.round(elapsedMs / 1000));
  const label = thinking
    ? seconds === null
      ? t("lavie.thinking")
      : t("lavie.thinkingFor", { seconds })
    : seconds === null
      ? t("lavie.thought")
      : t("lavie.thoughtFor", { seconds });
  if (!summary.trim()) {
    return (
      <p
        className="lavie-reasoning"
        data-thinking={thinking ? "true" : undefined}
      >
        <span className="lavie-reasoning__label">{label}</span>
      </p>
    );
  }
  return (
    <details
      className="lavie-reasoning"
      data-thinking={thinking ? "true" : undefined}
    >
      <summary className="lavie-reasoning__label">{label}</summary>
      <p className="lavie-reasoning__summary">{summary}</p>
    </details>
  );
}

export interface LavieUserMessageProps {
  announce: LavieAnnounce;
  busy: boolean;
  message: LavieMessage;
  onEdit: (message: LavieMessage, text: string) => void;
  onSelectBranch: (siblingID: string) => void;
}

export const LavieUserMessage = memo(function LavieUserMessage({
  announce,
  busy,
  message,
  onEdit,
  onSelectBranch,
}: LavieUserMessageProps) {
  const { t } = useI18n();
  const editID = useId();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const editor = useRef<HTMLTextAreaElement>(null);
  const editButton = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef(false);

  useLayoutEffect(() => {
    if (editing) {
      const element = editor.current;
      element?.focus();
      element?.setSelectionRange(element.value.length, element.value.length);
    } else if (restoreFocus.current) {
      restoreFocus.current = false;
      editButton.current?.focus();
    }
  }, [editing]);

  const cancel = () => {
    restoreFocus.current = true;
    setEditing(false);
  };
  const submit = () => {
    const text = draft.trim();
    if (!text || text.length > LAVIE_TEXT_LIMIT || busy) return;
    setEditing(false);
    onEdit(message, text);
  };
  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      cancel();
    } else if (
      event.key === "Enter" &&
      !event.shiftKey &&
      !isComposingKey(event)
    ) {
      event.preventDefault();
      submit();
    }
  };

  return (
    <article
      aria-label={t("lavie.you")}
      className="lavie-turn lavie-turn--user"
      data-message-id={message.id}
    >
      {editing ? (
        <form
          className="lavie-edit"
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
        >
          <label className="visually-hidden" htmlFor={editID}>
            {t("lavie.editLabel")}
          </label>
          <textarea
            className="lavie-edit__input"
            id={editID}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={handleKeyDown}
            ref={editor}
            rows={3}
            value={draft}
          />
          <div className="lavie-edit__actions">
            <button className="lavie-pill" onClick={cancel} type="button">
              {t("lavie.cancel")}
            </button>
            <button
              className="lavie-pill lavie-pill--primary"
              disabled={
                busy || !draft.trim() || draft.length > LAVIE_TEXT_LIMIT
              }
              type="submit"
            >
              {t("lavie.editSend")}
            </button>
          </div>
        </form>
      ) : (
        <div className="lavie-bubble">{message.content}</div>
      )}
      {!editing && (
        <div className="lavie-turn__actions">
          <CopyButton announce={announce} text={message.content} />
          <button
            aria-label={t("lavie.edit")}
            className="lavie-action"
            data-tooltip={t("lavie.edit")}
            disabled={busy}
            onClick={() => {
              setDraft(message.content);
              setEditing(true);
            }}
            ref={editButton}
            type="button"
          >
            <Pencil aria-hidden="true" />
          </button>
          <LavieBranchSwitcher
            disabled={busy}
            message={message}
            onSelect={onSelectBranch}
          />
        </div>
      )}
    </article>
  );
});

/** Optimistic question shown until `run.started` returns the saved one. */
export function LaviePendingUserMessage({ text }: { text: string }) {
  const { t } = useI18n();
  return (
    <article
      aria-label={t("lavie.you")}
      className="lavie-turn lavie-turn--user"
    >
      <div className="lavie-bubble">{text}</div>
    </article>
  );
}

const feedbackReasons: readonly { key: TranslationKey; value: string }[] = [
  { key: "lavie.feedbackInaccurate", value: "inaccurate" },
  { key: "lavie.feedbackTooShort", value: "too_short" },
  { key: "lavie.feedbackOffTarget", value: "off_target" },
  { key: "lavie.feedbackOther", value: "other" },
];

export interface LavieAnswerProps {
  announce: LavieAnnounce;
  busy: boolean;
  message: LavieMessage;
  onFeedback: (
    message: LavieMessage,
    rating: -1 | 1 | null,
    reason?: string,
  ) => void;
  onRegenerate: (assistantID: string, mode: LavieMode) => void;
  onSelectBranch: (siblingID: string) => void;
  runError?: LavieRunError | null;
}

function AnswerStatus({
  busy,
  error,
  onRetry,
  status,
}: {
  busy: boolean;
  error?: LavieRunError | null;
  onRetry?: () => void;
  status: LavieMessage["status"] | "connecting";
}) {
  const { t } = useI18n();
  if (status === "interrupted") {
    return (
      <div className="lavie-status lavie-status--stopped">
        <CircleStop aria-hidden="true" />
        <span>{t("lavie.interrupted")}</span>
        {onRetry && (
          <button
            className="lavie-pill"
            disabled={busy}
            onClick={onRetry}
            type="button"
          >
            <RotateCcw aria-hidden="true" />
            {t("lavie.retry")}
          </button>
        )}
      </div>
    );
  }
  if (status === "failed") {
    const retryable = error?.retryable !== false;
    return (
      <div className="lavie-status lavie-status--error">
        <TriangleAlert aria-hidden="true" />
        <span>
          {t("lavie.runErrorTitle")}{" "}
          {retryable ? t("lavie.runErrorRetryable") : ""}
        </span>
        {retryable && onRetry && (
          <button
            className="lavie-pill"
            disabled={busy}
            onClick={onRetry}
            type="button"
          >
            <RotateCcw aria-hidden="true" />
            {t("lavie.retry")}
          </button>
        )}
      </div>
    );
  }
  if (status === "blocked") {
    return (
      <div className="lavie-status lavie-status--safety">
        <ShieldAlert aria-hidden="true" />
        <span>{t("lavie.blocked")}</span>
      </div>
    );
  }
  return null;
}

export const LavieAnswer = memo(function LavieAnswer({
  announce,
  busy,
  message,
  onFeedback,
  onRegenerate,
  onSelectBranch,
  runError,
}: LavieAnswerProps) {
  const { t } = useI18n();
  const [reasonsOpen, setReasonsOpen] = useState(false);
  const rating = message.feedback_rating ?? null;
  const settled = message.status === "complete";
  const regenerate = () => onRegenerate(message.id, message.mode);

  const rate = (next: -1 | 1) => {
    if (rating === next) {
      setReasonsOpen(false);
      onFeedback(message, null);
      return;
    }
    setReasonsOpen(next === -1);
    onFeedback(message, next);
  };

  return (
    <article
      aria-label={t("lavie.assistantName")}
      className="lavie-turn lavie-turn--assistant"
      data-message-id={message.id}
      data-status={message.status}
    >
      {message.reasoning_summary && (
        <LavieReasoning
          elapsedMs={null}
          summary={message.reasoning_summary}
          thinking={false}
        />
      )}
      {message.status === "blocked" && (
        <AnswerStatus busy={busy} status="blocked" />
      )}
      {message.content && <LavieMarkdown text={message.content} />}
      {(message.status === "interrupted" || message.status === "failed") && (
        <AnswerStatus
          busy={busy}
          error={runError}
          onRetry={regenerate}
          status={message.status}
        />
      )}
      <div className="lavie-turn__actions">
        <CopyButton announce={announce} text={message.content} />
        <button
          aria-label={t("lavie.regenerate")}
          className="lavie-action"
          data-tooltip={t("lavie.regenerate")}
          disabled={busy}
          onClick={regenerate}
          type="button"
        >
          <RotateCcw aria-hidden="true" />
        </button>
        {settled && (
          <>
            <button
              aria-label={t("lavie.feedbackGood")}
              aria-pressed={rating === 1}
              className="lavie-action"
              data-tooltip={t("lavie.feedbackGood")}
              onClick={() => rate(1)}
              type="button"
            >
              <ThumbsUp aria-hidden="true" />
            </button>
            <button
              aria-label={t("lavie.feedbackBad")}
              aria-pressed={rating === -1}
              className="lavie-action"
              data-tooltip={t("lavie.feedbackBad")}
              onClick={() => rate(-1)}
              type="button"
            >
              <ThumbsDown aria-hidden="true" />
            </button>
          </>
        )}
        <LavieBranchSwitcher
          disabled={busy}
          message={message}
          onSelect={onSelectBranch}
        />
      </div>
      {settled && reasonsOpen && (
        <div
          aria-label={t("lavie.feedbackReasonsLabel")}
          className="lavie-reasons"
          role="group"
        >
          <span className="lavie-reasons__label" aria-hidden="true">
            {t("lavie.feedbackReasonsLabel")}
          </span>
          {feedbackReasons.map((reason) => (
            <button
              aria-pressed={message.feedback_reason === reason.value}
              className="lavie-pill"
              key={reason.value}
              onClick={() => {
                onFeedback(message, -1, reason.value);
                setReasonsOpen(false);
              }}
              type="button"
            >
              {t(reason.key)}
            </button>
          ))}
        </div>
      )}
    </article>
  );
});

/** The answer being written, re-rendered at most once per frame. */
export function LavieRunAnswer({
  busy,
  onRegenerate,
}: {
  busy: boolean;
  onRegenerate: (assistantID: string, mode: LavieMode) => void;
}) {
  const { t } = useI18n();
  const run = useLavieRunSnapshot();
  if (!run) return null;
  const streaming = isLavieRunActive(run);
  const assistantID = run.assistantMessageID;
  return (
    <article
      aria-busy={streaming}
      aria-label={t("lavie.assistantName")}
      className="lavie-turn lavie-turn--assistant"
      data-status={streaming ? "streaming" : run.phase}
    >
      {run.reasoning && (
        <LavieReasoning
          elapsedMs={run.reasoning.elapsedMs}
          summary={run.reasoning.summary}
          thinking={streaming && run.reasoning.state === "thinking"}
        />
      )}
      {run.text ? (
        <LavieMarkdown streaming={streaming} text={run.text} />
      ) : null}
      {streaming && <span aria-hidden="true" className="lavie-caret" />}
      {!streaming &&
        (run.phase === "interrupted" || run.phase === "failed") && (
          <AnswerStatus
            busy={busy}
            error={run.error}
            onRetry={
              assistantID
                ? () => onRegenerate(assistantID, run.mode)
                : undefined
            }
            status={run.phase}
          />
        )}
    </article>
  );
}
