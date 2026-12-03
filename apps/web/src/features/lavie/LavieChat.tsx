import { useQueryClient } from "@tanstack/react-query";
import {
  APIRequestError,
  type LavieAttachment,
  type LavieMessage,
  type LavieMessageQuote,
  type LavieMode,
  type LavieQuoteReference,
  type LavieRunRequest,
  type TenantCapabilities,
} from "@tutorhub/api-client";
import {
  Button,
  EmptyState,
  ErrorState,
  Skeleton,
  SkeletonGroup,
} from "@tutorhub/ui";
import { ArrowDown, RefreshCw, SquarePen, Upload, X } from "lucide-react";
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type KeyboardEvent,
} from "react";
import { useLocation, useNavigate } from "react-router";
import {
  readLavieComposerDraft,
  removeLavieComposerDraft,
  writeLavieComposerDraft,
} from "../../app/clientDrafts";
import { useI18n, type TranslationKey } from "../../app/i18n";
import { invalidateTenantCapabilities } from "../../app/tenantCapabilities";
import {
  LavieQuoteChip,
  LavieTrayList,
  type LavieAttachControl,
} from "./LavieAttachmentChips";
import {
  summarizeTray,
  useLavieTray,
  useTrayAnnouncements,
  type LavieTraySnapshot,
} from "./lavieAttachmentTray";
import { LavieComposer } from "./LavieComposer";
import {
  useCountdown,
  useLavieAutoScroll,
  useLavieRunShape,
  useOnline,
} from "./lavieHooks";
import {
  LavieAnswer,
  LaviePendingUserMessage,
  LavieRunAnswer,
  LavieUserMessage,
  type LavieEditRestore,
  type LavieEditSources,
} from "./LavieMessageItem";
import {
  buildLavieTurns,
  deepAllowance,
  defaultLavieMode,
  formatCountdown,
  isSolveLocked,
  lastAssistantID,
  pathBefore,
  resolveLavieMode,
  type LavieRole,
} from "./lavieModel";
import {
  useLavieFeedback,
  useLavieThread,
  useLavieUsage,
  useSelectLavieBranch,
} from "./lavieQueries";
import {
  runLavie,
  stopLavieRun,
  type LavieStartFailure,
} from "./lavieRunController";
import { isLavieRunActive, type LavieRunState } from "./lavieRunStore";
import { LavieWelcome } from "./LavieWelcome";
import { LAVIE_PATH } from "./lavieAccess";
import { LavieTenantContext } from "./laviePreviewCache";
import {
  forgetLavieQuote,
  hasLavieQuoteNonce,
  readLavieQuote,
  type LavieQuoteDraft,
} from "./lavieQuoteHandoff";

/** LAVIE-02B: a question may carry files and a quoted message. */
interface RunSources {
  text?: string;
  attachment_ids?: string[];
  quote?: LavieQuoteReference;
}

type RunPayload =
  | (RunSources & {
      action: "send";
      mode: LavieMode;
      thread_id?: string;
      client_thread_id?: string;
      parent_message_id?: string;
    })
  | (RunSources & {
      action: "edit";
      mode: LavieMode;
      thread_id: string;
      parent_message_id: string;
    })
  | {
      action: "regenerate";
      mode: LavieMode;
      thread_id: string;
      parent_message_id: string;
    };

/** What the optimistic question shows besides its text. */
interface PendingDisplay {
  attachments: readonly LavieAttachment[];
  quote: LavieMessageQuote | null;
}

/** What a failed submission gives back to the user. */
interface SubmissionRestore {
  /** Composer text (a new question). */
  text?: string;
  /** Composer files, detached while the question is sent. */
  tray?: LavieTraySnapshot;
  /** Composer quote. */
  quote?: LavieQuoteDraft | null;
  /** Edit form to reopen (an edited question). */
  edit?: LavieEditRestore;
}

interface PendingSubmission {
  /** Same payload ⇒ same idempotency key when the user retries. */
  signature: string;
  key: string;
  payload: RunPayload;
  basePathIDs: readonly string[];
  display: PendingDisplay;
  edit?: LavieEditRestore;
}

