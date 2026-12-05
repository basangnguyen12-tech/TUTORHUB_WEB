import type {
  LavieAttachment,
  LavieImageAspectRatio,
  LavieMessage,
  LavieMessageQuote,
  LavieMode,
} from "@tutorhub/api-client";
import {
  Check,
  ChevronLeft,
  CircleStop,
  ChevronRight,
  Copy,
  createLucideIcon,
  HeartMinus,
  Palette,
  RotateCcw,
  Send,
  ShieldAlert,
  TriangleAlert,
} from "lucide-react";
import {
  memo,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent,
  type KeyboardEvent,
} from "react";
import { useI18n, type TranslationKey } from "../../app/i18n";
import {
  LavieAttachButton,
  LavieQuoteChip,
  LavieTrayList,
} from "./LavieAttachmentChips";
import {
  pastedFiles,
  summarizeTray,
  trayRestorePoint,
  useLavieTray,
  useTrayAnnouncements,
  type LavieTrayInitial,
} from "./lavieAttachmentTray";
import { LavieAnswerBody } from "./LavieArtifactCard";
import { LavieImageShimmer } from "./LavieGeneratedImageCard";
import { suggestsLavieImage, useLavieImageActions } from "./lavieImageModel";
import { LavieToolExecutions } from "./LavieToolExecutions";
import { liveToolViews, savedToolViews } from "./lavieToolViews";
import type { LavieStreamingArtifact } from "./lavieArtifactModel";
import { splitSavedAnswer, splitStreamingAnswer } from "./lavieCitationModel";
import { useLavieDocumentOpener, useLavieShare } from "./lavieClassContext";
import { useLavieRunSnapshot } from "./lavieHooks";
import { LavieLearningFooter, LavieSkillBadges } from "./LavieLearningInline";
import { LavieMessageSources } from "./LavieMessageAttachments";
import { LavieSpeakButton } from "./LavieSpeakButton";
import { useLavieTenant } from "./laviePreviewCache";
import { branchPosition, isComposingKey, LAVIE_TEXT_LIMIT } from "./lavieModel";
import {
  isLavieRunActive,
  type LavieRunArtifact,
  type LavieRunError,
} from "./lavieRunStore";

const COPIED_MS = 2_000;

/**
 * LAVIE-EDIT-FEATHER-01: the "edit question" action draws a quill (the
 * product owner's feather.svg, the current lucide "feather" outline) in place
 * of the pencil. Built with createLucideIcon so it takes the same size,
 * stroke and class props as the other turn actions.
 */
const LavieFeatherIcon = createLucideIcon("lavie-feather", [
  [
    "path",
    {
      d: "M14.086 18.412A2 2 0 0 1 12.67 19H5v-7.672a2 2 0 0 1 .586-1.414L11.75 3.75a6 6 0 1 1 8.49 8.49z",
      key: "quill",
    },
  ],
  ["path", { d: "M16 8 2 22", key: "shaft" }],
  ["path", { d: "M17.488 15H9", key: "vane" }],
]);

/**
 * LAVIE-FEEDBACK-HEARTS-03: the answer ratings are a heart pair. "Not good"
 * is the product owner's heart-minus.svg as is (lucide HeartMinus); "good" is
 * built on that same open outline and minus bar, with the vertical bar added
 * to make a plus in the same bottom-right corner, so the two icons differ
 * only by their sign.
 */
const LavieHeartPlusIcon = createLucideIcon("lavie-heart-plus", [
  [
    "path",
    {
      d: "m14.876 18.99-1.368 1.323a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5a5.2 5.2 0 0 1-.244 1.572",
      key: "heart",
    },
  ],
  ["path", { d: "M15 15h6", key: "horizontal" }],
  ["path", { d: "M18 12v6", key: "vertical" }],
]);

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

/** An edit form to reopen after its submission failed. */
export interface LavieEditRestore {
  messageID: string;
  text: string;
  items: readonly LavieTrayInitial[];
  quoteKept: boolean;
}

