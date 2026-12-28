import {
  APIRequestError,
  type ActiveMessage,
  type Conversation,
  type Message,
  type MessageAttachment,
  type MessageContentKind,
  type MessageReplyReference,
  type PinnedMessageItem,
  type PollEmbed,
  type PollEmbedInput,
  type Sticker,
} from "@tutorhub/api-client";
import {
  Button,
  EmptyState,
  ErrorState,
  ForbiddenState,
  IconButton,
  Menu,
  MenuContent,
  MenuItem,
  MenuTrigger,
  Skeleton,
  SkeletonGroup,
  StatusBadge,
} from "@tutorhub/ui";
import {
  AtSign,
  BarChart3,
  CalendarClock,
  Check,
  ChevronRight,
  ChevronUp,
  ClipboardList,
  Forward,
  History,
  Lock,
  MessageCircle,
  PenLine,
  RefreshCw,
  Reply,
  RotateCcw,
  Search,
  SendHorizontal,
  Star,
  Trash2,
  UserPlus,
  X,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type ClipboardEvent,
  type DragEvent,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
  type Ref,
} from "react";
import { createPortal } from "react-dom";
import { Link, useNavigate } from "react-router";
import {
  coverThemeFor,
  type ClassCoverTheme,
  useClassroomPreferences,
} from "../app/classroomPreferences";
import { foldSearchText } from "../app/conversationPreferences";
import {
  conversationViewerMarkBatchSize,
  fetchConversationAttachmentBlob,
  useAddConversationPollOption,
  useCloseConversationPoll,
  useConversationChangesSync,
  useConversationMessageContext,
  useConversationMessages,
  useConversationPins,
  useConversationPolls,
  useConversationStarredMessages,
  useDeleteConversationMessage,
  useMarkConversationReactionsRead,
  useMarkConversationRead,
  useSendConversationMessage,
  useSetConversationMessagePin,
  useUpdateClassConversationSettings,
  useUpdateConversationViewerMarks,
  useUploadConversationAttachment,
  useVoteConversationPoll,
  viewerHiddenMessageIDs,
} from "../app/conversations";
import { useI18n } from "../app/i18n";
import { useTenantCapabilities } from "../app/tenantCapabilities";
import { shouldConcealTenantScopedData } from "../app/tenantDataAccess";
import {
  ChatRichComposer,
  type ChatRichEditorHandle,
} from "../features/chat-format/ChatRichComposer";
import { ChatFormattedText } from "../features/chat-format/ChatFormattedText";
import {
  chatMarkupHasFormatting,
  chatMarkupToPlainText,
} from "../features/chat-format/chatMarkup";
import {
  ChatBoardPanel,
  type ChatBoardMemberPinSetting,
  type ChatBoardPinEntry,
  type ChatBoardPollEntry,
  type ChatBoardStarEntry,
} from "../features/chat-actions/ChatBoardPanel";
import { ChatForwardDialog } from "../features/chat-actions/ChatForwardDialog";
import {
  buildChatForwardSelection,
  chatForwardPayload,
  type ChatForwardItem,
} from "../features/chat-actions/chatForward";
import { ChatMessageDetailsDialog } from "../features/chat-actions/ChatMessageDetailsDialog";
import { ChatMessageMoreMenu } from "../features/chat-actions/ChatMessageMoreMenu";
import { LAVIE_PATH } from "../features/lavie/lavieAccess";
import {
  LAVIE_QUOTE_STATE_KEY,
  lavieQuoteBody,
  lavieQuoteKind,
  stageLavieQuote,
} from "../features/lavie/lavieQuoteHandoff";
import { ChatReactionDetailsDialog } from "../features/chat-actions/ChatReactionDetailsDialog";
import { ChatMultiSelectBar } from "../features/chat-actions/ChatMultiSelectBar";
import {
  ChatPinnedBanner,
  type ChatPinnedEntry,
} from "../features/chat-actions/ChatPinnedBanner";
import {
  ChatLegacyPollCard,
  ChatPollCard,
} from "../features/chat-actions/ChatPollCard";
import {
  ChatPollDialog,
  type ChatPollInitialDraft,
} from "../features/chat-actions/ChatPollDialog";
import { ChatPollVotersDialog } from "../features/chat-actions/ChatPollVotersDialog";
import {
  ChatReactionBadge,
  ChatReactionBar,
} from "../features/chat-actions/ChatReactionBar";
import {
  ChatScrollLatestButton,
  ChatUnseenReactionsButton,
} from "../features/chat-actions/ChatScrollLatestButton";
import {
  chatPollCopyText,
  chatPollLabels,
  chatPollSummary,
  chatServerPollCopyText,
  parseChatPoll,
  type ChatPoll,
} from "../features/chat-actions/chatPoll";
import {
  chatReactionCapReached,
  chatReactionLabelKeys,
  chatReactionSummary,
  type ChatReactionKey,
} from "../features/chat-actions/chatReactions";
import { useChatReactionSync } from "../features/chat-actions/chatReactionSync";
import {
  centeredScrollTop,
  isReplySurfaceJump,
} from "../features/chat-actions/chatJump";
import {
  messageRemovalKind,
  readUnseenReactions,
  unseenReactionsSignature,
} from "../features/chat-actions/chatSync";
import { ChatExpressionPicker } from "../features/media/ChatExpressionPicker";
import {
  CHAT_FILE_ACCEPT,
  CHAT_MAX_ATTACHMENTS,
  chatMentionNames,
  chatStickerLabel,
  checkChatFile,
  createClientID,
  formatAttachmentSize,
  jumboEmojiClusterCount,
  prepareChatImage,
  splitChatMentions,
  type ChatAttachmentKind,
} from "../features/media/classroomChatMedia";
import { ConversationAvatar, PersonAvatar } from "./ConversationAvatar";
import { IdCardIcon } from "./ConversationToolIcons";
import { ClassroomIcon } from "./SidebarNavIcons";
import {
  contentKindExcerpt,
  contentKindPlaceholderKey,
  findLegacyQuoteOriginal,
  parseMessageQuote,
  quoteExcerpt,
  replyQuoteView,
  type LegacyQuoteCandidate,
  type ParsedQuotedMessage,
  type ReplyQuoteView,
  type ReplyTarget,
} from "./ConversationQuote";
import {
  ComposerCaptureMenu,
  ComposerFileMenu,
} from "./conversation-composer/ComposerToolMenus";
import { isScreenCaptureSupported } from "./conversation-composer/screenCapture";
import { ScreenshotEditor } from "./conversation-composer/ScreenshotEditor";
import {
  useCaptureShortcut,
  useScreenshotFlow,
} from "./conversation-composer/useScreenshotFlow";
import {
  ContactCardDialog,
  InstantClassDialog,
} from "./conversation-composer/ComposerCardDialogs";
import {
  cardPreviewText,
  createInstantClassSpace,
  embedSearchText,
  type MessageEmbedInput,
} from "./conversation-composer/composerCards";
import { LavieMessageShareCard } from "./conversation-composer/LavieMessageShareCard";
import { MessageEmbedCard } from "./conversation-composer/MessageEmbedCard";
import { FileTypeIcon } from "./FileTypeIcon";

export { ConversationAvatar, PersonAvatar };

const maximumMessageCharacters = 4000;
const maximumMessageBytes = 16 * 1024;
const composerMaxHeight = 160;
/** Consecutive messages of one author within this window share one header. */
const GROUP_WINDOW_MS = 5 * 60 * 1000;

type Translate = ReturnType<typeof useI18n>["t"];

interface PendingMessage {
  attachmentKey: string;
  clientMessageID: string;
  content: string;
  /** MSG-SYNC-01: the reply target is part of the idempotent request. */
  replyToID: string | null;
}

interface StagedAttachment {
  attachment?: MessageAttachment;
  clientAttachmentID: string;
  file: File;
  kind: ChatAttachmentKind;
  localID: string;
  mediaType: string;
  name: string;
  size: number;
  status: "uploading" | "ready" | "error";
}

interface MessageRow {
  /** The next message continues this one's group. */
  continued: boolean;
  dayLabel: string | null;
  grouped: boolean;
  message: Message;
  parsed: ParsedQuotedMessage | null;
  /**
   * MSG-SYNC-03: a `::: poll` text sent before polls were server state; it
   * renders read-only. A server poll is `message.poll` instead.
   */
  legacyPoll: ChatPoll | null;
}

function cx(...values: (string | false | null | undefined)[]) {
  return values.filter(Boolean).join(" ");
}