const noDisplay: PendingDisplay = { attachments: [], quote: null };

function quoteReference(quote: {
  conversationID: string;
  messageID: string;
}): LavieQuoteReference {
  return {
    conversation_id: quote.conversationID,
    message_id: quote.messageID,
  };
}

function hasDraggedFiles(event: DragEvent<HTMLElement>) {
  return Array.from(event.dataTransfer?.types ?? []).includes("Files");
}

interface FailureState {
  failure: Exclude<LavieStartFailure, { kind: "stopped" }>;
  /** Epoch ms when a 429 cooldown ends. */
  until: number | null;
  since: number;
}

const phaseAnnouncements: Record<LavieRunState["phase"], TranslationKey> = {
  connecting: "lavie.statusAnswering",
  streaming: "lavie.statusAnswering",
  complete: "lavie.statusDone",
  blocked: "lavie.statusDone",
  interrupted: "lavie.statusStopped",
  failed: "lavie.statusError",
};

const failureMessages: Record<FailureState["failure"]["kind"], TranslationKey> =
  {
    quota: "lavie.quotaTitle",
    budget: "lavie.budgetExhausted",
    unavailable: "lavie.unavailable",
    disabled: "lavie.featureDisabled",
    conflict: "lavie.conflict",
    invalid: "lavie.validationError",
    network: "lavie.sendFailed",
    quote_unavailable: "lavie.quoteUnavailable",
    sources_missing: "lavie.sourcesMissing",
  };

export interface LavieChatProps {
  announce: (text: string) => void;
  /** The single polite status line, shared with the history column. */
  announcement: string;
  displayName: string;
  features: TenantCapabilities["features"] | undefined;
  /** Bumped by the workspace to put the cursor in the composer. */
  focusRequest: number;
  onNewChat: () => void;
  role: LavieRole | undefined;
  tenantID: string;
  threadID: string | undefined;
  userID: string;
}