/** What an edited question is sent with. */
export interface LavieEditSources {
  /** `undefined` ⇒ the field is left out (the question had no files). */
  attachmentIDs: string[] | undefined;
  attachments: LavieAttachment[];
  quote: LavieMessageQuote | null;
  restore: LavieEditRestore;
}

export interface LavieUserMessageProps {
  announce: LavieAnnounce;
  busy: boolean;
  message: LavieMessage;
  onEdit: (
    message: LavieMessage,
    text: string,
    sources: LavieEditSources,
  ) => void;
  /** The edit form was closed without sending. */
  onEditClose?: (messageID: string) => void;
  onSelectBranch: (siblingID: string) => void;
  /** Reopens the edit form with what was being sent. */
  restore?: LavieEditRestore | null;
  /** Files may be added (`lavie_ai` and `file_uploads` both on). */
  uploadsEnabled?: boolean;
}

interface LavieEditFormProps {
  announce: LavieAnnounce;
  busy: boolean;
  initial: LavieEditRestore;
  message: LavieMessage;
  onCancel: () => void;
  onSubmit: (text: string, sources: LavieEditSources) => void;
  uploadsEnabled: boolean;
}

function LavieEditForm({
  announce,
  busy,
  initial,
  message,
  onCancel,
  onSubmit,
  uploadsEnabled,
}: LavieEditFormProps) {
  const { t } = useI18n();
  const editID = useId();
  const tenantID = useLavieTenant();
  const [draft, setDraft] = useState(initial.text);
  const [quoteKept, setQuoteKept] = useState(initial.quoteKept);
  const [explainAttach, setExplainAttach] = useState(false);
  const { items, tray } = useLavieTray(tenantID, initial.items);
  const editor = useRef<HTMLTextAreaElement>(null);
  useTrayAnnouncements(items, announce);

  useLayoutEffect(() => {
    const element = editor.current;
    element?.focus();
    element?.setSelectionRange(element.value.length, element.value.length);
  }, []);

  const summary = summarizeTray(items);
  const hadFiles = (message.attachments ?? []).length > 0;
  const quote = quoteKept ? (message.quote ?? null) : null;
  // An edit with no file IDs keeps every file of the original question, so
  // the last one cannot be taken away here.
  const kept = items.filter((item) => item.status !== "error");
  const [onlyKept] = kept;
  const lockedID =
    hadFiles && kept.length === 1 && onlyKept ? onlyKept.id : null;
  const text = draft.trim();
  const canSend =
    !busy &&
    !summary.busy &&
    (text.length > 0 || summary.attachmentIDs.length > 0 || quote !== null) &&
    draft.length <= LAVIE_TEXT_LIMIT;

  const submit = () => {
    if (!canSend) return;
    onSubmit(text, {
      attachmentIDs:
        hadFiles || summary.attachmentIDs.length > 0
          ? summary.attachmentIDs
          : undefined,
      attachments: summary.attachments,
      quote,
      restore: {
        items: trayRestorePoint(items),
        messageID: message.id,
        quoteKept,
        text: draft,
      },
    });
  };
  const addFiles = (files: File[]) => {
    if (uploadsEnabled) tray.add(files);
    else setExplainAttach(true);
  };
  const handlePaste = (event: ClipboardEvent<HTMLTextAreaElement>) => {
    const files = pastedFiles(event.clipboardData);
    if (files.length === 0) return;
    event.preventDefault();
    addFiles(files);
  };
  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      onCancel();
    } else if (
      event.key === "Enter" &&
      !event.shiftKey &&
      !isComposingKey(event)
    ) {
      event.preventDefault();
      submit();
    }
  };
  const disabledReason = uploadsEnabled ? null : t("lavie.attachDisabled");

  return (
    <form
      className="lavie-edit"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <LavieTrayList
        items={items}
        lockedID={lockedID}
        onRemove={(id) => tray.remove(id)}
        onRetry={(id) => tray.retry(id)}
      >
        {message.quote &&
          (quoteKept ? (
            <LavieQuoteChip
              excerpt={message.quote.excerpt}
              kind={message.quote.kind}
              onRemove={() => setQuoteKept(false)}
            />
          ) : (
            <button
              className="lavie-pill lavie-edit__quote-keep"
              onClick={() => setQuoteKept(true)}
              type="button"
            >
              {t("lavie.quoteKeep")}
            </button>
          ))}
      </LavieTrayList>
      <label className="visually-hidden" htmlFor={editID}>
        {t("lavie.editLabel")}
      </label>
      <textarea
        className="lavie-edit__input"
        id={editID}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={handleKeyDown}
        onPaste={handlePaste}
        ref={editor}
        rows={3}
        value={draft}
      />
      {disabledReason && explainAttach && (
        <p className="lavie-composer__blocked" role="status">
          {disabledReason}
        </p>
      )}
      <div className="lavie-edit__actions">
        <LavieAttachButton
          disabledReason={disabledReason}
          onExplain={() => setExplainAttach(true)}
          onFiles={addFiles}
        />
        <span className="lavie-composer__spacer" />
        <button className="lavie-pill" onClick={onCancel} type="button">
          {t("lavie.cancel")}
        </button>
        <button
          className="lavie-pill lavie-pill--primary"
          disabled={!canSend}
          type="submit"
        >
          {t("lavie.editSend")}
        </button>
      </div>
    </form>
  );
}

