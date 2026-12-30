// Tệp LavieChat.tsx hiển thị luồng hội thoại chính của trợ lý học thuật Lavie AI:
//   - Kết xuất danh sách câu hỏi, câu trả lời theo luồng SSE, trích dẫn tài liệu PDF và thẻ sản phẩm Artifacts.
//   - Hiển thị trạng thái chính sách sử dụng AI của lớp học và điều phối khung nhập câu hỏi.
import { useQueryClient } from "@tanstack/react-query";
import {
  APIRequestError,
  type LavieAttachment,
  type LavieClass,
  type LavieImageAspectRatio,
  type LavieMessage,
  type LavieMistake,
  type LavieMessageQuote,
  type LavieMode,
  type LavieQuoteReference,
  type LavieRunClassDocument,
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
import { ArrowDown, ClipboardPen, RefreshCw, Upload, X } from "lucide-react";
import {
  lazy,
  Suspense,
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
import {
  LavieDocumentOpenContext,
  type LavieDocumentOpener,
  type LavieDocumentTarget,
} from "./lavieClassContext";
import { useLavieClassDocSelection } from "./lavieClassDocSelection";
import {
  LavieClassDocChips,
  LavieClassDocsButton,
} from "./LavieClassDocuments";
import {
  activeExamLock,
  runClassDocuments,
  solveLock,
  type LavieExamLockView,
  type LavieSolveLock,
} from "./lavieClassModel";
import { LavieClassPicker } from "./LavieClassPicker";
import {
  LavieLearningContext,
  type LavieLearningControl,
} from "./lavieLearningContext";
import { invalidateLavieMistakes } from "./lavieLearningQueries";
import { useLavieClassDocuments } from "./lavieClassQueries";
import { LavieComposer, type LavieComposerImage } from "./LavieComposer";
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
  type LavieRegenerate,
} from "./LavieMessageItem";
import {
  LAVIE_IMAGE_DEFAULT_RATIO,
  lavieImageAllowance,
  LavieImageActionsContext,
  type LavieImageActions,
} from "./lavieImageModel";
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
  lavieQueryKeys,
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
import { LavieSpeechContext } from "./lavieVoiceContext";
import { LavieWelcome } from "./LavieWelcome";
import { LAVIE_PATH } from "./lavieAccess";
import { LavieTenantContext } from "./laviePreviewCache";
import {
  forgetLavieQuote,
  hasLavieQuoteNonce,
  readLavieQuote,
  type LavieQuoteDraft,
} from "./lavieQuoteHandoff";
import { useLavieVoice, type LavieVoiceBridge } from "./useLavieVoice";

// LAVIE-04B: the cited PDF opens in its own chunk (viewer, pdfjs).
const LavieClassPdfDialog = lazy(() => import("./LavieClassPdfDialog"));
// LAVIE-07B: the quick "save to notebook" form is its own chunk too.
const LavieMistakeCaptureDialog = lazy(
  () => import("./LavieMistakeCaptureDialog"),
);

/** LAVIE-07B: a question sent without the composer (chip, practice). */
interface SendOverride {
  text: string;
  mode?: LavieMode;
}

/**
 * LAVIE-07B: "🎓 Luyện lại cùng Gia sư" from the notebook — a new tutor
 * chat that asks for one similar exercise (`key` makes each press new).
 */
export interface LaviePracticeRequest {
  key: number;
  text: string;
}

/**
 * LAVIE-06B: an ordinary turn lets Lavie run Python in this browser; a 🎨
 * turn asks for one picture instead (never both).
 */
interface RunExtras {
  client_tools?: "run_python"[];
  image_generation?: { aspect_ratio: LavieImageAspectRatio };
}

function runExtras(imageRatio: LavieImageAspectRatio | null): RunExtras {
  return imageRatio
    ? { image_generation: { aspect_ratio: imageRatio } }
    : { client_tools: ["run_python"] };
}

/** LAVIE-02B: a question may carry files and a quoted message. */
interface RunSources extends RunExtras {
  text?: string;
  attachment_ids?: string[];
  quote?: LavieQuoteReference;
  /** LAVIE-04B: class PDFs chosen for this question (class threads). */
  class_documents?: LavieRunClassDocument[];
}

type RunPayload =
  | (RunSources & {
      action: "send";
      mode: LavieMode;
      thread_id?: string;
      client_thread_id?: string;
      /** LAVIE-04B: the class a new thread belongs to (immutable). */
      class_id?: string;
      parent_message_id?: string;
    })
  | (RunSources & {
      action: "edit";
      mode: LavieMode;
      thread_id: string;
      parent_message_id: string;
    })
  | (RunExtras & {
      action: "regenerate";
      mode: LavieMode;
      thread_id: string;
      parent_message_id: string;
    });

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
  /** LAVIE-06B: 🎨 goes back on, at this ratio. */
  image?: LavieImageAspectRatio;
  /** LAVIE-07B: a chip or practice question, put in an empty composer. */
  fill?: string;
}