function prefersReducedMotion() {
  return (
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/** How often the 24-hour recall rule re-evaluates while a thread is open. */
const REMOVAL_CLOCK_MS = 60_000;

/**
 * MSG-INFO-PANEL-01: what the conversation info panel may ask the open
 * thread to do ("Search", "Show in chat").
 */
export interface ConversationThreadControls {
  openSearch: () => void;
  showMessage: (messageID: string) => void;
}

export function ConversationMessages({
  actorID,
  canPostMessages,
  conversation,
  conversationID,
  formatter,
  hiddenThroughSequence = 0,
  readOnlyNotice,
  tenantID,
  threadControls,
  toolbarTarget,
}: {
  actorID: string;
  canPostMessages: boolean;
  /** The loaded conversation projection (kind, links, permissions). */
  conversation?: Conversation;
  conversationID: string;
  formatter: Intl.DateTimeFormat;
  /**
   * MSG-TEAMS-CODE-ZALO-MENU-01: Zalo's "Xóa cuộc trò chuyện" watermark —
   * messages up to this sequence were deleted on the viewer's side.
   */
  hiddenThroughSequence?: number;
  /** Shown in place of the composer while the conversation is read-only. */
  readOnlyNotice?: string;
  tenantID: string;
  /** MSG-INFO-PANEL-01: handle for the info panel's thread actions. */
  threadControls?: Ref<ConversationThreadControls>;
  /** Header slot for the thread tools; rendered inline when absent. */
  toolbarTarget?: HTMLElement | null;
}) {
  const { language, t } = useI18n();
  const messages = useConversationMessages(tenantID, conversationID);
  const markRead = useMarkConversationRead(tenantID, conversationID);
  const sendMessage = useSendConversationMessage(tenantID, conversationID);
  // MSG-STICKER-03: stickers use their own mutation so the typed draft and
  // its send/error state are never touched by a sticker.
  const stickerSend = useSendConversationMessage(tenantID, conversationID);
  const deleteMessage = useDeleteConversationMessage(tenantID, conversationID);
  // MSG-ACTIONS-ZALO-01: polls use their own mutation so the typed draft and
  // its send state are never touched by a poll.
  const pollSend = useSendConversationMessage(tenantID, conversationID);
  // MSG-SYNC-03 (ADR-0048 v2 §4): shared pins and server polls.
  const setPin = useSetConversationMessagePin(tenantID, conversationID);
  const votePoll = useVoteConversationPoll(tenantID, conversationID);
  const addPollOption = useAddConversationPollOption(tenantID, conversationID);
  const closePoll = useCloseConversationPoll(tenantID, conversationID);
  // MSG-SYNC-05B (ADR-0048 v2 §6): the class "students may pin" switch and
  // the author's "someone reacted to your message" acknowledgement.
  const classSettings = useUpdateClassConversationSettings(
    tenantID,
    conversationID,
  );
  const markReactionsRead = useMarkConversationReactionsRead(
    tenantID,
    conversationID,
  );
  // MSG-SYNC-04 (ADR-0048 v2 §5): stars and "delete for me" are the
  // viewer's own server-synced marks, shared by every device of the viewer.
  const viewerMarks = useUpdateConversationViewerMarks(
    tenantID,
    conversationID,
  );
  const uploadAttachment = useUploadConversationAttachment(
    tenantID,
    conversationID,
  );
  const classroomPreferences = useClassroomPreferences(
    tenantID || undefined,
    actorID || undefined,
  );
  const [draft, setDraft] = useState("");
  const [validationError, setValidationError] = useState<string | null>(null);
  const [sentFeedback, setSentFeedback] = useState(false);
  const [replyTarget, setReplyTarget] = useState<ReplyTarget | null>(null);
  const [confirmDeleteID, setConfirmDeleteID] = useState<string | null>(null);
  const [rowError, setRowError] = useState<{
    messageID: string;
    text: string;
  } | null>(null);
  const [actionFeedback, setActionFeedback] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);
  // MSG-SYNC-02: taps are batched per message (300 ms, at most 1 s) and
  // synced as idempotent deltas; a failure falls back to the server state.
  const reactionSync = useChatReactionSync(tenantID, conversationID, {
    onCapped: () => setActionFeedback(t("chatActions.reactionCapReached")),
    onError: (_messageID, error) => {
      const code =
        error instanceof APIRequestError ? error.problem?.code : undefined;
      setActionError(
        t(
          error instanceof APIRequestError && error.status === 429
            ? "chatActions.reactionRateLimited"
            : code === "message_deleted" || code === "message_not_found"
              ? "chatActions.reactionUnavailable"
              : code === "conversation_read_only"
                ? "chatActions.reactionReadOnly"
                : "chatActions.reactionFailed",
        ),
      );
    },
  });
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [staged, setStaged] = useState<StagedAttachment[]>([]);
  const pendingMessage = useRef<PendingMessage | null>(null);
  const lastReadAttempt = useRef<string | null>(null);
  const focusComposerAfterSuccess = useRef(false);
  const composer = useRef<HTMLTextAreaElement>(null);
  const composerCard = useRef<HTMLFormElement>(null);
  // MSG-RICH-COMPOSE-01: "Format text" swaps the textarea for the rich
  // editor. The editor stays while its draft carries formatting, even with
  // the toolbar hidden (Zoom), and the draft is always chat markup.
  const [formatOpen, setFormatOpen] = useState(false);
  const [richMode, setRichMode] = useState(false);
  const richEditor = useRef<ChatRichEditorHandle>(null);
  const richField = useRef<HTMLDivElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const oldestMessage = useRef<HTMLLIElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const searchToggle = useRef<HTMLButtonElement>(null);
  const stickToBottom = useRef(true);
  const selection = useRef<{ end: number; start: number } | null>(null);
  const restoreFocus = useRef<HTMLElement | null>(null);
  const mentionInserted = useRef(false);
  const dragDepth = useRef(0);
  const [dragging, setDragging] = useState(false);
  const [captureSupported] = useState(() => isScreenCaptureSupported());

  // MSG-SYNC-01: moderators remove other members' messages and recall their
  // own without the 24-hour window; older servers only send the room flag.
  const canModerate = Boolean(
    conversation?.viewer_access.can_moderate_messages ??
    conversation?.viewer_access.can_moderate_chat,
  );
  const [removalClock, setRemovalClock] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(
      () => setRemovalClock(Date.now()),
      REMOVAL_CLOCK_MS,
    );
    return () => window.clearInterval(timer);
  }, []);
  const canUpload =
    canPostMessages &&
    conversation?.viewer_access.can_upload_attachments === true;
  // MSG-SYNC-02 (D7): reacting follows the write gate but stays allowed
  // while a room host pauses participant chat; older servers send no flag.
  const canReact =
    conversation?.viewer_access.can_react_messages ?? canPostMessages;
  // MSG-SYNC-03 (D5): pins are for everyone, so only members who may pin
  // see Pin / Unpin; older servers fall back to the D5 rule.
  const canPinMessages = Boolean(
    conversation?.viewer_access.can_pin_messages ??
    (conversation?.kind === "direct" ? canPostMessages : canModerate),
  );
  // MSG-SYNC-03 (D3/D4): every poster in class and room chats, never 1-1.
  const isDirect = conversation?.kind === "direct";
  const canCreatePolls =
    canPostMessages &&
    !isDirect &&
    conversation?.viewer_access.can_create_polls !== false;
  const classID =
    conversation?.kind === "class" ? conversation.class_id : undefined;
  const recentScope = useMemo(
    () => (tenantID && actorID ? { actorID, tenantID } : null),
    [actorID, tenantID],
  );

  const focusComposer = useCallback(() => {
    if (richMode) {
      richEditor.current?.focus();
    } else {
      composer.current?.focus();
    }
  }, [richMode]);

  useEffect(() => {
    if (!sendMessage.isPending && focusComposerAfterSuccess.current) {
      focusComposerAfterSuccess.current = false;
      focusComposer();
    }
  }, [focusComposer, sendMessage.isPending]);

  const items = useMemo(() => {
    const byID = new Map<string, Message>();
    for (const page of messages.data?.pages ?? []) {
      for (const item of page.items) {
        byID.set(item.id, item);
      }
    }
    return [...byID.values()].sort(
      (left, right) => left.sequence - right.sequence,
    );
  }, [messages.data?.pages]);
  // MSG-SYNC-01: a jump to a message outside the loaded pages opens a
  // bounded context window around it until the reader returns to the latest.
  const [contextTarget, setContextTarget] = useState<{
    conversationID: string;
    messageID: string;
  } | null>(null);
  const contextTargetID =
    contextTarget?.conversationID === conversationID
      ? contextTarget.messageID
      : null;
  const contextMode = contextTargetID !== null;
  const messageContext = useConversationMessageContext(
    tenantID,
    conversationID,
    contextTargetID,
  );
  const contextItems = useMemo(() => {
    if (!contextTargetID || !messageContext.data) return null;
    const byID = new Map<string, Message>();
    for (const item of messageContext.data.items) byID.set(item.id, item);
    return [...byID.values()].sort(
      (left, right) => left.sequence - right.sequence,
    );
  }, [contextTargetID, messageContext.data]);
  const listItems = contextItems ?? items;
  // MSG-SYNC-04: messages the viewer deleted for themselves never reach
  // these pages (the server leaves them out and the cache drops them at
  // once), so the thread, its search and the Board show every loaded item.
  // MSG-TEAMS-CODE-ZALO-MENU-01: a deleted history (Zalo) stays hidden up to
  // its watermark; only newer messages show.
  const visibleItems = useMemo(
    () =>
      hiddenThroughSequence > 0
        ? listItems.filter((item) => item.sequence > hiddenThroughSequence)
        : listItems,
    [hiddenThroughSequence, listItems],
  );
  // Older pages hold only deleted history once the watermark is reached.
  const historyCleared =
    hiddenThroughSequence > 0 &&
    items.some((item) => item.sequence <= hiddenThroughSequence);
  // MSG-SYNC-01 (ADR-0048 v2 §2): shared changes (sends, edits, recalls,
  // moderation) reach an open thread without a manual refresh.
  useConversationChangesSync(tenantID, conversationID, {
    enabled: messages.isSuccess,
  });

  const newestPage = messages.data?.pages[0];
  const newestMessage = newestPage?.items.reduce<Message | undefined>(
    (newest, item) =>
      !newest || item.sequence > newest.sequence ? item : newest,
    undefined,
  );
  const unreadCount = newestPage?.unread_count ?? 0;
  const unreadCountCapped = newestPage?.unread_count_capped ?? false;
  // MSG-SYNC-05B (D10): reactions from others on the viewer's own messages;
  // never part of unread_count and never moving the conversation. The
  // newest page is fresher than the projection it was opened with.
  const unseenReactions = readUnseenReactions(newestPage) ??
    readUnseenReactions(conversation) ?? { count: 0 };
  const unseenReactionCount = unseenReactions.count;
  const unseenReactionMessageID = unseenReactions.messageID;
  const unseenSignature = unseenReactionsSignature(unseenReactions);
  const unseenAckKey = unseenSignature
    ? `${conversationID}|${unseenSignature}`
    : null;
  // MSG-SYNC-05C (Zalo): reading an open conversation on a visible tab
  // acknowledges the reactions on the viewer's messages, so the list line
  // and the in-thread pill disappear at once. Each wave of reactions is
  // sent once; a failure is remembered so it never loops, and only then
  // the pill stays as a manual retry.
  const reactionAckInFlight = useRef<string | null>(null);
  const [reactionAckFailed, setReactionAckFailed] = useState<string | null>(
    null,
  );
  const { isPending: reactionsReadPending, mutate: mutateReactionsRead } =
    markReactionsRead;
  const acknowledgeVisibleReactions = useCallback(() => {
    if (
      document.visibilityState !== "visible" ||
      !messages.isSuccess ||
      !unseenAckKey ||
      reactionsReadPending ||
      reactionAckInFlight.current !== null ||
      reactionAckFailed === unseenAckKey
    ) {
      return;
    }
    const attempt = unseenAckKey;
    reactionAckInFlight.current = attempt;
    mutateReactionsRead(undefined, {
      onError: () => setReactionAckFailed(attempt),
      onSettled: () => {
        reactionAckInFlight.current = null;
      },
    });
  }, [
    messages.isSuccess,
    mutateReactionsRead,
    reactionAckFailed,
    reactionsReadPending,
    unseenAckKey,
  ]);

  // A settled acknowledgement (or one whose callbacks never ran) frees the
  // next wave; declared first so it runs before the effect below.
  useEffect(() => {
    if (!reactionsReadPending) reactionAckInFlight.current = null;
  }, [reactionsReadPending]);

  useEffect(() => {
    acknowledgeVisibleReactions();
    const handleVisibilityChange = () => acknowledgeVisibleReactions();
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () =>
      document.removeEventListener("visibilitychange", handleVisibilityChange);
  }, [acknowledgeVisibleReactions]);

  const markNewestRead = useCallback(() => {
    if (
      document.visibilityState !== "visible" ||
      !messages.isSuccess ||
      unreadCount === 0 ||
      !newestMessage ||
      markRead.isPending ||
      lastReadAttempt.current === newestMessage.id
    ) {
      return;
    }
    lastReadAttempt.current = newestMessage.id;
    markRead.mutate(newestMessage.id);
  }, [markRead, messages.isSuccess, newestMessage, unreadCount]);

  useEffect(() => {
    markNewestRead();
    const handleVisibilityChange = () => markNewestRead();
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () =>
      document.removeEventListener("visibilitychange", handleVisibilityChange);
  }, [markNewestRead]);

  const timeZone = formatter.resolvedOptions().timeZone;
  const locale = language === "vi" ? "vi-VN" : "en-US";
  const timeFormatter = useMemo(
    () =>
      new Intl.DateTimeFormat(locale, {
        hour: "2-digit",
        minute: "2-digit",
        timeZone,
      }),
    [locale, timeZone],
  );
  const rows = useMemo(
    () => buildMessageRows(visibleItems, { language, locale, t, timeZone }),
    [visibleItems, language, locale, t, timeZone],
  );
  const pollPrefix = t("chatActions.pollPrefix");

  const foldedSearch = foldSearchText(searchQuery);
  const searching = searchOpen && foldedSearch.length > 0;
  const matchingIDs = useMemo(() => {
    if (!searching) {
      return null;
    }
    const matches = new Set<string>();
    for (const row of rows) {
      if (row.message.state !== "active") {
        continue;
      }
      const serverPoll = row.message.poll;
      const haystack = foldSearchText(
        [
          row.message.author.display_name,
          chatMarkupToPlainText(row.message.content, { pollPrefix }),
          ...(serverPoll ? [chatPollSummary(serverPoll, pollPrefix)] : []),
          ...(serverPoll
            ? chatPollLabels(serverPoll)
            : (row.legacyPoll?.options ?? [])),
          ...(row.message.attachments ?? []).map(
            (attachment) => attachment.display_name,
          ),
          embedSearchText(row.message.embed),
        ].join(" "),
      );
      if (haystack.includes(foldedSearch)) {
        matches.add(row.message.id);
      }
    }
    return matches;
  }, [foldedSearch, pollPrefix, rows, searching]);

  const newestID = items[items.length - 1]?.id;
  useLayoutEffect(() => {
    const element = scroller.current;
    // MSG-SYNC-01: leaving a context window lands on the live tail again.
    if (!newestID || !element || !stickToBottom.current || contextMode) {
      return;
    }
    element.scrollTop = element.scrollHeight;
  }, [contextMode, newestID]);

  useLayoutEffect(() => {
    const element = composer.current;
    if (!element) {
      return;
    }
    element.style.height = "auto";
    if (element.scrollHeight > 0) {
      element.style.height = `${Math.min(element.scrollHeight, composerMaxHeight)}px`;
    } else {
      element.style.removeProperty("height");
    }
  }, [draft]);

  // MSG-MENTION-BLUE-01: every member name that can appear after "@".
  const mentionNames = useMemo(
    () =>
      chatMentionNames([
        ...(conversation?.participants ?? []).map(
          (participant) => participant.display_name,
        ),
        ...items.map((item) => item.author.display_name),
      ]),
    [conversation?.participants, items],
  );
  const composerPieces = useMemo(
    () => splitChatMentions(draft, mentionNames),
    [draft, mentionNames],
  );
  const draftHasMention = composerPieces.some(
    (piece) => piece.kind === "mention",
  );
  const mentionMirror = useRef<HTMLDivElement>(null);
  const syncMentionMirror = () => {
    if (mentionMirror.current && composer.current) {
      mentionMirror.current.scrollTop = composer.current.scrollTop;
    }
  };
  useLayoutEffect(() => {
    if (mentionMirror.current && composer.current) {
      mentionMirror.current.scrollTop = composer.current.scrollTop;
    }
  }, [draft, draftHasMention]);

  const mentionCandidates = useMemo(() => {
    const byID = new Map<string, { avatarURL?: string | null; name: string }>();
    for (const participant of conversation?.participants ?? []) {
      if (participant.user_id !== actorID) {
        byID.set(participant.user_id, {
          avatarURL: participant.avatar_url,
          name: participant.display_name,
        });
      }
    }
    for (const message of items) {
      if (message.author.user_id !== actorID) {
        const previous = byID.get(message.author.user_id);
        byID.set(message.author.user_id, {
          avatarURL: message.author.avatar_url ?? previous?.avatarURL,
          name: message.author.display_name,
        });
      }
    }
    return [...byID.entries()]
      .map(([userID, entry]) => ({
        avatarURL: entry.avatarURL,
        name: entry.name,
        userID,
      }))
      .sort((left, right) => left.name.localeCompare(right.name, locale));
  }, [actorID, conversation?.participants, items, locale]);

  const actorAvatarURL = useMemo(() => {
    for (const participant of conversation?.participants ?? []) {
      if (participant.user_id === actorID && participant.avatar_url) {
        return participant.avatar_url;
      }
    }
    for (const message of items) {
      if (message.author.user_id === actorID && message.author.avatar_url) {
        return message.author.avatar_url;
      }
    }
    return undefined;
  }, [actorID, conversation?.participants, items]);

  const rememberSelection = () => {
    const element = composer.current;
    if (element) {
      selection.current = {
        end: element.selectionEnd,
        start: element.selectionStart,
      };
    }
  };

  const insertIntoDraft = (text: string, focus: boolean) => {
    if (richMode) {
      richEditor.current?.insertText(text, { focus });
      return;
    }
    const element = composer.current;
    const start = Math.min(
      selection.current?.start ?? draft.length,
      draft.length,
    );
    const end = Math.min(
      Math.max(selection.current?.end ?? start, start),
      draft.length,
    );
    const next = `${draft.slice(0, start)}${text}${draft.slice(end)}`;
    const caret = start + text.length;
    selection.current = { end: caret, start: caret };
    setDraft(next);
    setValidationError(null);
    setSentFeedback(false);
    if (sendMessage.isError) {
      sendMessage.reset();
    }
    window.requestAnimationFrame(() => {
      if (!element) {
        return;
      }
      if (focus) {
        element.focus();
      }
      element.setSelectionRange(caret, caret);
    });
  };

  const updateStaged = (
    change: (current: StagedAttachment[]) => StagedAttachment[],
  ) => setStaged(change);

  const uploadStaged = async (item: StagedAttachment) => {
    try {
      let input: Parameters<typeof uploadAttachment.mutateAsync>[0] = {
        clientAttachmentID: item.clientAttachmentID,
        file: item.file,
        fileName: item.name,
      };
      if (item.kind === "image") {
        const prepared = await prepareChatImage(item.file, item.mediaType);
        input = {
          clientAttachmentID: item.clientAttachmentID,
          file: prepared.blob,
          fileName: prepared.fileName,
          heightPx: prepared.height,
          widthPx: prepared.width,
        };
      }
      const attachment = await uploadAttachment.mutateAsync(input);
      updateStaged((current) =>
        current.map((entry) =>
          entry.localID === item.localID
            ? { ...entry, attachment, status: "ready" }
            : entry,
        ),
      );
    } catch {
      updateStaged((current) =>
        current.map((entry) =>
          entry.localID === item.localID
            ? { ...entry, status: "error" }
            : entry,
        ),
      );
    }
  };

  const addFiles = (files: readonly File[]) => {
    if (!canUpload || files.length === 0) {
      return;
    }
    const capacity = CHAT_MAX_ATTACHMENTS - staged.length;
    const accepted: StagedAttachment[] = [];
    let problem: string | null = null;
    for (const file of files) {
      const check = checkChatFile(file);
      const name = file.name || "file";
      if (!check.ok) {
        problem = t(
          check.problem === "size"
            ? "conversations.attachSizeRejected"
            : "conversations.attachTypeRejected",
          { name },
        );
        continue;
      }
      if (accepted.length >= capacity) {
        problem = t("conversations.attachTooMany", {
          count: CHAT_MAX_ATTACHMENTS,
        });
        break;
      }
      accepted.push({
        clientAttachmentID: createClientID(),
        file,
        kind: check.kind,
        localID: createClientID(),
        mediaType: check.mediaType,
        name,
        size: file.size,
        status: "uploading",
      });
    }
    setValidationError(problem);
    if (accepted.length === 0) {
      return;
    }
    updateStaged((current) => [...current, ...accepted]);
    for (const item of accepted) {
      void uploadStaged(item);
    }
  };

  const onPickFiles = (event: ChangeEvent<HTMLInputElement>) => {
    addFiles([...(event.target.files ?? [])]);
    event.target.value = "";
  };

  // MSG-COMPOSER-TOOLS-01: Ctrl+V and drag-and-drop reuse the staged path.
  const onComposerPaste = (event: ClipboardEvent<HTMLTextAreaElement>) => {
    const files = Array.from(event.clipboardData.files);
    if (files.length === 0 || !canUpload) return;
    if (!event.clipboardData.getData("text/plain")) event.preventDefault();
    addFiles(files);
  };
  const hasDraggedFiles = (event: DragEvent) =>
    Array.from(event.dataTransfer.types).includes("Files");
  const onDragEnter = (event: DragEvent<HTMLElement>) => {
    if (!canUpload || !hasDraggedFiles(event)) return;
    event.preventDefault();
    dragDepth.current += 1;
    setDragging(true);
  };
  const onDragOver = (event: DragEvent<HTMLElement>) => {
    if (!canUpload || !hasDraggedFiles(event)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
  };
  const onDragLeave = () => {
    if (!dragging) return;
    dragDepth.current = Math.max(0, dragDepth.current - 1);
    if (dragDepth.current === 0) setDragging(false);
  };
  const onDrop = (event: DragEvent<HTMLElement>) => {
    if (!canUpload || !hasDraggedFiles(event)) return;
    event.preventDefault();
    dragDepth.current = 0;
    setDragging(false);
    addFiles(Array.from(event.dataTransfer.files));
  };

  const attachmentsFull = staged.length >= CHAT_MAX_ATTACHMENTS;
  const fullReason = attachmentsFull
    ? t("conversations.attachTooMany", { count: CHAT_MAX_ATTACHMENTS })
    : null;
  // Mirrors when the composer itself is rendered (see `initialError`).
  const composerHidden =
    messages.isPending ||
    (messages.isError &&
      (items.length === 0 || shouldConcealTenantScopedData(messages.error)));
  const canCapture =
    canUpload && captureSupported && !composerHidden && !sendMessage.isPending;
  const screenshot = useScreenshotFlow({
    onCancelled: () =>
      setActionFeedback(t("conversations.screenshotCancelled")),
    onFile: (file) => addFiles([file]),
  });
  useCaptureShortcut(canCapture && !attachmentsFull, () =>
    screenshot.start("screen"),
  );

  // MSG-COMPOSER-TOOLS-01: server-authored cards (contact, instant class).
  const capabilities = useTenantCapabilities(tenantID || undefined);
  // LAVIE-02B: "✨ Hỏi Lavie AI" only while the tenant has Lavie on.
  const lavieOn =
    !capabilities.isError &&
    capabilities.data?.features.lavie_ai?.enabled === true;
  const navigate = useNavigate();
  const askLavie = (message: ActiveMessage, body: string) => {
    const kind = lavieQuoteKind(message.content);
    const nonce = stageLavieQuote({
      conversationID,
      excerpt:
        kind === "code"
          ? lavieQuoteBody(message.content)
          : chatMarkupToPlainText(body, { pollPrefix }),
      kind,
      messageID: message.id,
    });
    navigate(LAVIE_PATH, { state: { [LAVIE_QUOTE_STATE_KEY]: nonce } });
  };
  const [cardDialog, setCardDialog] = useState<"contact" | "class" | null>(
    null,
  );
  const [cardNotice, setCardNotice] = useState<string | null>(null);
  // Stable keys per attempt so a retry replays instead of duplicating.
  const cardAttempt = useRef<{
    clientMessageID: string;
    idempotencyKey: string;
    payload: string;
  } | null>(null);
  const canShareInstantClass =
    canPostMessages &&
    (conversation?.kind === "direct" || conversation?.kind === "class") &&
    capabilities.data?.features.instant_study_rooms?.enabled === true &&
    capabilities.data?.features.classroom_media_rooms?.enabled === true;
  const attemptKeys = (payload: string) => {
    if (cardAttempt.current?.payload !== payload) {
      cardAttempt.current = {
        clientMessageID: crypto.randomUUID(),
        idempotencyKey: `instant-class-${crypto.randomUUID()}`,
        payload,
      };
    }
    return cardAttempt.current;
  };
  const [stickerFailure, setStickerFailure] = useState<{
    clientMessageID: string;
    sticker: Sticker;
  } | null>(null);
  const sendSticker = (
    sticker: Sticker,
    clientMessageID: string = crypto.randomUUID(),
  ) => {
    const label = chatStickerLabel(sticker.labels, language);
    setStickerFailure(null);
    stickToBottom.current = true;
    stickerSend.mutate(
      {
        client_message_id: clientMessageID,
        content: "",
        embed: { kind: "sticker", sticker_id: sticker.id },
      },
      {
        onError: () => setStickerFailure({ clientMessageID, sticker }),
        onSuccess: () =>
          setActionFeedback(t("conversations.stickerSent", { label })),
      },
    );
  };
  const sendCard = async (
    embed: MessageEmbedInput,
    keys: { clientMessageID: string },
  ) => {
    stickToBottom.current = true;
    await sendMessage.mutateAsync({
      client_message_id: keys.clientMessageID,
      content: "",
      embed,
    });
    cardAttempt.current = null;
  };
  const openCardDialog = (kind: "contact" | "class") => {
    cardAttempt.current = null;
    setCardNotice(null);
    setCardDialog(kind);
  };
  const sendContactCard = async (userID: string) => {
    const keys = attemptKeys(`contact:${userID}`);
    await sendCard({ kind: "contact_card", user_id: userID }, keys);
    setCardDialog(null);
  };
  const createInstantClass = async (input: {
    durationMinutes: number;
    title: string;
  }) => {
    const keys = attemptKeys(`class:${input.durationMinutes}:${input.title}`);
    const space = await createInstantClassSpace(tenantID, {
      durationMinutes: input.durationMinutes,
      idempotencyKey: keys.idempotencyKey,
      title: input.title,
    });
    await sendCard({ kind: "instant_class", media_space_id: space.id }, keys);
    setCardDialog(null);
    setCardNotice(t("conversations.instantClassCreated"));
  };

  const readyAttachmentIDs = staged.flatMap((item) =>
    item.status === "ready" && item.attachment ? [item.attachment.id] : [],
  );
  const uploading = staged.some((item) => item.status === "uploading");

  const submitMessage = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (sendMessage.isPending) {
      return;
    }
    const body = normalizeDraft(draft);
    if (uploading) {
      setValidationError(t("conversations.attachWaiting"));
      return;
    }
    if (!body && readyAttachmentIDs.length === 0) {
      setValidationError(t("conversations.messageRequired"));
      return;
    }
    // MSG-SYNC-01: replies reference the original by ID; the content never
    // repeats a `> Name:` quote (it would outlive a recall).
    const content = body;
    const replyToID = replyTarget?.messageID ?? null;
    if (
      [...content].length > maximumMessageCharacters ||
      new TextEncoder().encode(content).length > maximumMessageBytes
    ) {
      setValidationError(t("conversations.messageTooLong"));
      return;
    }

    setValidationError(null);
    setSentFeedback(false);
    const attachmentKey = readyAttachmentIDs.join(",");
    const existing = pendingMessage.current;
    const request =
      existing?.content === content &&
      existing.attachmentKey === attachmentKey &&
      existing.replyToID === replyToID
        ? existing
        : {
            attachmentKey,
            clientMessageID: crypto.randomUUID(),
            content,
            replyToID,
          };
    pendingMessage.current = request;
    stickToBottom.current = true;
    // MSG-SYNC-01: a sent message shows on the live tail, not in a window.
    setContextTarget(null);
    sendMessage.mutate(
      {
        client_message_id: request.clientMessageID,
        content: request.content,
        ...(readyAttachmentIDs.length > 0
          ? { attachment_ids: readyAttachmentIDs }
          : {}),
        ...(request.replyToID
          ? { reply_to_message_id: request.replyToID }
          : {}),
      },
      {
        onSuccess: () => {
          pendingMessage.current = null;
          setDraft("");
          richEditor.current?.clear();
          if (!formatOpen) setRichMode(false);
          selection.current = null;
          setReplyTarget(null);
          setStaged([]);
          setEmojiOpen(false);
          setSentFeedback(true);
          focusComposerAfterSuccess.current = true;
        },
      },
    );
  };

  const handleComposerKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      event.currentTarget.form?.requestSubmit();
      return;
    }
    if (event.key === "Escape" && replyTarget) {
      event.preventDefault();
      setReplyTarget(null);
    }
  };

  const updateDraft = (value: string) => {
    setDraft(value);
    setValidationError(null);
    setSentFeedback(false);
    if (sendMessage.isError) {
      sendMessage.reset();
    }
  };

  const toggleFormatting = () => {
    if (!richMode) {
      setRichMode(true);
      setFormatOpen(true);
      window.requestAnimationFrame(() =>
        richEditor.current?.focus({ atEnd: true }),
      );
      return;
    }
    if (!formatOpen) {
      setFormatOpen(true);
      window.requestAnimationFrame(() => richEditor.current?.focus());
      return;
    }
    setFormatOpen(false);
    if (chatMarkupHasFormatting(draft)) {
      window.requestAnimationFrame(() => richEditor.current?.focus());
      return;
    }
    // Nothing formatted: back to the plain textarea, caret at the end.
    setRichMode(false);
    selection.current = { end: draft.length, start: draft.length };
    window.requestAnimationFrame(() => {
      const element = composer.current;
      element?.focus();
      element?.setSelectionRange(draft.length, draft.length);
    });
  };

  const loadOlderMessages = async () => {
    const result = await messages.fetchNextPage();
    if (!result.isError && !result.hasNextPage) {
      window.requestAnimationFrame(() => oldestMessage.current?.focus());
    }
  };

  const focusLater = (element: HTMLElement | null) => {
    window.requestAnimationFrame(() => element?.focus());
  };

  const startReply = (message: ActiveMessage) => {
    const excerpt =
      quoteExcerpt(
        message.poll
          ? chatPollSummary(message.poll, pollPrefix)
          : chatMarkupToPlainText(parseMessageQuote(message).body, {
              pollPrefix,
            }),
      ) ||
      message.attachments?.map((item) => item.display_name).join(", ") ||
      cardPreviewText(message.embed, t, language) ||
      t("conversations.attachmentPreview");
    setReplyTarget({
      authorName: message.author.display_name,
      excerpt,
      messageID: message.id,
    });
    focusLater(richMode ? richField.current : composer.current);
  };

  const copyMessage = async (text: string) => {
    setActionError(null);
    setActionFeedback("");
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error("clipboard unavailable");
      }
      await navigator.clipboard.writeText(text);
      setActionFeedback(t("conversations.copied"));
    } catch {
      setActionError(t("conversations.copyError"));
    }
  };

  /* MSG-FORWARD-01: "Forward" replaces in-place editing on the quick bar. */
  const [forwardID, setForwardID] = useState<string | null>(null);
  const forwardReturn = useRef<HTMLElement | null>(null);
  // MSG-SYNC-05B: a multi-select forward, frozen when Forward is pressed so
  // a delta arriving mid-send never changes what goes out.
  const [forwardBatch, setForwardBatch] = useState<{
    items: readonly ChatForwardItem[];
    skippedCount: number;
  } | null>(null);

  const startForward = (message: ActiveMessage, trigger: HTMLElement) => {
    forwardReturn.current = trigger;
    setActionError(null);
    setForwardID(message.id);
  };

  const askDelete = (message: ActiveMessage, trigger: HTMLElement) => {
    restoreFocus.current = trigger;
    setRowError(null);
    deleteMessage.reset();
    setConfirmDeleteID(message.id);
  };

  const cancelDelete = () => {
    setConfirmDeleteID(null);
    focusLater(restoreFocus.current);
  };

  /**
   * MSG-SYNC-01 (D1/D5): "recall" for the viewer's own message (24 hours,
   * moderators without a limit), "remove" for a moderator removing someone
   * else's, or null when neither is allowed.
   */
  const removalKindFor = (message: ActiveMessage) =>
    messageRemovalKind({
      canModerate,
      canPost: canPostMessages,
      createdAt: message.created_at,
      now: removalClock,
      own: message.author.user_id === actorID,
    });

  const confirmDelete = (message: ActiveMessage) => {
    const kind = removalKindFor(message);
    deleteMessage.mutate(
      { expectedVersion: message.version, messageID: message.id },
      {
        onError: (error) =>
          setRowError({
            messageID: message.id,
            text: rowMutationError(
              error,
              kind === "remove"
                ? "conversations.moderateError"
                : "conversations.recallError",
              t,
            ),
          }),
        onSuccess: () => {
          setConfirmDeleteID(null);
          if (replyTarget?.messageID === message.id) {
            setReplyTarget(null);
          }
          focusLater(
            (richMode ? richField.current : composer.current) ??
              scroller.current,
          );
        },
      },
    );
  };

  const closeSearch = () => {
    setSearchOpen(false);
    setSearchQuery("");
    focusLater(searchToggle.current);
  };

  /* ---------- MSG-ACTIONS-ZALO-01: Zalo × Telegram message actions ---------- */
  const starredSet = useMemo(
    () =>
      new Set(
        listItems.flatMap((item) =>
          item.state === "active" && item.viewer_marks?.starred
            ? [item.id]
            : [],
        ),
      ),
    [listItems],
  );
  const activeRows = useMemo(() => {
    const byID = new Map<string, { message: ActiveMessage; row: MessageRow }>();
    for (const row of rows) {
      if (row.message.state === "active") {
        byID.set(row.message.id, { message: row.message, row });
      }
    }
    return byID;
  }, [rows]);
  const [threadNotice, setThreadNotice] = useState<{
    text: string;
    undoIDs: string[];
  } | null>(null);
  const undoButton = useRef<HTMLButtonElement>(null);
  const focusUndo = useRef(false);
  // MSG-SYNC-05C: the jump flash; every jump bumps the cycle, so a second
  // click on the same reply restarts the flash and its timer at once.
  const [highlight, setHighlight] = useState<{
    cycle: number;
    messageID: string;
  } | null>(null);
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIDs, setSelectedIDs] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const [bulkRecallConfirm, setBulkRecallConfirm] = useState(false);
  const [bulkRecallPending, setBulkRecallPending] = useState(false);
  const [detailsID, setDetailsID] = useState<string | null>(null);
  const detailsReturn = useRef<HTMLElement | null>(null);
  // MSG-REACT-ZALO-02: the "who reacted" sheet behind a reaction badge.
  const [reactionsID, setReactionsID] = useState<string | null>(null);
  const reactionsReturn = useRef<HTMLElement | null>(null);
  const [boardOpen, setBoardOpen] = useState(false);
  const boardButton = useRef<HTMLButtonElement>(null);
  const [pollDialogOpen, setPollDialogOpen] = useState(false);
  // MSG-SYNC-05B (D6 follow-up): "Recreate poll" opens it pre-filled.
  const [pollDraft, setPollDraft] = useState<ChatPollInitialDraft | null>(null);
  const pollReturn = useRef<HTMLElement | null>(null);
  const pollAttempt = useRef<{
    clientMessageID: string;
    fingerprint: string;
  } | null>(null);
  // MSG-SYNC-03: the "N voted ▸" sheet of one poll, and where focus returns.
  const [voters, setVoters] = useState<{
    messageID: string;
    trigger: HTMLElement;
  } | null>(null);
  const votersID = voters?.messageID ?? null;
  // MSG-SYNC-03: the shared pinned strip, and the Board's polls tab while
  // the Board is open (D4: never in a direct chat).
  const pins = useConversationPins(tenantID, conversationID, {
    enabled: messages.isSuccess,
  });
  const polls = useConversationPolls(tenantID, conversationID, {
    enabled: boardOpen && !isDirect,
  });
  // MSG-SYNC-04: the Board's private "My stars" region.
  const starredMessages = useConversationStarredMessages(
    tenantID,
    conversationID,
    { enabled: boardOpen },
  );
  const [awayFromLatest, setAwayFromLatest] = useState(false);

  useEffect(() => {
    if (threadNotice && focusUndo.current) {
      focusUndo.current = false;
      undoButton.current?.focus();
    }
  }, [threadNotice]);

  useEffect(() => {
    if (!highlight) return undefined;
    const timer = window.setTimeout(() => setHighlight(null), 1800);
    return () => window.clearTimeout(timer);
  }, [highlight]);

  const messageExcerpt = (message: ActiveMessage, row?: MessageRow) => {
    if (message.poll) return chatPollSummary(message.poll, pollPrefix);
    const body = row?.parsed?.body ?? parseMessageQuote(message).body;
    return (
      chatMarkupToPlainText(body, { pollPrefix }).replace(/\s+/g, " ").trim() ||
      cardPreviewText(message.embed, t, language) ||
      message.attachments?.map((item) => item.display_name).join(", ") ||
      t("conversations.attachmentPreview")
    );
  };

  const messageCopyText = (message: ActiveMessage, row: MessageRow) => {
    if (message.poll) return chatServerPollCopyText(message.poll, pollPrefix);
    if (row.legacyPoll) return chatPollCopyText(row.legacyPoll, pollPrefix);
    const body = row.parsed?.body ?? "";
    if (body.trim()) return chatMarkupToPlainText(body, { pollPrefix });
    return (
      cardPreviewText(message.embed, t, language) ||
      message.attachments?.map((item) => item.display_name).join(", ") ||
      ""
    );
  };

  const contentKinds = (message: ActiveMessage, row: MessageRow) => {
    const kinds: string[] = [];
    if (row.parsed?.quote || message.reply_to) {
      kinds.push(t("chatActions.typeQuote"));
    }
    if (message.poll || row.legacyPoll) {
      kinds.push(t("chatActions.typePoll"));
    } else if (message.embed?.kind === "contact_card") {
      kinds.push(t("chatActions.typeContact"));
    } else if (message.embed?.kind === "instant_class") {
      kinds.push(t("chatActions.typeInstantClass"));
    } else if (message.embed?.kind === "sticker") {
      kinds.push(t("chatActions.typeSticker"));
    } else if (row.parsed?.body.trim()) {
      kinds.push(t("chatActions.typeText"));
    }
    if (message.attachments?.length) {
      kinds.push(
        t("chatActions.typeAttachments", {
          count: message.attachments.length,
        }),
      );
    }
    return kinds.length > 0 ? kinds : [t("chatActions.typeText")];
  };

  /**
   * MSG-REACT-ZALO-02 + MSG-SYNC-02: Zalo counts every tap and the remove
   * button takes them all back. The server projection is shown with this
   * device's unsent taps on top, so a tap appears at once and a delta sync
   * never erases it.
   */
  const reactionSummary = (message: ActiveMessage | null) =>
    chatReactionSummary(
      message?.reactions,
      message ? reactionSync.pending(message.id) : [],
      actorID,
    );

  const react = (message: ActiveMessage, key: ChatReactionKey) => {
    if (!canReact) {
      setActionFeedback(t("chatActions.reactionReadOnly"));
      return;
    }
    if (chatReactionCapReached(reactionSummary(message))) {
      setActionFeedback(t("chatActions.reactionCapReached"));
      return;
    }
    setActionError(null);
    reactionSync.add(message.id, { kind: "add", key, taps: 1 });
    setActionFeedback(
      t("chatActions.reacted", { reaction: t(chatReactionLabelKeys[key]) }),
    );
  };

  const clearReaction = (messageID: string) => {
    if (!canReact) return;
    setActionError(null);
    reactionSync.add(messageID, { kind: "clear" });
    setActionFeedback(t("chatActions.reactionRemoved"));
  };

  /**
   * MSG-SYNC-03 (D5): pins and unpins for everyone. The strip shows a new
   * pin at once (from the loaded message) and reconciles with GET …/pins;
   * the 10-pin limit and a missing right explain themselves.
   */
  const setMessagePin = (messageID: string, pinned: boolean) => {
    if (!canPinMessages) return;
    setActionError(null);
    const found = activeRows.get(messageID);
    setPin.mutate(
      {
        messageID,
        pinned,
        preview: found ? pinPreview(found.message) : undefined,
      },
      {
        onError: (error) => {
          const code =
            error instanceof APIRequestError ? error.problem?.code : undefined;
          setActionError(
            t(
              code === "conversation_pin_limit_reached"
                ? "chatActions.pinLimitReached"
                : code === "pin_forbidden" ||
                    (error instanceof APIRequestError && error.status === 403)
                  ? "chatActions.pinForbidden"
                  : code === "message_deleted" || code === "message_not_found"
                    ? "chatActions.pinUnavailable"
                    : pinned
                      ? "chatActions.pinFailed"
                      : "chatActions.unpinFailed",
            ),
          );
        },
        onSuccess: (result) =>
          setActionFeedback(
            t(result.pinned ? "chatActions.pinned" : "chatActions.unpinned"),
          ),
      },
    );
  };

  const isPinned = (messageID: string) =>
    activeRows.get(messageID)?.message.pinned !== undefined ||
    (pins.data?.items.some((item) => item.message_id === messageID) ?? false);

  const togglePin = (messageID: string) =>
    setMessagePin(messageID, !isPinned(messageID));
  const unpin = (messageID: string) => setMessagePin(messageID, false);

  /** MSG-SYNC-04: why a mark change failed (the cache already rolled back). */
  const marksErrorText = (
    error: unknown,
    fallback:
      | "chatActions.hideError"
      | "chatActions.restoreError"
      | "chatActions.starError",
  ) =>
    t(
      error instanceof APIRequestError && error.status === 429
        ? "chatActions.marksRateLimited"
        : fallback,
    );

  /** Sends one mark change per batch of at most 100 messages, in order. */
  const updateMarks = async (
    ids: readonly string[],
    change: { hidden?: boolean; starred?: boolean },
  ) => {
    for (
      let start = 0;
      start < ids.length;
      start += conversationViewerMarkBatchSize
    ) {
      await viewerMarks.mutateAsync({
        ...change,
        messageIDs: ids.slice(start, start + conversationViewerMarkBatchSize),
      });
    }
  };

  const setStarred = (ids: readonly string[], starred: boolean) => {
    if (ids.length === 0) return;
    setActionError(null);
    updateMarks(ids, { starred }).catch((error: unknown) =>
      setActionError(marksErrorText(error, "chatActions.starError")),
    );
  };

  const toggleStar = (messageID: string) => {
    const starring = !starredSet.has(messageID);
    setStarred([messageID], starring);
    setActionFeedback(
      t(starring ? "chatActions.starred" : "chatActions.unstarred"),
    );
  };

  /** The Board's Unstar works for messages that are not loaded too. */
  const unstar = (messageID: string) => {
    setStarred([messageID], false);
    setActionFeedback(t("chatActions.unstarred"));
  };

  /**
   * MSG-SYNC-03 (ADR-0048 v2 §4): a server poll card. Votes, new options and
   * closing go to the Core API; the card shows what the server returns (a
   * vote may reveal results hidden until voting). Each rejects so the card
   * can say what went wrong in place.
   */
  const renderServerPoll = (messageID: string, poll: PollEmbed) => (
    <ChatPollCard
      actions={{
        onAddOption: async (label) => {
          await addPollOption.mutateAsync({ label, messageID });
          setActionFeedback(t("chatActions.pollOptionAdded"));
        },
        onClose: async () => {
          await closePoll.mutateAsync(messageID);
          setActionFeedback(t("chatActions.pollClosedFeedback"));
        },
        // State, not a ref: the card's handlers are props of a render.
        onShowVoters: (trigger) => setVoters({ messageID, trigger }),
        onVote: async (optionIndexes) => {
          await votePoll.mutateAsync({ messageID, optionIndexes });
          setActionFeedback(
            t(
              optionIndexes.length > 0
                ? "chatActions.pollVoted"
                : "chatActions.pollVoteWithdrawn",
            ),
          );
        },
      }}
      poll={poll}
    />
  );

  const renderPoll = (message: ActiveMessage, row: MessageRow) =>
    message.poll ? (
      renderServerPoll(message.id, message.poll)
    ) : row.legacyPoll ? (
      <ChatLegacyPollCard poll={row.legacyPoll} />
    ) : null;

  /** "Delete for me": hide now, offer Undo, keep focus on that Undo. */
  const hideForMe = (ids: string[]) => {
    if (ids.length === 0) return;
    setActionError(null);
    updateMarks(ids, { hidden: true }).catch((error: unknown) => {
      setThreadNotice(null);
      setActionError(marksErrorText(error, "chatActions.hideError"));
    });
    if (replyTarget && ids.includes(replyTarget.messageID)) {
      setReplyTarget(null);
    }
    if (confirmDeleteID && ids.includes(confirmDeleteID)) {
      setConfirmDeleteID(null);
    }
    const text = t("chatActions.hiddenNotice", { count: ids.length });
    focusUndo.current = true;
    setThreadNotice({ text, undoIDs: ids });
    setActionFeedback(text);
  };

  const undoHide = (ids: string[]) => {
    setActionError(null);
    updateMarks(ids, { hidden: false }).catch((error: unknown) =>
      setActionError(marksErrorText(error, "chatActions.restoreError")),
    );
    setThreadNotice(null);
    setActionFeedback(t("chatActions.undone"));
    focusLater(
      (richMode ? richField.current : composer.current) ?? scroller.current,
    );
  };

  /**
   * MSG-SYNC-05C (Zalo): scrolls only the thread scroller (never the page
   * around it) so the message sits in the middle, smoothly unless reduced
   * motion is asked for, and (re)starts its ~1.8 s flash — also when it is
   * already on screen, on a short thread or clicked again at once.
   */
  const revealMessage = useCallback((messageID: string) => {
    const container = scroller.current;
    const element = container?.querySelector<HTMLLIElement>(
      `li[data-message-id="${messageID}"]`,
    );
    if (!container || !element) return false;
    stickToBottom.current = false;
    const bounds = container.getBoundingClientRect();
    const target = element.getBoundingClientRect();
    const top = centeredScrollTop({
      containerHeight: container.clientHeight || bounds.height,
      containerTop: bounds.top,
      scrollHeight: container.scrollHeight,
      scrollTop: container.scrollTop,
      targetHeight: target.height,
      targetTop: target.top,
    });
    if (typeof container.scrollTo === "function") {
      container.scrollTo({
        behavior: prefersReducedMotion() ? "auto" : "smooth",
        top,
      });
    } else {
      container.scrollTop = top;
    }
    element.focus({ preventScroll: true });
    setHighlight((previous) => ({
      cycle: (previous?.cycle ?? 0) + 1,
      messageID,
    }));
    return true;
  }, []);

  // MSG-SYNC-01: a jump that had to load (or leave) a context window lands
  // once the target row is rendered.
  const pendingJump = useRef<string | null>(null);
  const rowIDs = useMemo(
    () => new Set(rows.map((row) => row.message.id)),
    [rows],
  );
  useEffect(() => {
    const target = pendingJump.current;
    if (!target || !rowIDs.has(target)) return;
    pendingJump.current = null;
    window.requestAnimationFrame(() => revealMessage(target));
  }, [revealMessage, rowIDs]);

  // MSG-SYNC-05C: replies sent before MSG-SYNC-01 quote their original as
  // `> Name: excerpt`; the nearest earlier loaded active match makes that
  // quote jump like a reply-by-ID one (no match: it stays a static quote).
  const legacyQuoteTargets = useMemo(() => {
    const candidates: LegacyQuoteCandidate[] = rows.map(({ message }) => ({
      authorName: message.author.display_name,
      content: message.state === "active" ? message.content : "",
      id: message.id,
      sequence: message.sequence,
      state: message.state,
    }));
    const targets = new Map<string, string>();
    for (const row of rows) {
      const quote = row.parsed?.quote;
      if (row.message.state !== "active" || row.message.reply_to || !quote) {
        continue;
      }
      const original = findLegacyQuoteOriginal(
        candidates,
        row.message,
        quote,
        (markup) => chatMarkupToPlainText(markup, { pollPrefix }),
      );
      if (original) targets.set(row.message.id, original);
    }
    return targets;
  }, [pollPrefix, rows]);

  /**
   * Jumps to a message from a reply quote, a pin or the Board: a rendered
   * message scrolls into view; one outside the loaded history opens the
   * context window around it (GET …/context, 20 on each side).
   */
  const jumpToMessage = (messageID: string) => {
    if (matchingIDs && !matchingIDs.has(messageID)) {
      setSearchOpen(false);
      setSearchQuery("");
    }
    setActionError(null);
    if (rowIDs.has(messageID)) {
      window.requestAnimationFrame(() => {
        if (!revealMessage(messageID)) {
          setActionError(t("chatActions.jumpUnavailable"));
        }
      });
      return;
    }
    if (viewerHiddenMessageIDs(tenantID, conversationID).has(messageID)) {
      setActionError(t("chatActions.jumpUnavailable"));
      return;
    }
    pendingJump.current = messageID;
    stickToBottom.current = false;
    setContextTarget(
      contextMode && items.some((item) => item.id === messageID)
        ? null
        : { conversationID, messageID },
    );
  };

  const scrollToLatest = () => {
    const element = scroller.current;
    stickToBottom.current = true;
    setAwayFromLatest(false);
    if (contextMode) {
      // Leaving the context window re-renders the live pages; the layout
      // effect above then pins the newest message to the bottom.
      pendingJump.current = null;
      setContextTarget(null);
    } else if (element) {
      if (typeof element.scrollTo === "function") {
        element.scrollTo({
          behavior: prefersReducedMotion() ? "auto" : "smooth",
          top: element.scrollHeight,
        });
      } else {
        element.scrollTop = element.scrollHeight;
      }
    }
    focusLater(
      (richMode ? richField.current : composer.current) ?? scroller.current,
    );
  };

  /**
   * MSG-SYNC-05B (D10): acknowledges reactions on the viewer's messages on
   * every device. The indicator disappears at once and comes back (with an
   * explanation) on a failure.
   */
  const acknowledgeReactions = () => {
    if (reactionsReadPending) return;
    mutateReactionsRead(undefined, {
      onError: () => setActionError(t("chatActions.unseenReactionsError")),
    });
  };

  /** The fallback pill: jump to the newest such message, then acknowledge. */
  const openUnseenReactions = () => {
    if (unseenReactionMessageID) {
      jumpToMessage(unseenReactionMessageID);
    } else {
      focusLater(scroller.current);
    }
    acknowledgeReactions();
  };

  const focusSelectBox = (messageID: string) =>
    window.requestAnimationFrame(() =>
      scroller.current
        ?.querySelector<HTMLInputElement>(
          `input[data-message-select="${messageID}"]`,
        )
        ?.focus(),
    );

  const startSelect = (messageID: string) => {
    setConfirmDeleteID(null);
    setBulkRecallConfirm(false);
    setSelectMode(true);
    setSelectedIDs(new Set([messageID]));
    setActionFeedback(t("chatActions.selectedAnnounce", { count: 1 }));
    focusSelectBox(messageID);
  };

  const toggleSelected = (messageID: string) => {
    setBulkRecallConfirm(false);
    const next = new Set(selectedIDs);
    if (next.has(messageID)) next.delete(messageID);
    else next.add(messageID);
    setSelectedIDs(next);
    setActionFeedback(t("chatActions.selectedAnnounce", { count: next.size }));
  };

  const exitSelect = (focusTarget?: HTMLElement | null) => {
    setSelectMode(false);
    setSelectedIDs(new Set());
    setBulkRecallConfirm(false);
    focusLater(
      focusTarget ??
        (richMode ? richField.current : composer.current) ??
        scroller.current,
    );
  };

  const selectedRows = rows.filter(
    (row) => row.message.state === "active" && selectedIDs.has(row.message.id),
  );
  // MSG-SYNC-01: the bar's Unsend stays disabled while any selected message
  // is past the 24-hour window (or someone else's without moderation).
  const canRecallRow = (row: MessageRow) =>
    row.message.state === "active" && removalKindFor(row.message) !== null;
  const canRecallSelection =
    selectedRows.length > 0 && selectedRows.every(canRecallRow);
  // MSG-SYNC-05B: what the bar's Forward would send — the forwardable
  // messages oldest first; polls and instant classes are skipped.
  const selectionForward = selectMode
    ? buildChatForwardSelection(
        selectedRows.flatMap((row) =>
          row.message.state === "active"
            ? [
                {
                  authorName: row.message.author.display_name,
                  body: row.parsed?.body ?? "",
                  excerpt: messageExcerpt(row.message, row),
                  message: row.message,
                },
              ]
            : [],
        ),
      )
    : null;
  const canForwardSelection =
    selectionForward !== null &&
    selectionForward.items.length > 0 &&
    !selectionForward.overLimit;

  const forwardSelected = (trigger: HTMLButtonElement) => {
    if (!selectionForward || !canForwardSelection) return;
    forwardReturn.current = trigger;
    setActionError(null);
    setBulkRecallConfirm(false);
    setForwardBatch({
      items: selectionForward.items,
      skippedCount: selectionForward.skippedCount,
    });
  };

  const copySelected = async () => {
    const text = selectedRows
      .flatMap((row) =>
        row.message.state === "active"
          ? [
              `[${row.message.author.display_name} - ${timeFormatter.format(
                new Date(row.message.created_at),
              )}]\n${messageCopyText(row.message, row)}`,
            ]
          : [],
      )
      .join("\n\n");
    setActionError(null);
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error("clipboard unavailable");
      }
      await navigator.clipboard.writeText(text);
      setActionFeedback(
        t("chatActions.bulkCopied", { count: selectedRows.length }),
      );
    } catch {
      setActionError(t("conversations.copyError"));
    }
  };

  const starSelected = () => {
    const ids = selectedRows.map((row) => row.message.id);
    setStarred(ids, true);
    exitSelect();
    setActionFeedback(t("chatActions.bulkStarred", { count: ids.length }));
  };

  const hideSelected = () => {
    const ids = selectedRows.map((row) => row.message.id);
    setSelectMode(false);
    setSelectedIDs(new Set());
    setBulkRecallConfirm(false);
    hideForMe(ids);
  };

  const recallSelected = async () => {
    const targets = selectedRows.filter(canRecallRow);
    setBulkRecallPending(true);
    setActionError(null);
    const done: string[] = [];
    const failed: string[] = [];
    let reason: string | null = null;
    for (const row of targets) {
      try {
        await deleteMessage.mutateAsync({
          expectedVersion: row.message.version,
          messageID: row.message.id,
        });
        done.push(row.message.id);
      } catch (error) {
        failed.push(row.message.id);
        reason ??= removalProblemText(error, t);
      }
    }
    setBulkRecallPending(false);
    setBulkRecallConfirm(false);
    if (replyTarget && done.includes(replyTarget.messageID)) {
      setReplyTarget(null);
    }
    if (failed.length > 0) {
      setSelectedIDs(new Set(failed));
      const summary = t("chatActions.bulkRecallError", {
        count: failed.length,
      });
      setActionError(reason ? `${summary} ${reason}` : summary);
      return;
    }
    exitSelect();
    setActionFeedback(t("chatActions.bulkRecalled", { count: done.length }));
  };

  const openBoard = () => {
    if (selectMode) {
      setSelectMode(false);
      setSelectedIDs(new Set());
    }
    setBoardOpen(true);
  };

  /** The toolbar button opens the Board, and closes it when it is open. */
  const toggleBoard = () => {
    if (boardOpen) setBoardOpen(false);
    else openBoard();
  };

  const openDetails = (messageID: string) => {
    detailsReturn.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    setDetailsID(messageID);
  };

  const openPollDialog = (draft?: ChatPollInitialDraft) => {
    pollReturn.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    setPollDraft(draft ?? null);
    setPollDialogOpen(true);
  };

  /**
   * MSG-SYNC-05B (D6 follow-up): the question, options and settings of a
   * poll, for a new poll with zero votes. A historical `::: poll` keeps the
   * Zalo defaults (public voters, no advanced options).
   */
  const pollDraftFor = (
    message: ActiveMessage,
    row: MessageRow,
  ): ChatPollInitialDraft | null => {
    const poll = message.poll;
    if (poll) {
      return {
        allowMemberOptions: poll.allow_member_options,
        allowMultiple: poll.allow_multiple,
        hideResultsUntilVoted: poll.hide_results_until_voted,
        hideVoters: poll.voter_visibility !== "public",
        options: chatPollLabels(poll),
        question: poll.question,
      };
    }
    if (row.legacyPoll) {
      return {
        allowMultiple: row.legacyPoll.multiple,
        options: row.legacyPoll.options,
        question: row.legacyPoll.question,
      };
    }
    return null;
  };

  /**
   * MSG-SYNC-03 (D2–D8): one `poll` embed per attempt. A retry of the same
   * draft (the dialog freezes its deadline) reuses the client message ID, so
   * the server replays instead of posting twice; a 409 pin limit keeps the
   * dialog filled.
   */
  const createPoll = async (embed: PollEmbedInput) => {
    const fingerprint = JSON.stringify(embed);
    if (pollAttempt.current?.fingerprint !== fingerprint) {
      pollAttempt.current = {
        clientMessageID: crypto.randomUUID(),
        fingerprint,
      };
    }
    stickToBottom.current = true;
    await pollSend.mutateAsync({
      client_message_id: pollAttempt.current.clientMessageID,
      content: "",
      embed,
    });
    pollAttempt.current = null;
    setPollDialogOpen(false);
    setActionFeedback(t("chatActions.pollCreated"));
  };

  /** A server excerpt as one line ("[Poll] Question" for a poll). */
  const pinnedItemText = (
    item: Pick<PinnedMessageItem, "excerpt" | "kind" | "message_id">,
  ) => {
    const loaded = activeRows.get(item.message_id);
    if (loaded) return messageExcerpt(loaded.message, loaded.row);
    const placeholder = contentKindPlaceholderKey(item.kind);
    return (
      contentKindExcerpt(
        item.kind,
        chatMarkupToPlainText(
          parseMessageQuote({ content: item.excerpt }).body,
          {
            pollPrefix,
          },
        ),
        pollPrefix,
      )
        .replace(/\s+/g, " ")
        .trim() ||
      (placeholder ? t(placeholder) : "") ||
      t("conversations.attachmentPreview")
    );
  };

  // MSG-SYNC-03: GET …/pins is the source of truth; until it answers (or if
  // it fails) the loaded messages that carry `pinned` stand in.
  const sharedPins: readonly PinnedMessageItem[] =
    pins.data?.items ??
    [...activeRows.values()]
      .flatMap(({ message }) =>
        message.pinned
          ? [{ ...pinPreview(message), pinned_at: message.pinned.pinned_at }]
          : [],
      )
      .sort((left, right) => right.pinned_at.localeCompare(left.pinned_at));

  const pinnedEntries: ChatPinnedEntry[] = sharedPins.map((item) => ({
    authorName: item.author.display_name,
    excerpt: pinnedItemText(item),
    kind:
      item.kind === "poll" ||
      activeRows.get(item.message_id)?.row.legacyPoll ||
      parseChatPoll(item.excerpt)
        ? ("poll" as const)
        : ("message" as const),
    messageID: item.message_id,
  }));

  const boardDateFormatter = new Intl.DateTimeFormat(locale, {
    day: "2-digit",
    month: "2-digit",
    timeZone,
    year: "numeric",
  });
  const boardPins: ChatBoardPinEntry[] = boardOpen
    ? sharedPins.map((item) => ({
        authorAvatarURL: item.author.avatar_url,
        authorName: item.author.display_name,
        createdAt: item.created_at,
        excerpt: pinnedItemText(item),
        messageID: item.message_id,
        pinnedByName: item.pinned_by?.display_name,
        sequence: item.sequence,
      }))
    : [];
  const boardPolls: ChatBoardPollEntry[] = [];
  if (boardOpen && !isDirect) {
    const seen = new Set<string>();
    for (const page of polls.data?.pages ?? []) {
      for (const item of page.items) {
        if (seen.has(item.message_id)) continue;
        seen.add(item.message_id);
        // A loaded message carries the freshest (delta-synced) projection.
        const live = activeRows.get(item.message_id)?.message.poll;
        boardPolls.push({
          card: renderServerPoll(item.message_id, live ?? item.poll),
          createdAt: item.created_at,
          messageID: item.message_id,
          sequence: item.sequence,
        });
      }
    }
  }
  // MSG-SYNC-04: "My stars" comes from the server (every device), most
  // recently starred first; a loaded message carries the freshest poll.
  const boardStars: ChatBoardStarEntry[] = [];
  if (boardOpen) {
    const seen = new Set<string>();
    for (const page of starredMessages.data?.pages ?? []) {
      for (const item of page.items) {
        if (seen.has(item.message_id)) continue;
        seen.add(item.message_id);
        const loaded = activeRows.get(item.message_id);
        boardStars.push({
          authorAvatarURL: item.author.avatar_url,
          authorName: item.author.display_name,
          createdAt: item.created_at,
          excerpt: pinnedItemText(item),
          messageID: item.message_id,
          poll: loaded
            ? renderPoll(loaded.message, loaded.row)
            : item.poll
              ? renderServerPoll(item.message_id, item.poll)
              : null,
        });
      }
    }
  }
  const sharedForbidden = (error: unknown) =>
    error instanceof APIRequestError && error.status === 403;
  const votersRow = votersID ? activeRows.get(votersID) : undefined;
  const votersPoll =
    votersRow?.message.poll ??
    polls.data?.pages
      .flatMap((page) => page.items)
      .find((item) => item.message_id === votersID)?.poll;

  const detailsRow = detailsID ? activeRows.get(detailsID) : undefined;
  const reactionsRow = reactionsID ? activeRows.get(reactionsID) : undefined;
  const reactionsSummary = reactionsRow
    ? reactionSummary(reactionsRow.message)
    : null;
  const forwardRow = forwardID ? activeRows.get(forwardID) : undefined;
  const forwardPayload = useMemo(
    () =>
      forwardRow
        ? chatForwardPayload(
            forwardRow.message,
            forwardRow.row.parsed?.body ?? "",
          )
        : null,
    [forwardRow],
  );

  // MSG-SYNC-05B (D5): class moderators choose whether every member who can
  // post may pin. The switch shows the new value while it saves.
  const memberPinSetting: ChatBoardMemberPinSetting | undefined =
    conversation?.kind === "class" &&
    conversation.viewer_access.can_manage_pin_settings === true
      ? {
          allowed:
            classSettings.isPending && classSettings.variables !== undefined
              ? classSettings.variables
              : Boolean(conversation.allow_member_pins),
          error: classSettings.isError
            ? t(memberPinsErrorKey(classSettings.error))
            : null,
          onChange: (allowed) =>
            classSettings.mutate(allowed, {
              onSuccess: () =>
                setActionFeedback(
                  t(
                    allowed
                      ? "chatActions.boardMemberPinsOn"
                      : "chatActions.boardMemberPinsOff",
                  ),
                ),
            }),
          pending: classSettings.isPending,
        }
      : undefined;

  const concealed = shouldConcealTenantScopedData(messages.error);
  const forbidden =
    messages.error instanceof APIRequestError && messages.error.status === 403;
  const initialError = messages.isError && (items.length === 0 || concealed);
  const refreshError =
    messages.isRefetchError &&
    !messages.isFetchNextPageError &&
    items.length > 0 &&
    !concealed;
  const hasContent =
    normalizeDraft(draft).length > 0 || readyAttachmentIDs.length > 0;
  const searchID = `conversation-thread-search-${conversationID}`;

  useImperativeHandle(threadControls, () => ({
    openSearch: () => {
      if (searchOpen) {
        focusLater(document.getElementById(`${searchID}-input`));
      } else {
        setSearchOpen(true);
      }
    },
    showMessage: jumpToMessage,
  }));

  const tools = (
    <div className="conversation-thread-tools">
      <IconButton
        aria-controls={searchOpen ? searchID : undefined}
        aria-expanded={searchOpen}
        className="conversation-thread-tools__button"
        data-tooltip={t("conversations.messagesSearchOpen")}
        disabled={initialError}
        label={t("conversations.messagesSearchOpen")}
        onClick={() => (searchOpen ? closeSearch() : setSearchOpen(true))}
        ref={searchToggle}
        size="sm"
        variant="quiet"
      >
        <Search />
      </IconButton>
      <IconButton
        aria-expanded={boardOpen}
        aria-haspopup="dialog"
        className="conversation-thread-tools__button"
        data-chat-board-toggle=""
        data-tooltip={t("chatActions.openBoard")}
        disabled={initialError}
        label={t("chatActions.openBoard")}
        onClick={toggleBoard}
        ref={boardButton}
        size="sm"
        variant="quiet"
      >
        <ClipboardList />
      </IconButton>
    </div>
  );

  return (
    <section
      aria-labelledby={`conversation-messages-title-${conversationID}`}
      className="conversation-messages"
      data-dragging={dragging || undefined}
      onDragEnter={onDragEnter}
      onDragLeave={onDragLeave}
      onDragOver={onDragOver}
      onDrop={onDrop}
      onKeyDown={(event) => {
        // MSG-ACTIONS-ZALO-01: Escape leaves "Select messages" unless a
        // field, menu or dialog already used it.
        if (event.key === "Escape" && selectMode && !event.defaultPrevented) {
          event.preventDefault();
          exitSelect();
        }
      }}
    >
      <h3
        className="visually-hidden"
        id={`conversation-messages-title-${conversationID}`}
      >
        {t("conversations.messagesTitle")}
      </h3>
      {toolbarTarget ? (
        createPortal(tools, toolbarTarget)
      ) : (
        <div className="conversation-messages__toolbar">{tools}</div>
      )}

      {!initialError && pinnedEntries.length > 0 && (
        <ChatPinnedBanner
          entries={pinnedEntries}
          onJump={jumpToMessage}
          onOpenBoard={openBoard}
          onUnpin={canPinMessages ? unpin : undefined}
        />
      )}

      {searchOpen && !initialError && (
        <div
          aria-label={t("conversations.messagesSearchLabel")}
          className="conversation-thread-search"
          id={searchID}
          role="search"
        >
          <Search
            aria-hidden="true"
            className="conversation-thread-search__icon"
          />
          <label className="visually-hidden" htmlFor={`${searchID}-input`}>
            {t("conversations.messagesSearchLabel")}
          </label>
          <input
            autoComplete="off"
            autoFocus
            id={`${searchID}-input`}
            onChange={(event) => setSearchQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                event.preventDefault();
                closeSearch();
              }
            }}
            placeholder={t("conversations.messagesSearchLabel")}
            type="search"
            value={searchQuery}
          />
          <span className="conversation-thread-search__count" role="status">
            {searching && matchingIDs
              ? matchingIDs.size > 0
                ? t("conversations.messagesSearchCount", {
                    count: matchingIDs.size,
                  })
                : t("conversations.messagesSearchEmpty")
              : ""}
          </span>
          <button
            aria-label={t("conversations.messagesSearchClose")}
            className="conversation-thread-search__close"
            onClick={closeSearch}
            type="button"
          >
            <X aria-hidden="true" />
          </button>
        </div>
      )}

      {contextMode && !initialError && (
        <div
          className="conversation-context-banner"
          data-state={
            messageContext.isError
              ? "error"
              : messageContext.isPending
                ? "loading"
                : "ready"
          }
        >
          <History aria-hidden="true" />
          <span role="status">
            {messageContext.isError
              ? t("chatActions.jumpUnavailable")
              : messageContext.isPending
                ? t("conversations.contextLoading")
                : t("conversations.contextViewing")}
          </span>
          <button
            className="conversation-composer__notice-action"
            onClick={scrollToLatest}
            type="button"
          >
            {t("conversations.contextBack")}
          </button>
        </div>
      )}

      <div className="conversation-messages__viewport">
        <div
          className="conversation-messages__scroller scroll-autohide"
          onScroll={(event) => {
            const element = event.currentTarget;
            const distance =
              element.scrollHeight - element.scrollTop - element.clientHeight;
            stickToBottom.current = distance < 96;
            // MSG-ACTIONS-ZALO-01: Telegram-style ↓ once 120 px above the end.
            setAwayFromLatest(distance >= 120);
          }}
          ref={scroller}
        >
          {!initialError && unreadCount > 0 && (
            <div className="conversation-messages__unread">
              <StatusBadge tone="warning">
                {t("conversations.unreadBadge", {
                  count: unreadCountCapped ? "100+" : unreadCount,
                })}
              </StatusBadge>
            </div>
          )}

          {messages.isPending && (
            <SkeletonGroup label={t("conversations.messagesLoading")}>
              <Skeleton height={56} width="60%" />
              <Skeleton height={56} width="45%" />
              <Skeleton height={56} width="70%" />
            </SkeletonGroup>
          )}

          {initialError &&
            (() => {
              const State = forbidden
                ? ForbiddenState
                : concealed
                  ? EmptyState
                  : ErrorState;
              return (
                <State
                  actions={
                    concealed && !forbidden ? undefined : (
                      <Button
                        leadingIcon={<RefreshCw />}
                        onClick={() => void messages.refetch()}
                        variant="secondary"
                      >
                        {t("state.retry")}
                      </Button>
                    )
                  }
                  description={
                    forbidden
                      ? t("conversations.messagesForbiddenDescription")
                      : concealed
                        ? t("conversations.messagesUnavailableDescription")
                        : t("conversations.messagesErrorDescription")
                  }
                  title={
                    forbidden
                      ? t("conversations.messagesForbiddenTitle")
                      : concealed
                        ? t("conversations.messagesUnavailableTitle")
                        : t("conversations.messagesErrorTitle")
                  }
                />
              );
            })()}

          {refreshError && (
            <div className="conversations-page__inline-error" role="alert">
              <span>{t("conversations.messagesRefreshError")}</span>
              <Button
                onClick={() => void messages.refetch()}
                size="sm"
                variant="secondary"
              >
                {t("state.retry")}
              </Button>
            </div>
          )}

          {!initialError &&
            messages.hasNextPage &&
            !contextItems &&
            !historyCleared && (
              <div className="conversation-messages__history-action">
                <Button
                  leadingIcon={<ChevronUp />}
                  loading={messages.isFetchingNextPage}
                  loadingLabel={t("conversations.messagesLoadingOlder")}
                  onClick={() => void loadOlderMessages()}
                  size="sm"
                  variant="secondary"
                >
                  {messages.isFetchNextPageError
                    ? t("state.retry")
                    : t("conversations.messagesLoadOlder")}
                </Button>
              </div>
            )}

          {!initialError && messages.isFetchNextPageError && (
            <div className="conversations-page__inline-error" role="alert">
              <span>{t("conversations.messagesOlderError")}</span>
            </div>
          )}

          {messages.isSuccess &&
            (items.length === 0 ||
              (!contextItems && visibleItems.length === 0)) && (
              <ConversationWelcome
                conversation={conversation}
                coverTheme={
                  conversation?.class_id
                    ? coverThemeFor(
                        classroomPreferences.preferences,
                        conversation.class_id,
                      )
                    : undefined
                }
              />
            )}

          {!initialError && visibleItems.length > 0 && (
            <ol
              aria-label={t("conversations.messagesHistoryLabel")}
              className="conversation-message-list"
              data-select-mode={selectMode ? "true" : undefined}
            >
              {rows.map((row, index) => {
                const { message } = row;
                const own = message.author.user_id === actorID;
                const active = message.state === "active" ? message : null;
                const parsed = row.parsed;
                const body = parsed?.body ?? "";
                const hasPoll =
                  Boolean(active?.poll) || row.legacyPoll !== null;
                const canReply = Boolean(active) && canPostMessages;
                const copyText = active ? messageCopyText(active, row) : "";
                // LAVIE-02B: text or code only — never a poll or a card.
                const lavieQuotable =
                  lavieOn &&
                  active !== null &&
                  !hasPoll &&
                  !active.embed &&
                  body.trim().length > 0;
                // MSG-FORWARD-01: anything readable that still has content or
                // a shareable card can be forwarded; the server re-checks.
                const canForward =
                  active !== null && chatForwardPayload(active, body) !== null;
                const removalKind = active ? removalKindFor(active) : null;
                const confirming =
                  active !== null && confirmDeleteID === message.id;
                const created = new Date(message.created_at);
                const pinned = active?.pinned !== undefined;
                const starred = active !== null && starredSet.has(message.id);
                const reactions = reactionSummary(active);
                const selectable = selectMode && active !== null;
                const selected = selectable && selectedIDs.has(message.id);
                // MSG-SYNC-05B: any poll, open or closed, server or `:::`.
                const recreateDraft =
                  active && hasPoll && canCreatePolls
                    ? pollDraftFor(active, row)
                    : null;
                // MSG-SYNC-05C: where this reply's quote jumps — a live
                // reply-by-ID original, or a loaded match of a historical
                // `> Name: excerpt` quote. Recalled, removed and hidden
                // originals never jump and show no former content.
                const replyView = active?.reply_to
                  ? replyQuoteView(
                      active.reply_to,
                      noHiddenReplyOriginal,
                      (markup) => chatMarkupToPlainText(markup, { pollPrefix }),
                      replyFallbackExcerpt(active.reply_to, t),
                      pollPrefix,
                    )
                  : null;
                const legacyOriginal =
                  active && !active.reply_to
                    ? (legacyQuoteTargets.get(active.id) ?? null)
                    : null;
                const replyJumpTarget =
                  replyView?.kind === "active"
                    ? replyView.messageID
                    : legacyOriginal;
                // MSG-UX-POLISH-01 (D7): 1–3 emoji and nothing else read as
                // borderless jumbo emoji, like the classroom chat.
                const jumboClusters =
                  active !== null &&
                  !hasPoll &&
                  !active.embed &&
                  !active.lavie_share &&
                  !active.reply_to &&
                  !parsed?.quote &&
                  !active.attachments?.length
                    ? jumboEmojiClusterCount(body)
                    : null;
                const jumbo = jumboClusters !== null;
                // MSG-UX-POLISH-01 (9a): borderless cards, stickers, polls
                // and jumbo emoji dock the star/edited and reaction chips
                // on their bottom edge instead of floating them below.
                const docked =
                  active !== null &&
                  (jumbo ||
                    hasPoll ||
                    Boolean(active.embed) ||
                    Boolean(active.lavie_share));
                return (
                  <li
                    className={cx(
                      "conversation-message",
                      own && "conversation-message--own",
                      row.grouped && "conversation-message--grouped",
                      row.continued && "conversation-message--continued",
                      !active && "conversation-message--deleted",
                    )}
                    data-highlight-cycle={
                      highlight?.messageID === message.id
                        ? String(highlight.cycle % 2)
                        : undefined
                    }
                    data-highlighted={
                      highlight?.messageID === message.id ? "true" : undefined
                    }
                    data-message-id={message.id}
                    data-pinned={pinned ? "true" : undefined}
                    data-selected={selected ? "true" : undefined}
                    hidden={
                      matchingIDs ? !matchingIDs.has(message.id) : undefined
                    }
                    key={message.id}
                    onClick={
                      selectable
                        ? (event) => {
                            if (
                              event.target instanceof Element &&
                              event.target.closest(
                                ".conversation-message__select",
                              )
                            ) {
                              return;
                            }
                            toggleSelected(message.id);
                          }
                        : undefined
                    }
                    ref={index === 0 ? oldestMessage : undefined}
                    tabIndex={-1}
                  >
                    {row.dayLabel && (
                      <div
                        className="conversation-day-divider"
                        role="presentation"
                      >
                        <span>{row.dayLabel}</span>
                      </div>
                    )}
                    <div className="conversation-message__row">
                      {selectable && active && (
                        <input
                          aria-label={t("chatActions.selectMessage", {
                            excerpt: messageExcerpt(active, row),
                            name: message.author.display_name,
                          })}
                          checked={selected}
                          className="conversation-message__select"
                          data-message-select={message.id}
                          onChange={() => toggleSelected(message.id)}
                          type="checkbox"
                        />
                      )}
                      {!own && (
                        <PersonAvatar
                          className="conversation-message__avatar"
                          src={message.author.avatar_url}
                        />
                      )}
                      <div className="conversation-message__stack">
                        {/* MSG-UX-POLISH-01: the author's name opens an
                            incoming group; the time closes it (below). */}
                        <div
                          className={cx(
                            "conversation-message__meta",
                            row.grouped && "visually-hidden",
                          )}
                        >
                          <strong>{message.author.display_name}</strong>
                        </div>
                        <div
                          className="conversation-message__bubble-wrap"
                          data-docked={docked ? "true" : undefined}
                          data-reactions={
                            reactions.total > 0 ? "true" : undefined
                          }
                        >
                          <div
                            className={cx(
                              "conversation-message__bubble",
                              active?.embed?.kind === "sticker" &&
                                "conversation-message__bubble--sticker",
                              hasPoll && "conversation-message__bubble--poll",
                              docked && "conversation-message__bubble--docked",
                            )}
                            data-jumbo={
                              jumboClusters === null
                                ? undefined
                                : jumboClusters === 1
                                  ? "1"
                                  : "2-3"
                            }
                            data-reply-jump={
                              replyJumpTarget && !selectMode
                                ? "true"
                                : undefined
                            }
                            onClick={
                              replyJumpTarget && !selectMode
                                ? (event) => {
                                    const native = event.nativeEvent as
                                      PointerEvent | MouseEvent;
                                    const selection = window.getSelection();
                                    if (
                                      isReplySurfaceJump({
                                        altKey: event.altKey,
                                        button: event.button,
                                        ctrlKey: event.ctrlKey,
                                        detail: event.detail,
                                        metaKey: event.metaKey,
                                        onSurface:
                                          event.target === event.currentTarget,
                                        pointerType:
                                          "pointerType" in native
                                            ? native.pointerType
                                            : undefined,
                                        selecting: Boolean(
                                          selection &&
                                          !selection.isCollapsed &&
                                          selection.toString().trim(),
                                        ),
                                        shiftKey: event.shiftKey,
                                      })
                                    ) {
                                      jumpToMessage(replyJumpTarget);
                                    }
                                  }
                                : undefined
                            }
                          >
                            {!active ? (
                              <p className="conversation-message__deleted">
                                {t(
                                  message.state === "deleted" &&
                                    message.deletion_kind === "moderated"
                                    ? "conversations.messageModerated"
                                    : "conversations.messageDeleted",
                                )}
                              </p>
                            ) : (
                              <>
                                {replyView ? (
                                  <MessageReplyQuote
                                    onOpen={
                                      selectMode ? undefined : jumpToMessage
                                    }
                                    view={replyView}
                                  />
                                ) : parsed?.quote && legacyOriginal ? (
                                  <MessageReplyQuote
                                    legacy
                                    onOpen={
                                      selectMode ? undefined : jumpToMessage
                                    }
                                    view={{
                                      author: parsed.quote.author ?? "",
                                      excerpt: parsed.quote.text,
                                      kind: "active",
                                      messageID: legacyOriginal,
                                    }}
                                  />
                                ) : (
                                  parsed?.quote && (
                                    <blockquote className="conversation-message__quote">
                                      <span className="visually-hidden">
                                        {t("conversations.quotePrefix")}:{" "}
                                      </span>
                                      {parsed.quote.author && (
                                        <strong>{parsed.quote.author}</strong>
                                      )}
                                      <span>{parsed.quote.text}</span>
                                    </blockquote>
                                  )
                                )}
                                {active.embed && (
                                  <MessageEmbedCard
                                    actorID={actorID}
                                    avatar={(_name, _seed, avatarURL) => (
                                      <PersonAvatar src={avatarURL} />
                                    )}
                                    embed={active.embed}
                                    messageID={active.id}
                                    tenantID={tenantID}
                                  />
                                )}
                                {active.lavie_share && (
                                  <LavieMessageShareCard
                                    messageID={active.id}
                                    share={active.lavie_share}
                                    tenantID={tenantID}
                                  />
                                )}
                                {hasPoll
                                  ? renderPoll(active, row)
                                  : (body ||
                                      (!active.attachments?.length &&
                                        !active.embed &&
                                        !active.lavie_share)) && (
                                      <ChatFormattedText
                                        className="conversation-message__content"
                                        mentionClassName="conversation-mention"
                                        mentions={mentionNames}
                                        text={body}
                                      />
                                    )}
                                {active.attachments &&
                                  active.attachments.length > 0 && (
                                    <MessageAttachments
                                      attachments={active.attachments}
                                      tenantID={tenantID}
                                    />
                                  )}
                                {(starred || active.edited_at) && (
                                  <span className="conversation-message__footer">
                                    {starred && (
                                      <span
                                        className="conversation-message__star"
                                        title={t("chatActions.starredLabel")}
                                      >
                                        <Star aria-hidden="true" />
                                        <span className="visually-hidden">
                                          {t("chatActions.starredLabel")}
                                        </span>
                                      </span>
                                    )}
                                    {active.edited_at && (
                                      <span className="conversation-message__edited">
                                        {t("conversations.messageEdited")}
                                      </span>
                                    )}
                                  </span>
                                )}
                              </>
                            )}
                          </div>
                          {active &&
                            (!selectMode ? (
                              <ChatReactionBar
                                align={own ? "end" : "start"}
                                canReact={canReact}
                                onClear={() => clearReaction(active.id)}
                                onReact={(key) => react(active, key)}
                                onShowDetails={(trigger) => {
                                  reactionsReturn.current = trigger;
                                  setReactionsID(active.id);
                                  // MSG-SYNC-05B: opening "Reactions" on an
                                  // own message counts as having seen them.
                                  if (own && unseenReactionCount > 0) {
                                    acknowledgeReactions();
                                  }
                                }}
                                summary={reactions}
                              />
                            ) : (
                              <ChatReactionBadge summary={reactions} />
                            ))}
                          {/* MSG-UX-POLISH-01: the hover bar hangs off the
                              bubble's inner edge, not the far row end. */}
                          {!active && !selectMode && (
                            // MSG-SYNC-04: a recalled or removed message can be
                            // deleted for the viewer too.
                            <div
                              aria-label={t("conversations.messageActions", {
                                name: message.author.display_name,
                              })}
                              className="conversation-message__actions"
                              role="group"
                            >
                              <MessageActionButton
                                danger
                                label={t("chatActions.deleteForMe")}
                                onClick={() => hideForMe([message.id])}
                              >
                                <Trash2 />
                              </MessageActionButton>
                            </div>
                          )}
                          {active && !selectMode && (
                            <div
                              aria-label={t("conversations.messageActions", {
                                name: message.author.display_name,
                              })}
                              className="conversation-message__actions"
                              role="group"
                            >
                              {canReply && (
                                <MessageActionButton
                                  label={t("conversations.reply")}
                                  onClick={() => startReply(active)}
                                >
                                  <Reply />
                                </MessageActionButton>
                              )}
                              {canForward && (
                                <MessageActionButton
                                  label={t("chatActions.forward")}
                                  onClick={(trigger) =>
                                    startForward(active, trigger)
                                  }
                                >
                                  <Forward />
                                </MessageActionButton>
                              )}
                              <ChatMessageMoreMenu
                                actions={{
                                  onAskLavie: lavieQuotable
                                    ? () => askLavie(active, body)
                                    : undefined,
                                  onCopy: copyText
                                    ? () => void copyMessage(copyText)
                                    : undefined,
                                  onDetails: () => openDetails(message.id),
                                  onHide: () => hideForMe([message.id]),
                                  onRecall:
                                    removalKind && !confirming
                                      ? (trigger) => askDelete(active, trigger)
                                      : undefined,
                                  recallKind: removalKind ?? undefined,
                                  onRecreatePoll: recreateDraft
                                    ? () => openPollDialog(recreateDraft)
                                    : undefined,
                                  onSelectMany: () => startSelect(message.id),
                                  onTogglePin: canPinMessages
                                    ? () => togglePin(message.id)
                                    : undefined,
                                  onToggleStar: () => toggleStar(message.id),
                                }}
                                pinned={pinned}
                                starred={starred}
                              />
                            </div>
                          )}
                        </div>
                        <time
                          className={cx(
                            "conversation-message__time",
                            row.continued && "visually-hidden",
                          )}
                          dateTime={message.created_at}
                          title={formatter.format(created)}
                        >
                          {timeFormatter.format(created)}
                        </time>
                        {active && rowError?.messageID === message.id && (
                          <p
                            className="conversation-message__error"
                            role="alert"
                          >
                            {rowError.text}
                          </p>
                        )}
                        {active && confirming && (
                          <div
                            aria-label={t(
                              removalKind === "remove"
                                ? "conversations.moderateConfirm"
                                : "conversations.recallConfirm",
                            )}
                            className="conversation-message__confirm"
                            role="group"
                          >
                            <span>
                              {t(
                                removalKind === "remove"
                                  ? "conversations.moderateConfirm"
                                  : "conversations.recallConfirm",
                              )}
                            </span>
                            <Button
                              autoFocus
                              loading={deleteMessage.isPending}
                              loadingLabel={t(
                                removalKind === "remove"
                                  ? "conversations.moderating"
                                  : "conversations.recalling",
                              )}
                              onClick={() => confirmDelete(active)}
                              size="sm"
                              variant="danger"
                            >
                              {t(
                                removalKind === "remove"
                                  ? "conversations.moderateRemove"
                                  : "conversations.recall",
                              )}
                            </Button>
                            <Button
                              disabled={deleteMessage.isPending}
                              onClick={cancelDelete}
                              size="sm"
                              variant="secondary"
                            >
                              {t("conversations.editCancel")}
                            </Button>
                          </div>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}

          {!initialError && markRead.isError && (
            <div className="conversations-page__inline-error" role="alert">
              <span>{t("conversations.markReadError")}</span>
              <Button
                onClick={() => {
                  markRead.reset();
                  lastReadAttempt.current = null;
                  markNewestRead();
                }}
                size="sm"
                variant="secondary"
              >
                {t("state.retry")}
              </Button>
            </div>
          )}
        </div>
        {(awayFromLatest || contextMode) &&
          !initialError &&
          items.length > 0 && (
            <ChatScrollLatestButton
              onClick={scrollToLatest}
              unreadCapped={unreadCountCapped}
              unreadCount={unreadCount}
            />
          )}
        {/* MSG-SYNC-05C: only after the automatic acknowledgement failed —
            a manual retry that also jumps to the newest reacted message. */}
        {unseenReactionCount > 0 &&
          unseenAckKey !== null &&
          reactionAckFailed === unseenAckKey &&
          !initialError &&
          messages.isSuccess && (
            <ChatUnseenReactionsButton
              count={unseenReactionCount}
              onClick={openUnseenReactions}
              reactionKey={unseenReactions.key}
              stacked={(awayFromLatest || contextMode) && items.length > 0}
            />
          )}
      </div>

      <p className="visually-hidden" role="status">
        {actionFeedback}
      </p>
      {actionError && (
        <p className="conversations-page__form-error" role="alert">
          {actionError}
        </p>
      )}
      {threadNotice && (
        <div className="conversation-thread-notice">
          <span>{threadNotice.text}</span>
          <button
            className="conversation-composer__notice-action"
            onClick={() => undoHide(threadNotice.undoIDs)}
            ref={undoButton}
            type="button"
          >
            {t("chatActions.undo")}
          </button>
          <button
            aria-label={t("chatActions.dismiss")}
            className="conversation-composer__chip-close"
            onClick={() => {
              setThreadNotice(null);
              focusLater(
                (richMode ? richField.current : composer.current) ??
                  scroller.current,
              );
            }}
            type="button"
          >
            <X aria-hidden="true" />
          </button>
        </div>
      )}
      {selectMode && !initialError && (
        <ChatMultiSelectBar
          canForward={canForwardSelection}
          canRecall={canRecallSelection}
          confirmingRecall={bulkRecallConfirm}
          count={selectedRows.length}
          forwardOverLimit={selectionForward?.overLimit ?? false}
          onCancel={() => exitSelect()}
          onCancelRecall={() => setBulkRecallConfirm(false)}
          onConfirmRecall={() => void recallSelected()}
          onCopy={() => void copySelected()}
          onForward={forwardSelected}
          onHide={hideSelected}
          onRecall={() => setBulkRecallConfirm(true)}
          onStar={starSelected}
          recallPending={bulkRecallPending}
        />
      )}

      {canPostMessages && !messages.isPending && !initialError && (
        <form
          className="conversation-composer"
          onSubmit={submitMessage}
          ref={composerCard}
        >
          {replyTarget && (
            <div className="conversation-composer__reply">
              <Reply aria-hidden="true" />
              <div>
                <strong>
                  {t("conversations.replyingTo", {
                    name: replyTarget.authorName,
                  })}
                </strong>
                <span>{replyTarget.excerpt}</span>
              </div>
              <button
                aria-label={t("conversations.replyCancel")}
                className="conversation-composer__chip-close"
                onClick={() => {
                  setReplyTarget(null);
                  focusComposer();
                }}
                type="button"
              >
                <X aria-hidden="true" />
              </button>
            </div>
          )}
          {staged.length > 0 && (
            <div
              aria-label={t("conversations.attachmentsLabel")}
              className="conversation-composer__staged"
              role="group"
            >
              {staged.map((item) => (
                <div
                  className="conversation-staged"
                  data-status={item.status}
                  key={item.localID}
                >
                  <FileTypeIcon
                    fileName={item.name}
                    mediaType={item.mediaType}
                    size="sm"
                  />
                  <span className="conversation-staged__text">
                    <span className="conversation-staged__name">
                      {item.name}
                    </span>
                    <span className="conversation-staged__meta">
                      {item.status === "uploading"
                        ? t("conversations.attachUploading")
                        : item.status === "error"
                          ? t("conversations.attachFailed")
                          : formatAttachmentSize(item.size, language)}
                    </span>
                  </span>
                  {item.status === "error" && (
                    <button
                      aria-label={t("conversations.attachRetry", {
                        name: item.name,
                      })}
                      className="conversation-composer__chip-close"
                      onClick={() => {
                        const retry = { ...item, status: "uploading" as const };
                        updateStaged((current) =>
                          current.map((entry) =>
                            entry.localID === item.localID ? retry : entry,
                          ),
                        );
                        void uploadStaged(retry);
                      }}
                      type="button"
                    >
                      <RotateCcw aria-hidden="true" />
                    </button>
                  )}
                  <button
                    aria-label={t("conversations.attachRemove", {
                      name: item.name,
                    })}
                    className="conversation-composer__chip-close"
                    onClick={() => {
                      updateStaged((current) =>
                        current.filter(
                          (entry) => entry.localID !== item.localID,
                        ),
                      );
                      focusComposer();
                    }}
                    type="button"
                  >
                    <X aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          )}
          {richMode ? (
            <ChatRichComposer
              ariaDescribedBy={`conversation-composer-hint-${conversationID}`}
              ariaLabel={t("conversations.composerLabel")}
              disabled={sendMessage.isPending}
              editorRef={richField}
              handleRef={richEditor}
              id={`conversation-composer-${conversationID}`}
              initialMarkup={draft}
              menuClassName="conversation-mention-menu"
              onChange={updateDraft}
              onEscape={() => {
                if (!replyTarget) return false;
                setReplyTarget(null);
                return true;
              }}
              onPasteFiles={canUpload ? addFiles : undefined}
              onSubmit={() => composerCard.current?.requestSubmit()}
              placeholder={t("conversations.composerPlaceholder")}
              submitOnEnter={false}
              toolbarOpen={formatOpen}
              variant="conversation"
            />
          ) : (
            <>
              <label
                className="visually-hidden"
                htmlFor={`conversation-composer-${conversationID}`}
              >
                {t("conversations.composerLabel")}
              </label>
              {/* MSG-MENTION-BLUE-01: while the draft names a member, a mirror
              behind the transparent textarea paints "@Name" in blue. The
              textarea stays the only editable, focusable, readable element. */}
              <div
                className="conversation-composer__field"
                data-mentions={draftHasMention ? "true" : undefined}
              >
                {draftHasMention && (
                  <div
                    aria-hidden="true"
                    className="conversation-composer__mirror"
                    data-testid="conversation-composer-mirror"
                    ref={mentionMirror}
                  >
                    {composerPieces.map((piece, index) =>
                      piece.kind === "mention" ? (
                        <span className="conversation-mention" key={index}>
                          {piece.text}
                        </span>
                      ) : (
                        <span key={index}>{piece.text}</span>
                      ),
                    )}
                    {draft.endsWith("\n") ? "​" : null}
                  </div>
                )}
                <textarea
                  aria-describedby={`conversation-composer-hint-${conversationID}`}
                  disabled={sendMessage.isPending}
                  id={`conversation-composer-${conversationID}`}
                  onChange={(event) => {
                    updateDraft(event.target.value);
                    selection.current = {
                      end: event.target.selectionEnd,
                      start: event.target.selectionStart,
                    };
                  }}
                  onKeyDown={handleComposerKeyDown}
                  onPaste={onComposerPaste}
                  onScroll={syncMentionMirror}
                  onSelect={rememberSelection}
                  placeholder={t("conversations.composerPlaceholder")}
                  ref={composer}
                  rows={1}
                  spellCheck={draftHasMention ? false : undefined}
                  value={draft}
                />
              </div>
            </>
          )}
          {validationError && (
            <p className="conversations-page__form-error" role="alert">
              {validationError}
            </p>
          )}
          {sendMessage.isError && (
            <p className="conversations-page__form-error" role="alert">
              {messageMutationError(sendMessage.error, t)}
            </p>
          )}
          {stickerFailure && (
            <div
              className="conversation-composer__notice"
              data-tone="error"
              role="alert"
            >
              <span>
                {t("conversations.stickerSendFailed", {
                  label: chatStickerLabel(
                    stickerFailure.sticker.labels,
                    language,
                  ),
                })}{" "}
                {stickerSend.error
                  ? messageMutationError(stickerSend.error, t)
                  : null}
              </span>
              <button
                className="conversation-composer__notice-action"
                disabled={stickerSend.isPending}
                onClick={() =>
                  sendSticker(
                    stickerFailure.sticker,
                    stickerFailure.clientMessageID,
                  )
                }
                type="button"
              >
                {t("media.chat.sticker.retry")}
              </button>
              <button
                aria-label={t("conversations.screenshotDismiss")}
                className="conversation-composer__chip-close"
                onClick={() => setStickerFailure(null)}
                type="button"
              >
                <X aria-hidden="true" />
              </button>
            </div>
          )}
          {cardNotice && (
            <div className="conversation-composer__notice" role="status">
              <span>{cardNotice}</span>
              <button
                aria-label={t("conversations.screenshotDismiss")}
                className="conversation-composer__chip-close"
                onClick={() => setCardNotice(null)}
                type="button"
              >
                <X aria-hidden="true" />
              </button>
            </div>
          )}
          {screenshot.phase === "countdown" && (
            <div className="conversation-composer__notice" role="status">
              <span>
                {t("conversations.screenshotCountdown", {
                  seconds: screenshot.countdown,
                })}
              </span>
              <button
                className="conversation-composer__notice-action"
                onClick={screenshot.cancelCountdown}
                type="button"
              >
                {t("conversations.screenshotCancel")}
              </button>
            </div>
          )}
          {screenshot.failedMode && (
            <div
              className="conversation-composer__notice"
              data-tone="error"
              role="alert"
            >
              <span>{t("conversations.screenshotFailed")}</span>
              <button
                className="conversation-composer__notice-action"
                onClick={() => {
                  const mode = screenshot.failedMode;
                  if (mode) screenshot.start(mode);
                }}
                type="button"
              >
                {t("conversations.screenshotRetry")}
              </button>
              <button
                aria-label={t("conversations.screenshotDismiss")}
                className="conversation-composer__chip-close"
                onClick={screenshot.dismissFailure}
                type="button"
              >
                <X aria-hidden="true" />
              </button>
            </div>
          )}
          <div className="conversation-composer__toolbar">
            <div className="conversation-composer__tools">
              <button
                aria-label={t("chatFormat.toggle")}
                aria-pressed={formatOpen}
                className="conversation-composer__tool conversation-composer__format"
                data-tooltip={t("chatFormat.toggle")}
                disabled={sendMessage.isPending}
                onClick={toggleFormatting}
                type="button"
              >
                <PenLine aria-hidden="true" />
              </button>
              <ChatExpressionPicker
                boundaryRef={composerCard}
                composerRef={richMode ? richField : composer}
                disabled={sendMessage.isPending}
                onOpenChange={setEmojiOpen}
                onSelectEmoji={(emoji) => insertIntoDraft(emoji, false)}
                onSendSticker={(sticker) => sendSticker(sticker)}
                open={emojiOpen}
                recentScope={recentScope}
                tenantID={tenantID}
              />
              <Menu>
                <MenuTrigger asChild>
                  <button
                    aria-label={t("conversations.mention")}
                    className="conversation-composer__tool"
                    data-tooltip={t("conversations.mention")}
                    disabled={sendMessage.isPending}
                    onPointerDown={rememberSelection}
                    type="button"
                  >
                    <AtSign aria-hidden="true" />
                  </button>
                </MenuTrigger>
                <MenuContent
                  align="start"
                  className="conversation-mention-menu"
                  onCloseAutoFocus={(event) => {
                    if (mentionInserted.current) {
                      event.preventDefault();
                      mentionInserted.current = false;
                      focusComposer();
                    }
                  }}
                  side="top"
                >
                  {mentionCandidates.length > 0 ? (
                    mentionCandidates.map((candidate) => (
                      <MenuItem
                        key={candidate.userID}
                        onSelect={() => {
                          mentionInserted.current = true;
                          insertIntoDraft(`@${candidate.name} `, true);
                        }}
                      >
                        <PersonAvatar size="xs" src={candidate.avatarURL} />
                        <span>{candidate.name}</span>
                      </MenuItem>
                    ))
                  ) : (
                    <MenuItem disabled>
                      {t("conversations.mentionEmpty")}
                    </MenuItem>
                  )}
                </MenuContent>
              </Menu>
              {canUpload && captureSupported && (
                <ComposerCaptureMenu
                  busy={
                    screenshot.phase === "picking" ||
                    screenshot.phase === "countdown"
                  }
                  disabled={sendMessage.isPending}
                  fullReason={fullReason}
                  onCapture={screenshot.start}
                />
              )}
              {(canUpload || classID) && (
                <ComposerFileMenu
                  canUpload={canUpload}
                  classID={classID}
                  disabled={sendMessage.isPending}
                  fullReason={fullReason}
                  onPickFromDevice={() => fileInput.current?.click()}
                />
              )}
              {canUpload && (
                <input
                  accept={CHAT_FILE_ACCEPT}
                  data-testid="conversation-file-input"
                  hidden
                  multiple
                  onChange={onPickFiles}
                  ref={fileInput}
                  type="file"
                />
              )}
              <button
                aria-label={t("conversations.contactCard")}
                className="conversation-composer__tool"
                data-tooltip={t("conversations.contactCard")}
                disabled={sendMessage.isPending}
                onClick={() => openCardDialog("contact")}
                type="button"
              >
                <IdCardIcon />
              </button>
              {canShareInstantClass && (
                <button
                  aria-label={t("conversations.instantClass")}
                  className="conversation-composer__tool"
                  data-tooltip={t("conversations.instantClass")}
                  disabled={sendMessage.isPending}
                  onClick={() => openCardDialog("class")}
                  type="button"
                >
                  <ClassroomIcon />
                </button>
              )}
              {canCreatePolls && (
                // MSG-SYNC-03 (D3/D4): class and room chats only.
                <button
                  aria-label={t("chatActions.pollCreate")}
                  className="conversation-composer__tool"
                  data-tooltip={t("chatActions.pollCreate")}
                  disabled={sendMessage.isPending}
                  onClick={() => openPollDialog()}
                  type="button"
                >
                  <BarChart3 aria-hidden="true" />
                </button>
              )}
            </div>
            <div className="conversation-composer__end">
              <span
                className="visually-hidden"
                id={`conversation-composer-hint-${conversationID}`}
              >
                {t("conversations.composerHint")}
              </span>
              {sentFeedback && (
                <span className="conversation-composer__success" role="status">
                  <Check aria-hidden="true" />
                  {t("conversations.messageSent")}
                </span>
              )}
              <Button
                className="conversation-composer__send"
                data-ready={hasContent ? "true" : "false"}
                leadingIcon={<SendHorizontal />}
                loading={sendMessage.isPending}
                loadingLabel={t("conversations.messageSending")}
                type="submit"
              >
                {sendMessage.isError
                  ? t("conversations.messageRetry")
                  : t("conversations.messageSend")}
              </Button>
            </div>
          </div>
        </form>
      )}

      {!canPostMessages && readOnlyNotice && (
        <div className="conversation-composer-locked">
          <Lock aria-hidden="true" />
          <p role="status">{readOnlyNotice}</p>
        </div>
      )}
      {dragging && (
        <div aria-hidden="true" className="conversation-messages__drop">
          {t("conversations.dropFiles")}
        </div>
      )}
      {screenshot.frame && (
        <ScreenshotEditor
          capture={screenshot.frame}
          onCancel={screenshot.cancelEditor}
          onConfirm={screenshot.confirm}
          onRetake={screenshot.retake}
          returnFocus={focusComposer}
        />
      )}
      {cardDialog === "contact" && (
        <ContactCardDialog
          actorAvatarURL={actorAvatarURL}
          actorID={actorID}
          avatar={(_name, _seed, avatarURL) => (
            <PersonAvatar size="xs" src={avatarURL} />
          )}
          onClose={() => setCardDialog(null)}
          onSend={sendContactCard}
          tenantID={tenantID}
        />
      )}
      {cardDialog === "class" && (
        <InstantClassDialog
          onClose={() => setCardDialog(null)}
          onCreate={createInstantClass}
        />
      )}
      {pollDialogOpen && canCreatePolls && (
        <ChatPollDialog
          canPin={canPinMessages}
          describeError={(error) =>
            error instanceof Error
              ? messageMutationError(error, t)
              : t("conversations.messageSendError")
          }
          initialDraft={pollDraft ?? undefined}
          onClose={() => setPollDialogOpen(false)}
          onCreate={createPoll}
          returnFocus={() => {
            const target = pollReturn.current;
            pollReturn.current = null;
            (target?.isConnected ? target : composer.current)?.focus();
          }}
        />
      )}
      {detailsRow && (
        <ChatMessageDetailsDialog
          authorName={detailsRow.message.author.display_name}
          contentKinds={contentKinds(detailsRow.message, detailsRow.row)}
          createdAt={detailsRow.message.created_at}
          editedAt={detailsRow.message.edited_at}
          formatter={formatter}
          onClose={() => setDetailsID(null)}
          pinned={detailsRow.message.pinned !== undefined}
          reactions={reactionSummary(detailsRow.message).mine?.counts ?? []}
          returnFocus={() => {
            const target = detailsReturn.current;
            detailsReturn.current = null;
            if (target?.isConnected) target.focus();
          }}
          starred={starredSet.has(detailsRow.message.id)}
        />
      )}
      {reactionsRow && reactionsSummary && reactionsSummary.total > 0 && (
        <ChatReactionDetailsDialog
          authorName={reactionsRow.message.author.display_name}
          avatar={(avatarURL) => <PersonAvatar size="sm" src={avatarURL} />}
          conversationID={conversationID}
          key={reactionsRow.message.id}
          messageID={reactionsRow.message.id}
          onClear={() => {
            const id = reactionsRow.message.id;
            // The badge goes away with the last reaction; land on the
            // message's reaction button instead.
            const trigger = scroller.current?.querySelector<HTMLElement>(
              `li[data-message-id="${id}"] .conversation-reaction-trigger`,
            );
            reactionsReturn.current = null;
            clearReaction(id);
            setReactionsID(null);
            focusLater(trigger ?? scroller.current);
          }}
          onClose={() => setReactionsID(null)}
          onGone={() => {
            setReactionsID(null);
            setActionFeedback(t("chatActions.reactionMessageGone"));
          }}
          returnFocus={() => {
            const target = reactionsReturn.current;
            reactionsReturn.current = null;
            if (target?.isConnected) target.focus();
          }}
          summary={reactionsSummary}
          tenantID={tenantID}
        />
      )}
      {(forwardBatch ?? (forwardRow && forwardPayload)) && (
        <ChatForwardDialog
          avatar={(target) => (
            <ConversationAvatar
              conversation={target}
              coverTheme={
                target.class_id
                  ? coverThemeFor(
                      classroomPreferences.preferences,
                      target.class_id,
                    )
                  : undefined
              }
              size="sm"
            />
          )}
          items={
            forwardBatch?.items ??
            (forwardRow && forwardPayload
              ? [
                  {
                    authorName: forwardRow.message.author.display_name,
                    excerpt: messageExcerpt(forwardRow.message, forwardRow.row),
                    id: forwardRow.message.id,
                    payload: forwardPayload,
                  },
                ]
              : [])
          }
          key={forwardBatch ? "batch" : (forwardID ?? "single")}
          onClose={(summary) => {
            if (!forwardBatch) {
              setForwardID(null);
              return;
            }
            setForwardBatch(null);
            // MSG-SYNC-05B: once the batch reached a conversation, the
            // selection has done its job.
            if (summary.delivered > 0) exitSelect();
          }}
          returnFocus={() => {
            const target = forwardReturn.current;
            forwardReturn.current = null;
            if (target?.isConnected) target.focus();
          }}
          skippedCount={forwardBatch?.skippedCount ?? 0}
          tenantID={tenantID}
        />
      )}
      {votersID && votersPoll && (
        <ChatPollVotersDialog
          avatar={(avatarURL) => <PersonAvatar size="sm" src={avatarURL} />}
          conversationID={conversationID}
          key={votersID}
          messageID={votersID}
          onClose={() => setVoters(null)}
          poll={votersPoll}
          returnFocus={() => {
            if (voters?.trigger.isConnected) voters.trigger.focus();
          }}
          tenantID={tenantID}
        />
      )}
      {!initialError && (
        <ChatBoardPanel
          avatar={(avatarURL) => <PersonAvatar size="sm" src={avatarURL} />}
          formatTime={(value) => {
            const date = new Date(value);
            return t("chatActions.boardTime", {
              date: boardDateFormatter.format(date),
              time: timeFormatter.format(date),
            });
          }}
          memberPinSetting={memberPinSetting}
          onCreatePoll={canCreatePolls ? () => openPollDialog() : undefined}
          onOpenChange={setBoardOpen}
          onUnpin={canPinMessages ? unpin : undefined}
          onUnstar={unstar}
          onViewOriginal={jumpToMessage}
          open={boardOpen}
          pins={{
            entries: boardPins,
            forbidden: sharedForbidden(pins.error),
            onRetry: () => void pins.refetch(),
            status: pins.isPending
              ? "pending"
              : pins.isError
                ? "error"
                : "success",
          }}
          polls={
            isDirect
              ? null
              : {
                  entries: boardPolls,
                  forbidden: sharedForbidden(polls.error),
                  hasMore: polls.hasNextPage,
                  loadingMore: polls.isFetchingNextPage,
                  onLoadMore: () => void polls.fetchNextPage(),
                  onRetry: () =>
                    void (polls.data && polls.hasNextPage
                      ? polls.fetchNextPage()
                      : polls.refetch()),
                  status: polls.isPending
                    ? "pending"
                    : polls.isError
                      ? "error"
                      : "success",
                }
          }
          returnFocus={() => boardButton.current?.focus()}
          starred={{
            entries: boardStars,
            forbidden: sharedForbidden(starredMessages.error),
            hasMore: starredMessages.hasNextPage,
            loadingMore: starredMessages.isFetchingNextPage,
            onLoadMore: () => void starredMessages.fetchNextPage(),
            onRetry: () =>
              void (starredMessages.data && starredMessages.hasNextPage
                ? starredMessages.fetchNextPage()
                : starredMessages.refetch()),
            status: starredMessages.isPending
              ? "pending"
              : starredMessages.isError
                ? "error"
                : "success",
          }}
        />
      )}
    </section>
  );
}

/** MSG-SYNC-05B: why the class pin switch could not be saved. */
function memberPinsErrorKey(
  error: unknown,
):
  | "chatActions.boardMemberPinsError"
  | "chatActions.boardMemberPinsForbidden"
  | "chatActions.boardMemberPinsReadOnly" {
  if (error instanceof APIRequestError) {
    if (error.problem?.code === "conversation_read_only") {
      return "chatActions.boardMemberPinsReadOnly";
    }
    if (error.status === 403) return "chatActions.boardMemberPinsForbidden";
  }
  return "chatActions.boardMemberPinsError";
}

/** The server's content kind of an active message. */
function messageContentKind(message: ActiveMessage): MessageContentKind {
  if (message.poll) return "poll";
  // LAVIE-04B: a shared Lavie answer or artifact (its text is empty).
  if (message.lavie_share) return "lavie_share";
  if (message.embed) return message.embed.kind;
  return !message.content.trim() && (message.attachments?.length ?? 0) > 0
    ? "attachment"
    : "text";
}

/** The server's excerpt is the first 240 characters (a poll's question). */
const PIN_EXCERPT_CHARACTERS = 240;

/**
 * MSG-SYNC-03: what the pinned strip shows for a message it does not list
 * yet, shaped like a GET …/pins item.
 */
function pinPreview(
  message: ActiveMessage,
): Omit<PinnedMessageItem, "pinned_at" | "pinned_by"> {
  return {
    attachment_count: message.attachments?.length ?? 0,
    author: message.author,
    created_at: message.created_at,
    excerpt: [
      ...(message.poll?.question ??
        message.lavie_share?.title ??
        message.content),
    ]
      .slice(0, PIN_EXCERPT_CHARACTERS)
      .join(""),
    kind: messageContentKind(message),
    message_id: message.id,
    sequence: message.sequence,
  };
}

/** MSG-SYNC-01: what an original without text of its own reads as. */
function replyFallbackExcerpt(
  reference: MessageReplyReference,
  t: Translate,
): string {
  const placeholder = contentKindPlaceholderKey(reference.kind);
  if (placeholder) return t(placeholder);
  if (
    reference.kind === "attachment" ||
    (reference.attachment_count ?? 0) > 0
  ) {
    return t("conversations.replyAttachment");
  }
  return "";
}

const noHiddenReplyOriginal: ReadonlySet<string> = new Set();

const replyStateLabelKeys = {
  hidden: "conversations.replyHiddenForYou",
  moderated: "conversations.replyModerated",
  recalled: "conversations.replyRecalled",
} as const;

/**
 * MSG-SYNC-01: the quote of a reply-by-ID message. An active original is a
 * button that jumps to it; a recalled, removed or self-deleted original only
 * says so (no former content, no button).
 */
function MessageReplyQuote({
  legacy = false,
  onOpen,
  view,
}: {
  /** MSG-SYNC-05C: a historical `> Name: excerpt` quote matched locally. */
  legacy?: boolean;
  /** Absent while selecting messages, where a click toggles the row. */
  onOpen?: (messageID: string) => void;
  view: ReplyQuoteView;
}) {
  const { t } = useI18n();
  if (view.kind !== "active") {
    return (
      <blockquote
        className="conversation-message__quote conversation-message__quote--unavailable"
        data-reply-state={view.kind}
      >
        <span className="visually-hidden">
          {t("conversations.quotePrefix")}:{" "}
        </span>
        <em>{t(replyStateLabelKeys[view.kind])}</em>
      </blockquote>
    );
  }
  const content = (
    <>
      {view.author && <strong>{view.author}</strong>}
      <span>{view.excerpt}</span>
    </>
  );
  if (!onOpen) {
    return (
      <blockquote className="conversation-message__quote">
        <span className="visually-hidden">
          {t("conversations.quotePrefix")}:{" "}
        </span>
        {content}
      </blockquote>
    );
  }
  return (
    <button
      aria-label={t("conversations.replyQuoteOpen", {
        excerpt: view.excerpt,
        name: view.author,
      })}
      className="conversation-message__quote conversation-message__quote--link"
      data-reply-source={legacy ? "legacy" : undefined}
      onClick={() => onOpen(view.messageID)}
      type="button"
    >
      {content}
    </button>
  );
}

function MessageActionButton({
  children,
  danger = false,
  disabled = false,
  label,
  onClick,
}: {
  children: ReactNode;
  danger?: boolean;
  disabled?: boolean;
  label: string;
  onClick: (trigger: HTMLButtonElement) => void;
}) {
  return (
    <button
      aria-label={label}
      className={cx(
        "conversation-message__action",
        danger && "conversation-message__action--danger",
      )}
      data-tooltip={label}
      disabled={disabled}
      onClick={(event) => onClick(event.currentTarget)}
      type="button"
    >
      <span aria-hidden="true">{children}</span>
    </button>
  );
}

function MessageAttachments({
  attachments,
  tenantID,
}: {
  attachments: readonly MessageAttachment[];
  tenantID: string;
}) {
  const { language, t } = useI18n();
  const [previews, setPreviews] = useState<Record<string, string>>({});
  const [loadingID, setLoadingID] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const objectURLs = useRef<string[]>([]);

  useEffect(
    () => () => {
      for (const url of objectURLs.current) {
        URL.revokeObjectURL(url);
      }
      objectURLs.current = [];
    },
    [],
  );

  const open = async (attachment: MessageAttachment) => {
    setFailed(false);
    setLoadingID(attachment.id);
    try {
      const blob = await fetchConversationAttachmentBlob(
        tenantID,
        attachment.conversation_id,
        attachment.id,
      );
      const url = URL.createObjectURL(blob);
      objectURLs.current.push(url);
      if (attachment.kind === "image") {
        setPreviews((current) => ({ ...current, [attachment.id]: url }));
      } else {
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = attachment.display_name;
        anchor.rel = "noopener";
        document.body.append(anchor);
        anchor.click();
        anchor.remove();
      }
    } catch {
      setFailed(true);
    } finally {
      setLoadingID(null);
    }
  };

  return (
    <div
      aria-label={t("conversations.attachmentsLabel")}
      className="conversation-message__attachments"
      role="group"
    >
      {attachments.map((attachment) => {
        const preview = previews[attachment.id];
        if (preview) {
          return (
            <a
              className="conversation-attachment conversation-attachment--image"
              href={preview}
              key={attachment.id}
              rel="noopener noreferrer"
              target="_blank"
            >
              <img alt={attachment.display_name} src={preview} />
            </a>
          );
        }
        return (
          <button
            aria-busy={loadingID === attachment.id || undefined}
            aria-label={t("conversations.attachmentOpen", {
              name: attachment.display_name,
            })}
            className="conversation-attachment"
            disabled={loadingID === attachment.id}
            key={attachment.id}
            onClick={() => void open(attachment)}
            type="button"
          >
            <FileTypeIcon
              fileName={attachment.display_name}
              mediaType={attachment.media_type}
              size="sm"
            />
            <span className="conversation-attachment__text">
              <span className="conversation-attachment__name">
                {attachment.display_name}
              </span>
              <span className="conversation-attachment__size">
                {formatAttachmentSize(attachment.size_bytes, language)}
              </span>
            </span>
          </button>
        );
      })}
      {failed && (
        <p className="conversation-message__error" role="alert">
          {t("conversations.attachmentError")}
        </p>
      )}
    </div>
  );
}

function ConversationWelcome({
  conversation,
  coverTheme,
}: {
  conversation?: Conversation;
  coverTheme?: ClassCoverTheme;
}) {
  const { t } = useI18n();
  const classID =
    conversation?.kind === "class" && conversation.class_status !== "archived"
      ? conversation.class_id
      : undefined;

  if (conversation && classID) {
    return (
      <div className="conversation-welcome conversation-welcome--class">
        <h4 className="conversation-welcome__title">
          {t("conversations.welcomeClassTitle")}
        </h4>
        <p className="visually-hidden">
          {t("conversations.messagesEmptyTitle")}.{" "}
          {t("conversations.messagesEmptyDescription")}
        </p>
        <ul className="conversation-welcome__actions">
          <li>
            <Link
              className="conversation-welcome__action"
              to={`/app/classrooms/${classID}?tab=members`}
            >
              <span aria-hidden="true" className="conversation-welcome__icon">
                <UserPlus />
              </span>
              <span className="conversation-welcome__text">
                <strong>{t("conversations.welcomeMembersTitle")}</strong>
                <span>{t("conversations.welcomeMembersDescription")}</span>
              </span>
              <ChevronRight
                aria-hidden="true"
                className="conversation-welcome__chevron"
              />
            </Link>
          </li>
          <li>
            <Link
              className="conversation-welcome__action"
              to={`/app/classrooms/${classID}`}
            >
              <span aria-hidden="true" className="conversation-welcome__icon">
                <CalendarClock />
              </span>
              <span className="conversation-welcome__text">
                <strong>{t("conversations.welcomeSessionsTitle")}</strong>
                <span>{t("conversations.welcomeSessionsDescription")}</span>
              </span>
              <ChevronRight
                aria-hidden="true"
                className="conversation-welcome__chevron"
              />
            </Link>
          </li>
        </ul>
      </div>
    );
  }

  const description =
    conversation?.kind === "direct"
      ? t("conversations.welcomeDirectDescription")
      : conversation?.kind === "room"
        ? t("conversations.welcomeRoomDescription")
        : t("conversations.messagesEmptyDescription");
  return (
    <div className="conversation-welcome">
      {conversation ? (
        <ConversationAvatar
          conversation={conversation}
          coverTheme={coverTheme}
          size="lg"
        />
      ) : (
        <span aria-hidden="true" className="conversation-welcome__glyph">
          <MessageCircle />
        </span>
      )}
      <h4 className="conversation-welcome__title">
        {t("conversations.messagesEmptyTitle")}
      </h4>
      <p className="conversation-welcome__description">{description}</p>
    </div>
  );
}

function dayKey(value: Date, timeZone: string) {
  return new Intl.DateTimeFormat("en-CA", {
    day: "2-digit",
    month: "2-digit",
    timeZone,
    year: "numeric",
  }).format(value);
}

function buildMessageRows(
  items: readonly Message[],
  {
    language,
    locale,
    t,
    timeZone,
  }: {
    language: "vi" | "en";
    locale: string;
    t: Translate;
    timeZone: string;
  },
): MessageRow[] {
  const now = new Date();
  const todayKey = dayKey(now, timeZone);
  const yesterdayKey = dayKey(
    new Date(now.getTime() - 24 * 60 * 60 * 1000),
    timeZone,
  );
  const dayFormatter = new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: language === "vi" ? "numeric" : "long",
    timeZone,
    weekday: "long",
    year: "numeric",
  });
  const rows: MessageRow[] = [];
  let previous: { key: string; message: Message; time: number } | null = null;
  for (const message of items) {
    const created = new Date(message.created_at);
    const time = created.getTime();
    const key = dayKey(created, timeZone);
    const newDay = !previous || previous.key !== key;
    const grouped =
      !newDay &&
      previous !== null &&
      previous.message.state === "active" &&
      message.state === "active" &&
      previous.message.author.user_id === message.author.user_id &&
      time - previous.time >= 0 &&
      time - previous.time <= GROUP_WINDOW_MS;
    const previousRow = rows[rows.length - 1];
    if (grouped && previousRow) {
      previousRow.continued = true;
    }
    rows.push({
      continued: false,
      dayLabel: newDay
        ? key === todayKey
          ? t("conversations.today")
          : key === yesterdayKey
            ? t("conversations.yesterday")
            : dayFormatter.format(created)
        : null,
      grouped,
      message,
      parsed: message.state === "active" ? parseMessageQuote(message) : null,
      legacyPoll:
        message.state === "active" && !message.poll
          ? parseChatPoll(message.content)
          : null,
    });
    previous = { key, message, time };
  }
  return rows;
}

function normalizeDraft(value: string) {
  return value.replaceAll("\r\n", "\n").replaceAll("\r", "\n").trim();
}

/**
 * MSG-SYNC-01: the 24-hour recall window (409) and missing moderation
 * authority (403) explain themselves instead of a generic failure.
 */
function removalProblemText(error: unknown, t: Translate): string | null {
  if (!(error instanceof APIRequestError)) return null;
  if (error.problem?.code === "message_recall_window_expired") {
    return t("conversations.recallWindowExpired");
  }
  if (error.problem?.code === "message_moderation_forbidden") {
    return t("conversations.moderationForbidden");
  }
  return null;
}

function rowMutationError(
  error: Error,
  fallback: "conversations.moderateError" | "conversations.recallError",
  t: Translate,
) {
  const removal = removalProblemText(error, t);
  if (removal) return removal;
  if (error instanceof APIRequestError) {
    if (error.status === 409) {
      return t("conversations.editConflict");
    }
    if (error.status === 403) {
      return t("conversations.messageSendForbidden");
    }
    if (error.status === 404) {
      return t("conversations.messageSendUnavailable");
    }
    if (error.status === 429) {
      return t("conversations.messageSendRateLimited");
    }
  }
  return t(fallback);
}

function messageMutationError(error: Error, t: Translate) {
  if (error instanceof APIRequestError) {
    // MSG-SYNC-01: the original was recalled or removed while replying.
    if (error.problem?.code === "reply_target_unavailable") {
      return t("conversations.replyTargetUnavailable");
    }
    if (error.status === 403) {
      return t("conversations.messageSendForbidden");
    }
    if (error.status === 404) {
      return t("conversations.messageSendUnavailable");
    }
    if (error.status === 409) {
      return t("conversations.messageSendConflict");
    }
    if (error.status === 429) {
      return t("conversations.messageSendRateLimited");
    }
  }
  return t("conversations.messageSendError");
}