function freshEdit(message: LavieMessage): LavieEditRestore {
  return {
    items: (message.attachments ?? [])
      .filter((attachment) => attachment.kind !== "pdf_page_image")
      .map((attachment) => ({ attachment })),
    messageID: message.id,
    quoteKept: message.quote != null,
    text: message.content,
  };
}

export const LavieUserMessage = memo(function LavieUserMessage({
  announce,
  busy,
  message,
  onEdit,
  onEditClose,
  onSelectBranch,
  restore = null,
  uploadsEnabled = false,
}: LavieUserMessageProps) {
  const { t } = useI18n();
  const [editing, setEditing] = useState<LavieEditRestore | null>(null);
  const [seenRestore, setSeenRestore] = useState<LavieEditRestore | null>(null);
  // Each opening starts a fresh form (its own files tray).
  const [round, setRound] = useState(0);
  const editButton = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef(false);

  // A failed edit comes back as it was sent: text, files and quote.
  if (restore && restore !== seenRestore) {
    setSeenRestore(restore);
    setEditing(restore);
    setRound(round + 1);
  }

  useLayoutEffect(() => {
    if (!editing && restoreFocus.current) {
      restoreFocus.current = false;
      editButton.current?.focus();
    }
  }, [editing]);

  const cancel = () => {
    restoreFocus.current = true;
    setEditing(null);
    onEditClose?.(message.id);
  };
  const submit = (text: string, sources: LavieEditSources) => {
    if (busy) return;
    setEditing(null);
    onEdit(message, text, sources);
  };

  return (
    <article
      aria-label={t("lavie.you")}
      className="lavie-turn lavie-turn--user"
      data-message-id={message.id}
    >
      {editing ? (
        <LavieEditForm
          announce={announce}
          busy={busy}
          initial={editing}
          key={round}
          message={message}
          onCancel={cancel}
          onSubmit={submit}
          uploadsEnabled={uploadsEnabled}
        />
      ) : (
        <>
          <LavieMessageSources
            attachments={message.attachments ?? []}
            quote={message.quote ?? null}
          />
          {message.content && (
            <div className="lavie-bubble">{message.content}</div>
          )}
        </>
      )}
      {!editing && (
        <div className="lavie-turn__actions">
          {message.content && (
            <CopyButton announce={announce} text={message.content} />
          )}
          <button
            aria-label={t("lavie.edit")}
            className="lavie-action"
            data-tooltip={t("lavie.edit")}
            disabled={busy}
            onClick={() => {
              setEditing(freshEdit(message));
              setRound(round + 1);
            }}
            ref={editButton}
            type="button"
          >
            <LavieFeatherIcon aria-hidden="true" />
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
export function LaviePendingUserMessage({
  attachments = [],
  quote = null,
  text,
}: {
  attachments?: readonly LavieAttachment[];
  quote?: LavieMessageQuote | null;
  text: string;
}) {
  const { t } = useI18n();
  return (
    <article
      aria-label={t("lavie.you")}
      className="lavie-turn lavie-turn--user"
    >
      <LavieMessageSources attachments={attachments} quote={quote} />
      {text && <div className="lavie-bubble">{text}</div>}
    </article>
  );
}

const feedbackReasons: readonly { key: TranslationKey; value: string }[] = [
  { key: "lavie.feedbackInaccurate", value: "inaccurate" },
  { key: "lavie.feedbackTooShort", value: "too_short" },
  { key: "lavie.feedbackOffTarget", value: "off_target" },
  { key: "lavie.feedbackOther", value: "other" },
];

/** LAVIE-06B: a picture answer is made again as a picture, at its ratio. */
export type LavieRegenerate = (
  assistantID: string,
  mode: LavieMode,
  imageRatio?: LavieImageAspectRatio | null,
) => void;

/** LAVIE-06B: "🎨 Create the illustration" under a picture suggestion. */
function ImageSuggestion({ messageID }: { messageID: string }) {
  const { t } = useI18n();
  const actions = useLavieImageActions();
  const [explain, setExplain] = useState(false);
  const reasonID = useId();
  if (!actions) return null;
  const locked = actions.lockedReason;
  return (
    <div className="lavie-image-suggest">
      <button
        aria-describedby={locked ? reasonID : undefined}
        aria-disabled={locked ? true : undefined}
        aria-label={t("lavie.imageSuggestionLabel")}
        className="lavie-pill lavie-image-suggest__button"
        onClick={() => {
          if (locked) setExplain(true);
          else {
            setExplain(false);
            actions.confirmSuggestion(messageID);
          }
        }}
        type="button"
      >
        <Palette aria-hidden="true" />
        {t("lavie.imageSuggestionConfirm")}
      </button>
      {locked && (
        <span className="visually-hidden" id={reasonID}>
          {locked}
        </span>
      )}
      {explain && locked && (
        <span className="lavie-image-suggest__note" role="status">
          {locked}
        </span>
      )}
    </div>
  );
}

export interface LavieAnswerProps {
  announce: LavieAnnounce;
  busy: boolean;
  message: LavieMessage;
  onFeedback: (
    message: LavieMessage,
    rating: -1 | 1 | null,
    reason?: string,
  ) => void;
  onRegenerate: LavieRegenerate;
  onSelectBranch: (siblingID: string) => void;
  runError?: LavieRunError | null;
  /** LAVIE-04B: the saved thread (an answer can then be shared). */
  threadID?: string;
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
  threadID,
}: LavieAnswerProps) {
  const { t } = useI18n();
  const share = useLavieShare();
  const [reasonsOpen, setReasonsOpen] = useState(false);
  const rating = message.feedback_rating ?? null;
  const settled = message.status === "complete";
  const shareable =
    Boolean(share && threadID) &&
    (message.status === "complete" || message.status === "interrupted");
  const imageRatio = message.generated_images?.[0]?.aspect_ratio ?? null;
  const regenerate = () => onRegenerate(message.id, message.mode, imageRatio);
  // LAVIE-03B / 04B / 06B / 07B: only tokens at offsets the server recorded
  // become artifact cards, citation buttons, pictures or action cards.
  const { citations, parts } = useMemo(
    () =>
      splitSavedAnswer(
        message.content,
        message.artifacts,
        message.citations,
        message.generated_images,
        message.action_proposals,
      ),
    [
      message.action_proposals,
      message.artifacts,
      message.citations,
      message.content,
      message.generated_images,
    ],
  );
  // LAVIE-06B: saved Python rounds are shown, never run again.
  const tools = useMemo(
    () => savedToolViews(message.tool_executions),
    [message.tool_executions],
  );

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
      <LavieSkillBadges executions={message.skill_executions} />
      <LavieToolExecutions tools={tools} />
      {parts.length > 0 && (
        <LavieAnswerBody
          citations={citations}
          messageID={message.id}
          parts={parts}
        />
      )}
      {suggestsLavieImage(message) && (
        <ImageSuggestion messageID={message.id} />
      )}
      {(message.status === "interrupted" || message.status === "failed") && (
        <AnswerStatus
          busy={busy}
          error={runError}
          onRetry={regenerate}
          status={message.status}
        />
      )}
      <LavieLearningFooter busy={busy} message={message} />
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
        {shareable && (
          <button
            aria-label={t("lavie.shareTurn")}
            className="lavie-action"
            data-tooltip={t("lavie.shareTurn")}
            onClick={(event) => {
              if (!threadID) return;
              share?.open(
                {
                  assistantMessageID: message.id,
                  kind: "turn",
                  threadID,
                },
                event.currentTarget,
              );
            }}
            type="button"
          >
            <Send aria-hidden="true" />
          </button>
        )}
        {/* LAVIE-05B: read aloud (only while lavie_voice is on). */}
        <LavieSpeakButton message={message} />
        {settled && (
          <>
            <button
              aria-label={t("lavie.feedbackGood")}
              aria-pressed={rating === 1}
              className="lavie-action"
              data-rating="good"
              data-tooltip={t("lavie.feedbackGood")}
              onClick={() => rate(1)}
              type="button"
            >
              <LavieHeartPlusIcon aria-hidden="true" />
            </button>
            <button
              aria-label={t("lavie.feedbackBad")}
              aria-pressed={rating === -1}
              className="lavie-action"
              data-rating="bad"
              data-tooltip={t("lavie.feedbackBad")}
              onClick={() => rate(-1)}
              type="button"
            >
              <HeartMinus aria-hidden="true" />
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

function streamingArtifact(artifact: LavieRunArtifact): LavieStreamingArtifact {
  return {
    anchor: artifact.anchor,
    artifactID: artifact.artifactID,
    key: artifact.key,
    ...(artifact.language ? { language: artifact.language } : {}),
    status: artifact.status,
    title: artifact.title,
    type: artifact.type,
    valid: artifact.valid,
    version: artifact.version,
  };
}

/** The answer being written, re-rendered at most once per frame. */
export function LavieRunAnswer({
  busy,
  onRegenerate,
}: {
  busy: boolean;
  onRegenerate: LavieRegenerate;
}) {
  const { t } = useI18n();
  const run = useLavieRunSnapshot();
  const documents = useLavieDocumentOpener();
  if (!run) return null;
  const streaming = isLavieRunActive(run);
  const assistantID = run.assistantMessageID;
  // LAVIE-04B: citations are only chips until run.completed verifies them.
  // LAVIE-06B: the picture joins the answer once `image.completed` came.
  const image = run.image;
  const ready =
    image?.status === "ready" &&
    image.imageID &&
    image.width &&
    image.height &&
    image.sizeBytes !== null
      ? {
          anchor: image.anchor,
          aspectRatio: image.aspectRatio,
          height: image.height,
          imageID: image.imageID,
          sizeBytes: image.sizeBytes,
          width: image.width,
        }
      : null;
  const { citations, parts } = splitStreamingAnswer(
    run.text,
    run.artifacts.map(streamingArtifact),
    (fileID) => documents?.displayName(fileID) ?? null,
    streaming,
    ready,
  );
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
      <LavieToolExecutions live={streaming} tools={liveToolViews(run.tools)} />
      {parts.length > 0 && (
        <LavieAnswerBody
          citations={citations}
          interrupted={!streaming}
          messageID={assistantID}
          parts={parts}
          streaming={streaming}
        />
      )}
      {streaming && image?.status === "generating" && (
        <LavieImageShimmer ratio={image.aspectRatio} />
      )}
      {streaming && <span aria-hidden="true" className="lavie-caret" />}
      {!streaming &&
        (run.phase === "interrupted" || run.phase === "failed") && (
          <AnswerStatus
            busy={busy}
            error={run.error}
            onRetry={
              assistantID
                ? () => onRegenerate(assistantID, run.mode, run.imageRatio)
                : undefined
            }
            status={run.phase}
          />
        )}
    </article>
  );
}