interface PendingSubmission {
  /** Same payload ⇒ same idempotency key when the user retries. */
  signature: string;
  key: string;
  payload: RunPayload;
  basePathIDs: readonly string[];
  display: PendingDisplay;
  edit?: LavieEditRestore;
  /** LAVIE-07B: the text of a question sent without the composer. */
  fill?: string;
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
    exam_locked: "lavie.examLockedFailure",
    solve_disabled: "lavie.solveDisabledNotice",
  };

/** LAVIE-04B: the user's active classes, as the workspace loaded them. */
export interface LavieClassesState {
  items: readonly LavieClass[] | undefined;
  loading: boolean;
  failed: boolean;
  retry: () => void;
}

export interface LavieChatProps {
  announce: (text: string) => void;
  /** The single polite status line, shared with the history column. */
  announcement: string;
  /** LAVIE-04B: the user's classes (picker, class threads). */
  classes: LavieClassesState;
  /** LAVIE-04B: a `?class=` link named a class the user is not in. */
  classMissing?: boolean;
  displayName: string;
  features: TenantCapabilities["features"] | undefined;
  /** Bumped by the workspace to put the cursor in the composer. */
  focusRequest: number;
  /** LAVIE-04B: the class picked for a new chat (`?class=`). */
  newChatClassID?: string | null;
  onNewChatClassChange?: (classID: string | null) => void;
  onNewChat: () => void;
  role: LavieRole | undefined;
  tenantID: string;
  threadID: string | undefined;
  userID: string;
  /** LAVIE-07B: opens the mistake notebook (owned by the workspace). */
  onOpenNotebook?: (
    mistakeID: string | null,
    opener: HTMLElement | null,
  ) => void;
  /** LAVIE-07B: a practice question to send once a new chat is open. */
  practice?: LaviePracticeRequest | null;
  onPracticeHandled?: (key: number) => void;
}

const noNotebook = () => undefined;

