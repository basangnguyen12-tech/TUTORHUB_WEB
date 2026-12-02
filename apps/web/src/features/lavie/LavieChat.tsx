import { useQueryClient } from "@tanstack/react-query";
import {
  APIRequestError,
  type LavieMessage,
  type LavieMode,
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
import { ArrowDown, RefreshCw, SquarePen, X } from "lucide-react";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { useNavigate } from "react-router";
import {
  readLavieComposerDraft,
  removeLavieComposerDraft,
  writeLavieComposerDraft,
} from "../../app/clientDrafts";
import { useI18n, type TranslationKey } from "../../app/i18n";
import { invalidateTenantCapabilities } from "../../app/tenantCapabilities";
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

type RunPayload =
  | {
      action: "send";
      text: string;
      mode: LavieMode;
      thread_id?: string;
      client_thread_id?: string;
      parent_message_id?: string;
    }
  | {
      action: "edit";
      text: string;
      mode: LavieMode;
      thread_id: string;
      parent_message_id: string;
    }
  | {
      action: "regenerate";
      mode: LavieMode;
      thread_id: string;
      parent_message_id: string;
    };

interface PendingSubmission {
  /** Same payload ⇒ same idempotency key when the user retries. */
  signature: string;
  key: string;
  payload: RunPayload;
  basePathIDs: readonly string[];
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
  const currentKey = useRef(threadKey);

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
      if (threadKey === "new") setNewChatClientID(null);
    }
  }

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
  const blockedReason = !online
    ? t("lavie.offline")
    : failure?.failure.kind === "quota" && cooldown > 0
      ? t("lavie.quotaCountdown", { time: formatCountdown(cooldown) })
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

  const submit = async (
    payload: RunPayload,
    basePathIDs: readonly string[],
    restoreText?: string,
  ) => {
    if (busyAnywhere || !online) return;
    const signature = JSON.stringify(payload);
    const key =
      pending?.signature === signature ? pending.key : crypto.randomUUID();
    const submittedKey = threadKey;
    setPending({ basePathIDs, key, payload, signature });
    setFailure(null);
    announce("");
    if (restoreText !== undefined) {
      setValue("");
      removeLavieComposerDraft({ actorID: userID, tenantID, threadKey });
    }
    scrollToBottom();
    focusComposer();
    const request = { ...payload, idempotency_key: key } as LavieRunRequest;
    const result = await runLavie(queryClient, {
      basePathIDs,
      request,
      tenantID,
      userID,
    });
    if (currentKey.current !== submittedKey && !result.ok) return;
    if (result.ok) {
      setPending((current) => (current?.key === key ? null : current));
      announce(t(phaseAnnouncements[result.phase]));
      return;
    }
    const { failure: reason } = result;
    if (restoreText !== undefined) {
      setValue((current) => current || restoreText);
      writeLavieComposerDraft(
        { actorID: userID, tenantID, threadKey: submittedKey },
        restoreText,
      );
    }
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

  const send = () => {
    const text = value.trim();
    if (!text || busyAnywhere || blockedReason) return;
    let payload: RunPayload;
    if (threadID) {
      const parent = lastAssistantID(path);
      payload = {
        action: "send",
        mode,
        text,
        thread_id: threadID,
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
        text,
      };
    }
    void submit(
      payload,
      path.map((message) => message.id),
      value,
    );
  };

  const retryPending = () => {
    if (pending) void submit(pending.payload, pending.basePathIDs);
  };

  const editNow = (message: LavieMessage, text: string) => {
    if (!threadID) return;
    void submit(
      {
        action: "edit",
        mode: clampMode(message.mode),
        parent_message_id: message.id,
        text,
        thread_id: threadID,
      },
      pathBefore(path, message.id),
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
    );
  };

  // Stable callbacks for the memoised turns; they run the latest render's
  // logic, so typing in the composer never re-renders past answers.
  const latest = useRef({ edit: editNow, regenerate: regenerateNow });
  useEffect(() => {
    latest.current = { edit: editNow, regenerate: regenerateNow };
  });
  const edit = useCallback(
    (message: LavieMessage, text: string) => latest.current.edit(message, text),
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
      <p>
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

  const composer = (variant: "welcome" | "dock") => (
    <LavieComposer
      blockedReason={blockedReason}
      busy={busyHere}
      deep={deep}
      mode={mode}
      notice={notice}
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
  const missing =
    detail.error instanceof APIRequestError &&
    (detail.error.status === 404 || detail.error.status === 403);
  if (threadID && detail.isPending && !runInView) {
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
                  <LaviePendingUserMessage key={turn.key} text={turn.text} />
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
                  onSelectBranch={chooseBranch}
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

  return (
    <section
      aria-label={t("lavie.chatLabel")}
      className="lavie-chat__body"
      onKeyDown={handleKeyDown}
      ref={root}
    >
      {liveRegion}
      {body}
    </section>
  );
}