export function LavieChat({
  announce,
  announcement,
  displayName,
  features,
  focusRequest,
  onNewChat,
  role,
  tenantID,
  threadID,
  userID,
}: LavieChatProps) {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();
  const detail = useLavieThread(tenantID, threadID);
  const usage = useLavieUsage(tenantID);
  const shape = useLavieRunShape();
  const online = useOnline();
  const { mutate: selectBranch } = useSelectLavieBranch(
    tenantID,
    threadID ?? "",
  );
  const { mutate: sendFeedback } = useLavieFeedback(tenantID, threadID ?? "");
  const textarea = useRef<HTMLTextAreaElement>(null);
  const root = useRef<HTMLElement>(null);
  const { contentRef, scrollToBottom, scrollerRef, showJump } =
    useLavieAutoScroll();

  const threadKey = threadID ?? "new";
  const [loadedKey, setLoadedKey] = useState(threadKey);
  const [value, setValue] = useState(
    () =>
      readLavieComposerDraft({ actorID: userID, tenantID, threadKey }) ?? "",
  );
  const [selectedMode, setSelectedMode] = useState<LavieMode | null>(null);
  const [newChatClientID, setNewChatClientID] = useState<string | null>(null);
  const [pending, setPending] = useState<PendingSubmission | null>(null);
  const [failure, setFailure] = useState<FailureState | null>(null);
  const [quote, setQuote] = useState<LavieQuoteDraft | null>(() =>
    readLavieQuote(location.state),
  );
  const [quoteLocation, setQuoteLocation] = useState(location.key);
  const [editRestore, setEditRestore] = useState<LavieEditRestore | null>(null);
  const [dragging, setDragging] = useState(false);
  const dragDepth = useRef(0);
  const currentKey = useRef(threadKey);
  const { items: trayItems, tray } = useLavieTray(tenantID);
  useTrayAnnouncements(trayItems, announce);
  const traySummary = summarizeTray(trayItems);
  const uploadsEnabled = features?.file_uploads?.enabled === true;

  const scope = `${tenantID}:${userID}`;
  const runInView =
    shape &&
    shape.scope === scope &&
    (threadID
      ? shape.threadID === threadID
      : shape.clientThreadID !== null &&
        shape.clientThreadID === newChatClientID)
      ? shape
      : null;
  // The first message of a new chat creates this thread: the composer and
  // its state stay with the conversation instead of resetting.
  const createdHere =
    shape !== null &&
    shape.threadID === threadID &&
    shape.clientThreadID !== null &&
    shape.clientThreadID === newChatClientID;
  if (loadedKey !== threadKey) {
    setLoadedKey(threadKey);
    if (!createdHere) {
      setValue(
        readLavieComposerDraft({ actorID: userID, tenantID, threadKey }) ?? "",
      );
      setSelectedMode(null);
      setPending(null);
      setFailure(null);
      setQuote(null);
      setEditRestore(null);
      if (threadKey === "new") setNewChatClientID(null);
    }
  }

  // "✨ Hỏi Lavie AI" arrives with a quote nonce in the navigation state.
  if (quoteLocation !== location.key) {
    setQuoteLocation(location.key);
    const arrived = readLavieQuote(location.state);
    if (arrived) setQuote(arrived);
  }
  const quoteNonce = hasLavieQuoteNonce(location.state);
  useEffect(() => {
    if (!quoteNonce) return;
    // The nonce leaves history at once: Back or Reload never re-quotes.
    navigate(`${location.pathname}${location.search}`, {
      replace: true,
      state: null,
    });
    textarea.current?.focus();
  }, [location.pathname, location.search, navigate, quoteNonce]);

  // Files picked for one chat do not follow the user to another one.
  const trayThread = useRef(threadKey);
  useEffect(() => {
    if (trayThread.current === threadKey) return;
    trayThread.current = threadKey;
    if (!createdHere) tray.discard(tray.detach());
  }, [createdHere, threadKey, tray]);

  useEffect(() => {
    currentKey.current = threadKey;
  }, [threadKey]);

  // `run.started` named the thread: move to its URL without unmounting.
  const startedThreadID = !threadID ? runInView?.threadID : null;
  useEffect(() => {
    if (startedThreadID)
      navigate(`${LAVIE_PATH}/${startedThreadID}`, { replace: true });
  }, [navigate, startedThreadID]);

  useEffect(() => {
    if (focusRequest > 0) textarea.current?.focus();
  }, [focusRequest]);

  useEffect(() => {
    scrollToBottom();
  }, [scrollToBottom, threadKey]);

  const busyHere = Boolean(runInView && isLavieRunActive(runInView));
  const busyAnywhere = Boolean(shape && isLavieRunActive(shape));
  const path = useMemo(
    () => (threadID ? (detail.data?.messages ?? []) : []),
    [detail.data?.messages, threadID],
  );
  const turns = useMemo(
    () => buildLavieTurns(path, runInView, !threadID),
    [path, runInView, threadID],
  );

  const solveLocked = isSolveLocked(role, features);
  const deep = deepAllowance(usage.data);
  const fallbackMode =
    (threadID ? detail.data?.thread.default_mode : undefined) ??
    defaultLavieMode(role);
  const mode = resolveLavieMode(selectedMode, fallbackMode, solveLocked, deep);
  const clampMode = (requested: LavieMode) =>
    resolveLavieMode(requested, defaultLavieMode(role), solveLocked, deep);

  const cooldown = useCountdown(failure?.until ?? null, failure?.since);
  const noticeID = useId();
  // The 429 notice already counts down; the composer only points at it.
  const quotaWaiting = failure?.failure.kind === "quota" && cooldown > 0;
  const blockedReason = !online
    ? t("lavie.offline")
    : busyAnywhere && !busyHere
      ? t("lavie.busyElsewhere")
      : null;

  // The composer can move (welcome screen → docked under the turns), so a
  // requested focus is applied after the next commit as well.
  const wantFocus = useRef(false);
  useLayoutEffect(() => {
    if (!wantFocus.current || !textarea.current) return;
    wantFocus.current = false;
    textarea.current.focus();
  });
  const focusComposer = () => {
    wantFocus.current = true;
    textarea.current?.focus();
  };

  const changeValue = (next: string) => {
    setValue(next);
    writeLavieComposerDraft({ actorID: userID, tenantID, threadKey }, next);
  };

  /** Puts back what a submission took from the composer or edit form. */
  const giveBack = (restore: SubmissionRestore, submittedKey: string) => {
    if (restore.text !== undefined) {
      const text = restore.text;
      setValue((current) => current || text);
      writeLavieComposerDraft(
        { actorID: userID, tenantID, threadKey: submittedKey },
        text,
      );
    }
    if (restore.tray) tray.restore(restore.tray);
    const draft = restore.quote;
    if (draft) setQuote((current) => current ?? draft);
    if (restore.edit) setEditRestore(restore.edit);
  };

  const submit = async (
    payload: RunPayload,
    basePathIDs: readonly string[],
    display: PendingDisplay,
    restore: SubmissionRestore = {},
  ) => {
    const submittedKey = threadKey;
    if (busyAnywhere || !online) {
      giveBack(restore, submittedKey);
      return;
    }
    const signature = JSON.stringify(payload);
    const key =
      pending?.signature === signature ? pending.key : crypto.randomUUID();
    setPending({
      basePathIDs,
      display,
      edit: restore.edit,
      key,
      payload,
      signature,
    });
    setFailure(null);
    setEditRestore(null);
    announce("");
    if (restore.text !== undefined) {
      setValue("");
      removeLavieComposerDraft({ actorID: userID, tenantID, threadKey });
    }
    if (restore.quote) setQuote(null);
    scrollToBottom();
    focusComposer();
    const request = { ...payload, idempotency_key: key } as LavieRunRequest;
    const result = await runLavie(queryClient, {
      basePathIDs,
      pendingAttachments: display.attachments,
      pendingQuote: display.quote,
      request,
      tenantID,
      userID,
    });
    if (result.ok) {
      if (restore.tray) tray.discard(restore.tray);
      if (restore.quote) forgetLavieQuote();
      setPending((current) => (current?.key === key ? null : current));
      announce(t(phaseAnnouncements[result.phase]));
      return;
    }
    if (currentKey.current !== submittedKey) {
      // The user went to another chat; its files are let go.
      if (restore.tray) tray.discard(restore.tray);
      return;
    }
    const { failure: reason } = result;
    giveBack(restore, submittedKey);
    if (reason.kind === "stopped") {
      setPending(null);
      announce(t("lavie.statusStopped"));
    } else {
      if (reason.kind === "invalid" || reason.kind === "conflict")
        setPending(null);
      if (reason.kind === "disabled")
        void invalidateTenantCapabilities(queryClient, tenantID);
      const since = Date.now();
      setFailure({
        failure: reason,
        since,
        until:
          reason.kind === "quota"
            ? since + reason.retryAfterSeconds * 1000
            : null,
      });
      announce(t(failureMessages[reason.kind]));
    }
    focusComposer();
  };

  const hasSources = traySummary.attachmentIDs.length > 0 || quote !== null;

  const send = () => {
    const text = value.trim();
    if ((!text && !hasSources) || busyAnywhere || blockedReason || quotaWaiting)
      return;
    if (traySummary.busy) return;
    const sources: RunSources = {
      ...(text ? { text } : {}),
      ...(traySummary.attachmentIDs.length > 0
        ? { attachment_ids: traySummary.attachmentIDs }
        : {}),
      ...(quote ? { quote: quoteReference(quote) } : {}),
    };
    let payload: RunPayload;
    if (threadID) {
      const parent = lastAssistantID(path);
      payload = {
        action: "send",
        mode,
        thread_id: threadID,
        ...sources,
        ...(parent ? { parent_message_id: parent } : {}),
      };
    } else {
      const clientThreadID = newChatClientID ?? crypto.randomUUID();
      if (clientThreadID !== newChatClientID)
        setNewChatClientID(clientThreadID);
      payload = {
        action: "send",
        client_thread_id: clientThreadID,
        mode,
        ...sources,
      };
    }
    void submit(
      payload,
      path.map((message) => message.id),
      {
        attachments: traySummary.attachments,
        quote: quote
          ? {
              conversation_id: quote.conversationID,
              excerpt: quote.excerpt,
              kind: quote.kind,
              message_id: quote.messageID,
            }
          : null,
      },
      { quote, text: value, tray: tray.detach() },
    );
  };

  const retryPending = () => {
    if (!pending) return;
    // A new question was given back to the composer: send it from there,
    // with the same idempotency key while nothing changed.
    if (pending.payload.action === "send") send();
    else
      void submit(pending.payload, pending.basePathIDs, pending.display, {
        edit: pending.edit,
      });
  };

  const removeQuote = () => {
    setQuote(null);
    forgetLavieQuote();
    if (failure?.failure.kind === "quote_unavailable") setFailure(null);
    focusComposer();
  };

  const editNow = (
    message: LavieMessage,
    text: string,
    sources: LavieEditSources,
  ) => {
    if (!threadID) return;
    void submit(
      {
        action: "edit",
        mode: clampMode(message.mode),
        parent_message_id: message.id,
        thread_id: threadID,
        ...(text ? { text } : {}),
        ...(sources.attachmentIDs
          ? { attachment_ids: sources.attachmentIDs }
          : {}),
        ...(sources.quote
          ? {
              quote: {
                conversation_id: sources.quote.conversation_id,
                message_id: sources.quote.message_id,
              },
            }
          : {}),
      },
      pathBefore(path, message.id),
      { attachments: sources.attachments, quote: sources.quote },
      { edit: sources.restore },
    );
  };

  const regenerateNow = (assistantID: string, original: LavieMode) => {
    if (!threadID) return;
    void submit(
      {
        action: "regenerate",
        mode: clampMode(original),
        parent_message_id: assistantID,
        thread_id: threadID,
      },
      pathBefore(path, assistantID),
      noDisplay,
    );
  };

  // Stable callbacks for the memoised turns; they run the latest render's
  // logic, so typing in the composer never re-renders past answers.
  const latest = useRef({ edit: editNow, regenerate: regenerateNow });
  useEffect(() => {
    latest.current = { edit: editNow, regenerate: regenerateNow };
  });
  const edit = useCallback(
    (message: LavieMessage, text: string, sources: LavieEditSources) =>
      latest.current.edit(message, text, sources),
    [],
  );
  const closeEdit = useCallback(
    (messageID: string) =>
      setEditRestore((current) =>
        current?.messageID === messageID ? null : current,
      ),
    [],
  );
  const regenerate = useCallback(
    (assistantID: string, original: LavieMode) =>
      latest.current.regenerate(assistantID, original),
    [],
  );

  const stop = () => {
    void stopLavieRun(queryClient, tenantID);
    focusComposer();
  };

  const chooseBranch = useCallback(
    (siblingID: string) => {
      if (!threadID) return;
      selectBranch(
        { messageID: siblingID },
        { onError: () => announce(t("lavie.actionFailed")) },
      );
    },
    [announce, selectBranch, t, threadID],
  );

  const rate = useCallback(
    (message: LavieMessage, rating: -1 | 1 | null, reason?: string) => {
      sendFeedback(
        {
          input: reason ? { rating, reason } : { rating },
          messageID: message.id,
        },
        {
          onError: () => announce(t("lavie.feedbackFailed")),
          onSuccess: () =>
            announce(rating === null ? "" : t("lavie.feedbackThanks")),
        },
      );
    },
    [announce, sendFeedback, t],
  );

  const handleKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (
      event.key === "Escape" &&
      busyHere &&
      !event.defaultPrevented &&
      event.target instanceof Node &&
      root.current?.contains(event.target)
    ) {
      event.preventDefault();
      stop();
    }
  };

  const notice = failure ? (
    <div className="lavie-notice" data-kind={failure.failure.kind}>
      <p id={noticeID}>
        <strong>{t(failureMessages[failure.failure.kind])}</strong>
        {failure.failure.kind === "quota" && (
          <span>
            {" "}
            {cooldown > 0
              ? t("lavie.quotaCountdown", { time: formatCountdown(cooldown) })
              : t("lavie.quotaReady")}
          </span>
        )}
      </p>
      <div className="lavie-notice__actions">
        {failure.failure.kind === "quote_unavailable" && quote && (
          <button className="lavie-pill" onClick={removeQuote} type="button">
            <X aria-hidden="true" />
            {t("lavie.quoteRemove")}
          </button>
        )}
        {(failure.failure.kind === "network" ||
          failure.failure.kind === "unavailable") &&
          pending && (
            <button className="lavie-pill" onClick={retryPending} type="button">
              <RefreshCw aria-hidden="true" />
              {t("lavie.retry")}
            </button>
          )}
        <button
          aria-label={t("lavie.dismiss")}
          className="lavie-action"
          onClick={() => setFailure(null)}
          type="button"
        >
          <X aria-hidden="true" />
        </button>
      </div>
    </div>
  ) : null;

  const addFiles = (files: File[]) => {
    if (files.length === 0) return;
    if (!uploadsEnabled) {
      announce(t("lavie.attachDisabled"));
      return;
    }
    tray.add(files);
  };
  const attach: LavieAttachControl = {
    disabledReason: uploadsEnabled ? null : t("lavie.attachDisabled"),
    onFiles: addFiles,
  };
  const attachments =
    trayItems.length > 0 || quote ? (
      <LavieTrayList
        items={trayItems}
        onRemove={(id) => tray.remove(id)}
        onRetry={(id) => tray.retry(id)}
      >
        {quote && (
          <LavieQuoteChip
            excerpt={quote.excerpt}
            kind={quote.kind}
            onRemove={removeQuote}
          />
        )}
      </LavieTrayList>
    ) : null;

  const composer = (variant: "welcome" | "dock") => (
    <LavieComposer
      attach={attach}
      attachments={attachments}
      blockedByNotice={quotaWaiting}
      blockedReason={blockedReason}
      busy={busyHere}
      deep={deep}
      filesBusy={traySummary.busy}
      hasSources={hasSources}
      mode={mode}
      notice={notice}
      noticeID={noticeID}
      onChange={changeValue}
      onModeChange={setSelectedMode}
      onSend={send}
      onStop={stop}
      solveLocked={solveLocked}
      textareaRef={textarea}
      value={value}
      variant={variant}
    />
  );

  const liveText = busyHere
    ? t(phaseAnnouncements[runInView?.phase ?? "streaming"])
    : announcement;
  const liveRegion = (
    <p aria-live="polite" className="visually-hidden">
      {liveText}
    </p>
  );

  let body;
  let composerShown = true;
  const missing =
    detail.error instanceof APIRequestError &&
    (detail.error.status === 404 || detail.error.status === 403);
  if (threadID && detail.isPending && !runInView) {
    composerShown = false;
    body = (
      <div className="lavie-chat__state">
        <SkeletonGroup label={t("lavie.threadLoading")}>
          <Skeleton height={44} width="46%" />
          <Skeleton height={120} />
          <Skeleton height={44} width="38%" />
        </SkeletonGroup>
      </div>
    );
  } else if (threadID && detail.isError && !runInView && !detail.data) {
    composerShown = false;
    body = (
      <div className="lavie-chat__state">
        {missing ? (
          <EmptyState
            actions={
              <Button
                leadingIcon={<SquarePen />}
                onClick={onNewChat}
                variant="secondary"
              >
                {t("lavie.startNew")}
              </Button>
            }
            description={t("lavie.threadMissingDescription")}
            title={t("lavie.threadMissingTitle")}
          />
        ) : (
          <ErrorState
            actions={
              <Button
                leadingIcon={<RefreshCw />}
                onClick={() => void detail.refetch()}
                variant="secondary"
              >
                {t("state.retry")}
              </Button>
            }
            description={t("lavie.threadErrorDescription")}
            title={t("lavie.threadErrorTitle")}
          />
        )}
      </div>
    );
  } else if (turns.length === 0) {
    body = (
      <div className="lavie-chat__welcome">
        <LavieWelcome
          composer={composer("welcome")}
          displayName={displayName}
          onSuggestion={(prompt) => {
            changeValue(prompt);
            focusComposer();
          }}
          role={role}
        />
      </div>
    );
  } else {
    body = (
      <>
        <div
          aria-label={t("lavie.messagesLabel")}
          className="lavie-chat__scroller scroll-autohide"
          ref={scrollerRef}
          role="region"
          tabIndex={0}
        >
          <div className="lavie-chat__turns" ref={contentRef}>
            {turns.map((turn) => {
              if (turn.type === "pending-user")
                return (
                  <LaviePendingUserMessage
                    attachments={turn.attachments}
                    key={turn.key}
                    quote={turn.quote}
                    text={turn.text}
                  />
                );
              if (turn.type === "run")
                return (
                  <LavieRunAnswer
                    busy={busyAnywhere}
                    key={turn.key}
                    onRegenerate={regenerate}
                  />
                );
              const { message } = turn;
              return message.role === "user" ? (
                <LavieUserMessage
                  announce={announce}
                  busy={busyAnywhere}
                  key={message.id}
                  message={message}
                  onEdit={edit}
                  onEditClose={closeEdit}
                  onSelectBranch={chooseBranch}
                  restore={
                    editRestore?.messageID === message.id ? editRestore : null
                  }
                  uploadsEnabled={uploadsEnabled}
                />
              ) : (
                <LavieAnswer
                  announce={announce}
                  busy={busyAnywhere}
                  key={message.id}
                  message={message}
                  onFeedback={rate}
                  onRegenerate={regenerate}
                  onSelectBranch={chooseBranch}
                  runError={
                    shape?.assistantMessageID === message.id
                      ? shape.error
                      : null
                  }
                />
              );
            })}
          </div>
        </div>
        {showJump && (
          <button
            aria-label={t("lavie.jumpToLatest")}
            className="lavie-jump"
            onClick={() => scrollToBottom(true)}
            type="button"
          >
            <ArrowDown aria-hidden="true" />
          </button>
        )}
        <div className="lavie-chat__dock">{composer("dock")}</div>
      </>
    );
  }

  // Drop files anywhere on the chat. Dropping must never open the file in
  // the tab, so a file drag is always taken, even when uploads are off.
  const endDrag = () => {
    dragDepth.current = 0;
    setDragging(false);
  };
  const dropHandlers = {
    onDragEnter: (event: DragEvent<HTMLElement>) => {
      if (!hasDraggedFiles(event)) return;
      event.preventDefault();
      dragDepth.current += 1;
      if (composerShown && uploadsEnabled) setDragging(true);
    },
    onDragLeave: (event: DragEvent<HTMLElement>) => {
      if (!hasDraggedFiles(event)) return;
      dragDepth.current = Math.max(0, dragDepth.current - 1);
      if (dragDepth.current === 0) setDragging(false);
    },
    onDragOver: (event: DragEvent<HTMLElement>) => {
      if (!hasDraggedFiles(event)) return;
      event.preventDefault();
      event.dataTransfer.dropEffect =
        composerShown && uploadsEnabled ? "copy" : "none";
    },
    onDrop: (event: DragEvent<HTMLElement>) => {
      if (!hasDraggedFiles(event)) return;
      event.preventDefault();
      endDrag();
      if (!composerShown) return;
      addFiles(Array.from(event.dataTransfer.files));
      focusComposer();
    },
  };

  return (
    <LavieTenantContext value={tenantID}>
      <section
        aria-label={t("lavie.chatLabel")}
        className="lavie-chat__body"
        data-dragging={dragging || undefined}
        onKeyDown={handleKeyDown}
        ref={root}
        {...dropHandlers}
      >
        {liveRegion}
        {body}
        {dragging && (
          <div aria-hidden="true" className="lavie-drop">
            <div className="lavie-drop__panel">
              <Upload className="lavie-drop__icon" />
              <p className="lavie-drop__title">{t("lavie.dropTitle")}</p>
              <p className="lavie-drop__hint">{t("lavie.dropHint")}</p>
            </div>
          </div>
        )}
      </section>
    </LavieTenantContext>
  );
}