export function LavieChat({
  announce,
  announcement,
  classes,
  classMissing = false,
  displayName,
  features,
  focusRequest,
  newChatClassID = null,
  onNewChatClassChange,
  onNewChat,
  role,
  tenantID,
  threadID,
  userID,
  onOpenNotebook = noNotebook,
  practice = null,
  onPracticeHandled,
}: LavieChatProps) {
  const { language, t } = useI18n();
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
  // LAVIE-06B: 🎨 for the next question, and the ratio last chosen.
  const [imageMode, setImageMode] = useState<{
    active: boolean;
    ratio: LavieImageAspectRatio;
  }>({ active: false, ratio: LAVIE_IMAGE_DEFAULT_RATIO });
  const [dragging, setDragging] = useState(false);
  const dragDepth = useRef(0);
  const currentKey = useRef(threadKey);
  const { items: trayItems, tray } = useLavieTray(tenantID);
  useTrayAnnouncements(trayItems, announce);
  const traySummary = summarizeTray(trayItems);
  const uploadsEnabled = features?.file_uploads?.enabled === true;
  // LAVIE-04B: class context, exam lock, cited PDFs.
  const [sentClassID, setSentClassID] = useState<string | null>(null);
  const [lockFallback, setLockFallback] = useState<LavieExamLockView | null>(
    null,
  );
  const [solveRefused, setSolveRefused] = useState<string | null>(null);
  const [pdf, setPdf] = useState<{
    target: LavieDocumentTarget;
    opener: HTMLElement | null;
  } | null>(null);
  const lockID = useId();
  // LAVIE-07B: notebook entries saved by hand, and the quick form.
  const [savedMistakes, setSavedMistakes] = useState<
    ReadonlyMap<string, LavieMistake>
  >(() => new Map());
  const [capture, setCapture] = useState<{
    messageID: string;
    opener: HTMLElement | null;
  } | null>(null);
  const valueRef = useRef(value);
  useEffect(() => {
    valueRef.current = value;
  }, [value]);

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
      setPdf(null);
      setImageMode((current) =>
        current.active ? { ...current, active: false } : current,
      );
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

  // LAVIE-04B: the class of this conversation (saved, or being created).
  const classID = threadID
    ? (detail.data?.thread.class_id ??
      (createdHere ? sentClassID : null) ??
      null)
    : newChatClassID;
  const classroom = classID
    ? (classes.items?.find((item) => item.class_id === classID) ?? null)
    : null;
  const classTitle =
    classroom?.class_title ?? detail.data?.thread.class_title ?? "";
  const classDocuments = useLavieClassDocuments(
    tenantID,
    classID,
    classroom !== null,
  );
  const docs = useLavieClassDocSelection(tenantID, classroom ? classID : null);
  const documentItems = classDocuments.data?.items;
  const documentOpener = useMemo<LavieDocumentOpener | null>(
    () =>
      classID && classroom
        ? {
            classID,
            displayName: (fileID) =>
              documentItems?.find((item) => item.file_id === fileID)
                ?.display_name ?? null,
            open: (target, opener) => setPdf({ opener, target }),
          }
        : null,
    [classID, classroom, documentItems],
  );
  // Class PDFs chosen in one chat do not follow the user to another one.
  const clearDocs = docs.clear;
  const docsThread = useRef(threadKey);
  useEffect(() => {
    if (docsThread.current === threadKey) return;
    docsThread.current = threadKey;
    if (!createdHere) clearDocs();
  }, [clearDocs, createdHere, threadKey]);

  // Exam lock: counted from when the usage was fetched (clock skew safe);
  // a `403 exam_locked` covers the time until the usage is fetched again.
  const usageLock = usage.data?.active_exam_lock;
  const lockCandidate = activeExamLock(
    usage.data,
    usage.dataUpdatedAt,
    usageLock?.mode === "locked" ? null : lockFallback,
    0,
  );
  const lockSeconds = useCountdown(lockCandidate?.until ?? null);
  const examLock = lockCandidate && lockSeconds > 0 ? lockCandidate : null;
  const lockExpired = lockCandidate !== null && lockSeconds === 0;
  const examLocked = examLock?.mode === "locked";
  useEffect(() => {
    if (!lockExpired) return;
    // 00:00: ask the server whether Lavie is open again.
    void queryClient.invalidateQueries({
      exact: true,
      queryKey: lavieQueryKeys.usage(tenantID),
    });
    void queryClient.invalidateQueries({
      exact: true,
      queryKey: lavieQueryKeys.classes(tenantID),
    });
  }, [lockExpired, queryClient, tenantID]);
  const lockedClassTitle = examLocked ? (examLock?.classTitle ?? "") : null;
  useEffect(() => {
    if (lockedClassTitle === null) return;
    announce(
      lockedClassTitle
        ? t("lavie.examLockedAnnounce", { class: lockedClassTitle })
        : t("lavie.examLockedFailure"),
    );
  }, [announce, lockedClassTitle, t]);

  const solveBlock = solveLock({
    classroom,
    examLock,
    organizationLocked: isSolveLocked(role, features),
    serverRefused: solveRefused !== null && solveRefused === (classID ?? ""),
  });
  const solveLocked = solveBlock !== null;
  const solveReason = (lock: LavieSolveLock) => {
    switch (lock.kind) {
      case "organization":
        return t("lavie.modeSolveLocked");
      case "exam":
        return t("lavie.solveLockedExam", { class: lock.classTitle });
      case "class":
        return t("lavie.solveLockedClass", { class: lock.classTitle });
      case "server":
        return t("lavie.solveLockedServer");
    }
  };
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
  // A `?class=` link waits for the class list: the question must not go
  // to a free chat by mistake.
  const classPending =
    !threadID && newChatClassID !== null && classes.items === undefined;
  const docsFailed = docs.items.some((chip) => chip.status === "error");
  const blockedReason = !online
    ? t("lavie.offline")
    : busyAnywhere && !busyHere
      ? t("lavie.busyElsewhere")
      : classPending
        ? classes.failed
          ? t("lavie.classesError")
          : t("lavie.classesLoading")
        : docsFailed
          ? t("lavie.classDocsProblem")
          : null;

  // LAVIE-06B: 🎨 shows only while both `lavie_ai` and
  // `lavie_image_generation` are on (fail closed); the server still decides.
  const imageEnabled =
    features?.lavie_ai?.enabled === true &&
    features?.lavie_image_generation?.enabled === true;
  const imageActive = imageEnabled && imageMode.active;
  const imageAllowance = lavieImageAllowance(usage.data);
  const imageExhausted =
    imageAllowance !== null && imageAllowance.remaining === 0;
  const imageResetSeconds = useCountdown(
    imageExhausted ? imageAllowance.resetAt : null,
  );
  const imageResetDue =
    imageExhausted &&
    imageAllowance.resetAt !== null &&
    imageResetSeconds === 0;
  useEffect(() => {
    if (!imageResetDue) return;
    void queryClient.invalidateQueries({
      exact: true,
      queryKey: lavieQueryKeys.usage(tenantID),
    });
  }, [imageResetDue, queryClient, tenantID]);
  const imageResetTime =
    imageAllowance?.resetAt !== null && imageAllowance?.resetAt !== undefined
      ? new Intl.DateTimeFormat(language === "vi" ? "vi-VN" : "en-US", {
          hour: "2-digit",
          minute: "2-digit",
        }).format(imageAllowance.resetAt)
      : null;
  const imageLockedReason = !imageEnabled
    ? null
    : examLocked
      ? t("lavie.imageLockedExam")
      : !online
        ? t("lavie.offline")
        : busyAnywhere
          ? t("lavie.imageLockedBusy")
          : !imageAllowance
            ? usage.isError
              ? null
              : t("lavie.imageUsageLoading")
            : imageExhausted
              ? imageResetTime && imageResetSeconds > 0
                ? t("lavie.imageQuotaExhausted", {
                    limit: imageAllowance.limit,
                    time: imageResetTime,
                  })
                : t("lavie.imageQuotaExhaustedToday")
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

  // LAVIE-05B: 🎤 dictation, 🔊 read aloud and 🎧 live voice (lavie_voice).
  const voiceBridge = useRef<LavieVoiceBridge | null>(null);
  useEffect(() => {
    voiceBridge.current = {
      announce,
      changeValue,
      focusComposer,
      newChatClientID,
      onExamLocked: (until) => {
        setLockFallback({ classID: "", classTitle: "", mode: "locked", until });
        announce(t("lavie.examLockedFailure"));
      },
      onSolveRefused: () => {
        setSolveRefused(classID ?? "");
        void queryClient.invalidateQueries({
          exact: true,
          queryKey: lavieQueryKeys.classes(tenantID),
        });
      },
      solveLockedReason: solveBlock ? solveReason(solveBlock) : null,
      textarea,
      value,
    };
  });
  const voice = useLavieVoice({
    bridge: voiceBridge,
    busyAnywhere,
    classID,
    classTitle,
    examLocked,
    features,
    mode,
    newChatClassID,
    online,
    role,
    setNewChatClientID,
    solveLocked,
    tenantID,
    threadID,
    threadKey,
    usage: usage.data,
  });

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
    const ratio = restore.image;
    if (ratio) setImageMode({ active: true, ratio });
    // A chip or practice question is never lost: it waits in the composer
    // unless the user already typed something else there.
    const fill = restore.fill;
    if (fill !== undefined && !valueRef.current.trim()) {
      setValue(fill);
      writeLavieComposerDraft(
        { actorID: userID, tenantID, threadKey: submittedKey },
        fill,
      );
    }
  };

  const submit = async (
    payload: RunPayload,
    basePathIDs: readonly string[],
    display: PendingDisplay,
    restore: SubmissionRestore = {},
  ) => {
    const submittedKey = threadKey;
    if (busyAnywhere || !online || examLocked) {
      giveBack(restore, submittedKey);
      return false;
    }
    const signature = JSON.stringify(payload);
    const key =
      pending?.signature === signature ? pending.key : crypto.randomUUID();
    setPending({
      basePathIDs,
      display,
      edit: restore.edit,
      fill: restore.fill,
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
    // LAVIE-06B: 🎨 is used up by this question; a failed start gives it back.
    if (restore.image)
      setImageMode((current) => ({ ...current, active: false }));
    scrollToBottom();
    focusComposer();
    const request = { ...payload, idempotency_key: key } as LavieRunRequest;
    const result = await runLavie(queryClient, {
      basePathIDs,
      pendingAttachments: display.attachments,
      pendingQuote: display.quote,
      request,
      tenantID,
      toolFrameTitle: t("lavie.toolFrameTitle"),
      userID,
    });
    if (result.ok) {
      if (restore.tray) tray.discard(restore.tray);
      if (restore.quote) forgetLavieQuote();
      // LAVIE-07B: a tutor answer may have added notebook entries.
      if (payload.mode === "tutor")
        void invalidateLavieMistakes(queryClient, tenantID);
      setPending((current) => (current?.key === key ? null : current));
      announce(t(phaseAnnouncements[result.phase]));
      return true;
    }
    if (currentKey.current !== submittedKey) {
      // The user went to another chat; its files are let go.
      if (restore.tray) tray.discard(restore.tray);
      return false;
    }
    const { failure: reason } = result;
    giveBack(restore, submittedKey);
    if (reason.kind === "stopped") {
      setPending(null);
      announce(t("lavie.statusStopped"));
    } else if (reason.kind === "exam_locked") {
      // The banner explains it; everything typed stays in the composer.
      setLockFallback({
        classID: "",
        classTitle: "",
        mode: "locked",
        until: Date.now() + (reason.retryAfterSeconds ?? 60) * 1000,
      });
      void queryClient.invalidateQueries({
        exact: true,
        queryKey: lavieQueryKeys.usage(tenantID),
      });
      announce(t("lavie.examLockedFailure"));
    } else if (reason.kind === "quota" && restore.image) {
      // LAVIE-06B: the day's 🎨 pictures are used up. Questions still go,
      // so no run-wide countdown: the refreshed usage locks 🎨 alone and
      // its chip tells when new pictures come back.
      void queryClient.invalidateQueries({
        exact: true,
        queryKey: lavieQueryKeys.usage(tenantID),
      });
      announce(t("lavie.imageQuotaExhaustedToday"));
    } else {
      if (reason.kind === "solve_disabled") {
        // The class changed its policy: answer as a tutor from now on.
        setSolveRefused(classID ?? "");
        void queryClient.invalidateQueries({
          exact: true,
          queryKey: lavieQueryKeys.classes(tenantID),
        });
      }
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
    return false;
  };

  const hasSources = traySummary.attachmentIDs.length > 0 || quote !== null;

  /** Whether a question can start now (else chips fill the composer). */
  const canSendNow =
    online && !busyAnywhere && !blockedReason && !quotaWaiting && !examLocked;

  /**
   * The composer's question, or (LAVIE-07B) a chip or practice question
   * sent on its own: the composer, its files, quote and 🎨 stay untouched.
   */
  const sendQuestion = (override: SendOverride | null) => {
    const text = (override ? override.text : value).trim();
    const fromComposer = override === null;
    if (
      (!text && !(fromComposer && hasSources)) ||
      busyAnywhere ||
      blockedReason ||
      quotaWaiting ||
      examLocked
    )
      return;
    // LAVIE-06B: a picture needs a description, and 🎨 must be usable.
    if (fromComposer && imageActive && (!text || imageLockedReason)) return;
    const imageRatio = fromComposer && imageActive ? imageMode.ratio : null;
    if (fromComposer && (traySummary.busy || docs.busy)) return;
    // Class PDFs go with a question of their class only.
    const classDocuments =
      fromComposer && classroom && docs.items.length > 0
        ? runClassDocuments(docs.selected(), text)
        : [];
    const sources: RunSources = {
      ...(text ? { text } : {}),
      ...(fromComposer && traySummary.attachmentIDs.length > 0
        ? { attachment_ids: traySummary.attachmentIDs }
        : {}),
      ...(fromComposer && quote ? { quote: quoteReference(quote) } : {}),
      ...(classDocuments.length > 0 ? { class_documents: classDocuments } : {}),
      ...runExtras(imageRatio),
    };
    const sendMode = override?.mode ?? mode;
    let payload: RunPayload;
    if (threadID) {
      const parent = lastAssistantID(path);
      payload = {
        action: "send",
        mode: sendMode,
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
        mode: sendMode,
        ...(newChatClassID ? { class_id: newChatClassID } : {}),
        ...sources,
      };
      setSentClassID(newChatClassID);
    }
    const sent = fromComposer
      ? submit(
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
          {
            quote,
            text: value,
            tray: tray.detach(),
            ...(imageRatio ? { image: imageRatio } : {}),
          },
        )
      : submit(
          payload,
          path.map((message) => message.id),
          noDisplay,
          { fill: text },
        );
    void sent.then((ok) => {
      // The chosen PDFs were used; a failed question keeps them.
      if (ok && classDocuments.length > 0) docs.clear();
    });
  };
  const send = () => sendQuestion(null);

  /** LAVIE-07B: a follow-up chip goes at once, or waits in the composer. */
  const followUpNow = (text: string) => {
    if (canSendNow) {
      sendQuestion({ text });
      return;
    }
    const current = valueRef.current;
    changeValue(current.trim() ? `${current.trimEnd()}\n${text}` : text);
    focusComposer();
    announce(t("lavie.followUpFilled"));
  };

  /** "🎓 Luyện lại cùng Gia sư": a tutor question now, or in the composer. */
  const practiceNow = (text: string) => {
    if (canSendNow) {
      sendQuestion({ mode: "tutor", text });
      return;
    }
    changeValue(text);
    focusComposer();
  };

  const retryPending = () => {
    if (!pending) return;
    // A new question was given back to the composer: send it from there,
    // with the same idempotency key while nothing changed.
    if (pending.payload.action === "send" && pending.fill === undefined) send();
    else
      void submit(pending.payload, pending.basePathIDs, pending.display, {
        edit: pending.edit,
        ...(pending.fill !== undefined ? { fill: pending.fill } : {}),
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
        ...runExtras(null),
      },
      pathBefore(path, message.id),
      { attachments: sources.attachments, quote: sources.quote },
      { edit: sources.restore },
    );
  };

  /**
   * LAVIE-06B: an answer with a picture is made again as a picture (at its
   * ratio, or the one given); any other answer may use Python.
   */
  const regenerateNow: LavieRegenerate = (assistantID, original, ratio) => {
    if (!threadID) return;
    const imageRatio = imageEnabled
      ? (ratio ??
        path.find((message) => message.id === assistantID)
          ?.generated_images?.[0]?.aspect_ratio ??
        null)
      : null;
    void submit(
      {
        action: "regenerate",
        mode: clampMode(original),
        parent_message_id: assistantID,
        thread_id: threadID,
        ...runExtras(imageRatio),
      },
      pathBefore(path, assistantID),
      noDisplay,
    );
  };

  /** The question an answer replied to (saved, or of the run in view). */
  const questionOf = (assistantID: string) => {
    const answer = path.find((message) => message.id === assistantID);
    if (answer) {
      const question = path.find(
        (message) => message.id === answer.parent_message_id,
      );
      return question?.role === "user" ? question.content : "";
    }
    if (runInView?.assistantMessageID === assistantID)
      return runInView.userMessage?.content ?? runInView.userText;
    return "";
  };

  /** LAVIE-06B: the question back in the composer, with 🎨 on. */
  const prepareImage = (assistantID: string, ratio: LavieImageAspectRatio) => {
    const question = questionOf(assistantID).trim();
    if (question) changeValue(question);
    setImageMode({ active: true, ratio });
    setEditRestore(null);
    focusComposer();
    announce(t("lavie.imageEditReady", { ratio }));
  };

  const imageNow = {
    confirmSuggestion: (assistantID: string) =>
      prepareImage(assistantID, imageMode.ratio),
    edit: prepareImage,
    regenerate: (assistantID: string, ratio: LavieImageAspectRatio) => {
      const answer = path.find((message) => message.id === assistantID);
      regenerateNow(assistantID, answer?.mode ?? mode, ratio);
    },
  };

  // Stable callbacks for the memoised turns; they run the latest render's
  // logic, so typing in the composer never re-renders past answers.
  const latest = useRef({
    edit: editNow,
    followUp: followUpNow,
    image: imageNow,
    practice: practiceNow,
    regenerate: regenerateNow,
    sendQuestion,
  });
  useEffect(() => {
    latest.current = {
      edit: editNow,
      followUp: followUpNow,
      image: imageNow,
      practice: practiceNow,
      regenerate: regenerateNow,
      sendQuestion,
    };
  });
  const imageActions = useMemo<LavieImageActions | null>(
    () =>
      imageEnabled
        ? {
            confirmSuggestion: (assistantID) =>
              latest.current.image.confirmSuggestion(assistantID),
            edit: (assistantID, ratio) =>
              latest.current.image.edit(assistantID, ratio),
            lockedReason: imageLockedReason,
            regenerate: (assistantID, ratio) =>
              latest.current.image.regenerate(assistantID, ratio),
          }
        : null,
    [imageEnabled, imageLockedReason],
  );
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
  const regenerate = useCallback<LavieRegenerate>(
    (assistantID, original, ratio) =>
      latest.current.regenerate(assistantID, original, ratio),
    [],
  );

  // LAVIE-07B: "🎓 Luyện lại cùng Gia sư" lands on a new chat; the tutor
  // question goes once that chat (and its class, if any) is ready, or waits
  // in the composer while a question cannot start.
  const practiceKey = practice?.key ?? null;
  const practiceReady = Boolean(practice) && !threadID && !classPending;
  const [practiceSeen, setPracticeSeen] = useState<number | null>(null);
  if (practiceReady && practiceKey !== null && practiceSeen !== practiceKey) {
    setPracticeSeen(practiceKey);
    setSelectedMode("tutor");
  }
  useEffect(() => {
    if (!practiceReady || practiceKey === null || !practice) return;
    onPracticeHandled?.(practiceKey);
    latest.current.practice(practice.text);
    // Runs once per request key; the request text is fixed with its key.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [practiceKey, practiceReady]);

  const followUpMessageID = (() => {
    const last = turns[turns.length - 1];
    return last?.type === "message" &&
      last.message.role === "assistant" &&
      last.message.status === "complete"
      ? last.message.id
      : null;
  })();
  // A primitive copy: the context only changes when the lock does.
  const learningLockTitle =
    lockedClassTitle === null ? null : `${lockedClassTitle}`;
  const learning = useMemo<LavieLearningControl>(
    () => ({
      announce,
      captureMistake: (messageID, opener) => setCapture({ messageID, opener }),
      followUp: (text) => latest.current.followUp(text),
      followUpMessageID,
      lockedReason:
        learningLockTitle === null
          ? null
          : learningLockTitle
            ? t("lavie.actionLockedExam", { class: learningLockTitle })
            : t("lavie.actionLockedExamGeneric"),
      openNotebook: onOpenNotebook,
      saved: savedMistakes,
    }),
    [
      announce,
      followUpMessageID,
      learningLockTitle,
      onOpenNotebook,
      savedMistakes,
      t,
    ],
  );
  const captureMessage = capture
    ? path.find((message) => message.id === capture.messageID)
    : undefined;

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

  const failureNotice = failure ? (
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

  const lockBanner =
    examLocked && examLock ? (
      <div className="lavie-lock" data-mode="locked">
        <p id={lockID}>
          {examLock.classTitle
            ? t("lavie.examLocked", {
                class: examLock.classTitle,
                time: formatCountdown(lockSeconds),
              })
            : t("lavie.examLockedGeneric", {
                time: formatCountdown(lockSeconds),
              })}
        </p>
      </div>
    ) : null;
  const notice =
    lockBanner || failureNotice ? (
      <>
        {lockBanner}
        {failureNotice}
      </>
    ) : null;
  const waitingIDs = [examLocked ? lockID : "", quotaWaiting ? noticeID : ""]
    .filter(Boolean)
    .join(" ");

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
    trayItems.length > 0 || quote || docs.items.length > 0 ? (
      <LavieTrayList
        items={trayItems}
        onRemove={(id) => tray.remove(id)}
        onRetry={(id) => tray.retry(id)}
      >
        <LavieClassDocChips selection={docs} />
        {quote && (
          <LavieQuoteChip
            excerpt={quote.excerpt}
            kind={quote.kind}
            onRemove={removeQuote}
          />
        )}
      </LavieTrayList>
    ) : null;

  const composerImage: LavieComposerImage | null = imageEnabled
    ? {
        active: imageActive,
        lockedReason: imageLockedReason,
        onRatioChange: (ratio) =>
          setImageMode((current) => ({ ...current, ratio })),
        onToggle: (active) => {
          setImageMode((current) => ({ ...current, active }));
          announce(
            active
              ? t("lavie.imageModeOn", { ratio: imageMode.ratio })
              : t("lavie.imageModeOff"),
          );
          focusComposer();
        },
        ratio: imageMode.ratio,
        remaining: imageAllowance
          ? { count: imageAllowance.remaining, limit: imageAllowance.limit }
          : null,
      }
    : null;

  const classDocsButton =
    classroom && classID ? (
      <LavieClassDocsButton
        classID={classID}
        classTitle={classTitle}
        selection={docs}
        tenantID={tenantID}
      />
    ) : null;
  // LAVIE-UI-REDESIGN-01: before the first question the class picker and the
  // class documents sit in the tray joined under the composer; in a
  // conversation the class is fixed and its documents stay in the toolbar.
  const showClassPicker =
    !threadID &&
    Boolean(onNewChatClassChange) &&
    (classes.loading ||
      (classes.failed && !classes.items) ||
      (classes.items?.length ?? 0) > 0 ||
      classMissing);
  const welcomeContext =
    showClassPicker || classDocsButton ? (
      <>
        {showClassPicker && onNewChatClassChange && (
          <LavieClassPicker
            classes={classes.items}
            failed={classes.failed}
            loading={classes.loading}
            onChange={(next) => {
              onNewChatClassChange(next);
              focusComposer();
            }}
            onRetry={classes.retry}
            value={newChatClassID}
          />
        )}
        {classDocsButton}
      </>
    ) : null;

  const composer = (variant: "welcome" | "dock") => (
    <LavieComposer
      attach={attach}
      attachments={attachments}
      context={variant === "welcome" ? welcomeContext : null}
      blockedByNotice={quotaWaiting || examLocked}
      blockedReason={blockedReason}
      busy={busyHere}
      deep={deep}
      filesBusy={traySummary.busy || docs.busy}
      hasSources={hasSources}
      image={composerImage}
      mode={mode}
      notice={notice}
      noticeID={waitingIDs || noticeID}
      onChange={changeValue}
      onModeChange={setSelectedMode}
      onSend={send}
      onStop={stop}
      solveLocked={solveLocked}
      solveLockedReason={solveBlock ? solveReason(solveBlock) : null}
      textareaRef={textarea}
      tools={variant === "dock" ? classDocsButton : null}
      value={value}
      variant={variant}
      voice={voice.composerVoice}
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
                leadingIcon={<ClipboardPen />}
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
          notice={
            !threadID && classMissing ? (
              <p className="lavie-class-picker__missing" role="status">
                {t("lavie.classMissing")}
              </p>
            ) : null
          }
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
                  threadID={threadID}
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
      <LavieLearningContext value={learning}>
        <LavieImageActionsContext value={imageActions}>
          <LavieDocumentOpenContext value={documentOpener}>
            <LavieSpeechContext value={voice.speechControl}>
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
                      <p className="lavie-drop__title">
                        {t("lavie.dropTitle")}
                      </p>
                      <p className="lavie-drop__hint">{t("lavie.dropHint")}</p>
                    </div>
                  </div>
                )}
              </section>
            </LavieSpeechContext>
            {voice.dialog}
            {pdf && classID && (
              <Suspense
                fallback={
                  <span className="visually-hidden" role="status">
                    {t("lavie.pdfLoading")}
                  </span>
                }
              >
                <LavieClassPdfDialog
                  classID={classID}
                  key={`${pdf.target.fileID}#${pdf.target.page}`}
                  classTitle={classTitle}
                  onClose={() => setPdf(null)}
                  pageCount={
                    documentItems?.find(
                      (item) => item.file_id === pdf.target.fileID,
                    )?.page_count ?? null
                  }
                  returnFocus={pdf.opener}
                  target={pdf.target}
                  tenantID={tenantID}
                />
              </Suspense>
            )}
            {capture && captureMessage && threadID && (
              <Suspense
                fallback={
                  <span className="visually-hidden" role="status">
                    {t("lavie.mistakeCaptureLoading")}
                  </span>
                }
              >
                <LavieMistakeCaptureDialog
                  answer={captureMessage.content}
                  messageID={captureMessage.id}
                  onClose={() => setCapture(null)}
                  onSaved={(mistake) => {
                    setSavedMistakes((current) =>
                      new Map(current).set(captureMessage.id, mistake),
                    );
                    announce(
                      t("lavie.mistakeSavedStrip", { topic: mistake.topic }),
                    );
                  }}
                  question={questionOf(captureMessage.id)}
                  returnFocus={capture.opener}
                  tenantID={tenantID}
                  threadID={threadID}
                />
              </Suspense>
            )}
          </LavieDocumentOpenContext>
        </LavieImageActionsContext>
      </LavieLearningContext>
    </LavieTenantContext>
  );
}
