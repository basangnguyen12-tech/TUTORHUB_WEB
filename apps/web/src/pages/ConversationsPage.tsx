// Tệp ConversationsPage.tsx cài đặt trang Nhắn tin & Cộng tác thời gian thực (/app/messages):
//   - Cột trái: lối vào Lavie AI ghim đầu danh sách, tìm kiếm hội thoại, bộ lọc Tất cả/Chưa đọc/Phân loại,
//     gom các buổi học đã kết thúc gọn dưới dòng lớp học tương ứng và hiển thị chấm xanh / huy hiệu hoạt động gần đây.
//   - Khung giữa & cột phải: luồng tin nhắn đồng bộ tăng dần, thanh công cụ soạn thảo giàu định dạng, Bảng tin nhóm và Panel thông tin hội thoại.

import { useQueryClient, type InfiniteData } from "@tanstack/react-query";
import {
  APIRequestError,
  type Conversation,
  type Message,
  type MessagePage,
  type TenantCapabilities,
} from "@tutorhub/api-client";
import {
  Button,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
  EmptyState,
  ErrorState,
  ForbiddenState,
  IconButton,
  Menu,
  MenuCheckboxItem,
  MenuContent,
  MenuItem,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuSub,
  MenuSubContent,
  MenuSubTrigger,
  MenuTrigger,
  Skeleton,
  SkeletonGroup,
  TextField,
} from "@tutorhub/ui";
import {
  ArrowLeft,
  ArrowUpRight,
  BellOff,
  ChevronDown,
  Mail,
  MoreHorizontal,
  PanelRight,
  Pin,
  RefreshCw,
  School,
  SquarePen,
  Trash2,
  Video,
} from "lucide-react";
import {
  Fragment,
  lazy,
  Suspense,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type FocusEvent,
  type FormEvent,
  type KeyboardEvent,
  type MouseEvent,
  type RefObject,
} from "react";
import { Link, NavLink, useMatch, useNavigate, useParams } from "react-router";
import {
  type ClassCoverTheme,
  useClassroomPreferences,
} from "../app/classroomPreferences";
import {
  compactConversationTime,
  conversationFilters,
  filterConversations,
  isConversationDeletedFromList,
  partitionEndedRoomConversations,
  groupEndedRoomsByClass,
  partitionPinnedConversations,
  roomSessionDate,
  useConversationPreferences,
  type ConversationFilter,
  type ConversationListSection,
  type ConversationMuteDuration,
} from "../app/conversationPreferences";
import { useConversationInfoPanelState } from "../app/conversationInfo";
import { conversationDisplayTitle } from "../app/conversationNickname";
import {
  conversationCreationAvailability,
  conversationQueryKeys,
  useConversation,
  useConversations,
  useCreateDirectConversation,
  useMarkConversationListRead,
} from "../app/conversations";
import { useI18n, type TranslationKey } from "../app/i18n";
import {
  isPeerOnline,
  peerPresenceBadge,
  peerPresenceLine,
  useConversationPresenceHeartbeat,
  useConversationPresenceSettings,
  useUpdateConversationPresence,
} from "../app/presence";
import { useSession } from "../app/session";
import {
  useTenantCapabilities,
  type TenantOperationAvailability,
} from "../app/tenantCapabilities";
import { shouldConcealTenantScopedData } from "../app/tenantDataAccess";
import { ConversationInfoPanel } from "../components/ConversationInfoPanel";
import {
  ConversationAvatar,
  ConversationMessages,
  type ConversationThreadControls,
} from "../components/ConversationMessages";
import {
  contentKindExcerpt,
  contentKindPlaceholderKey,
  parseMessageQuote,
  parseQuotedMessage,
} from "../components/ConversationQuote";
import { ChatUnseenReactionLine } from "../features/chat-actions/ChatUnseenReactionLine";
import { chatPollSummary } from "../features/chat-actions/chatPoll";
import { useMenuAfterClose } from "../features/chat-actions/useMenuAfterClose";
import { chatMarkupToPlainText } from "../features/chat-format/chatMarkup";
import { cardPreviewText } from "../components/conversation-composer/composerCards";
import { SearchField } from "../components/SearchField";
import { TenantOperationNotice } from "../components/TenantOperationNotice";
import { lavieEnabled } from "../features/lavie/lavieAccess";
import { LaviePinnedEntry, LavieRoute } from "../features/lavie/LavieEntry";
import "./ConversationsPage.css";

const MessagesWelcomeCarousel = lazy(
  () => import("../features/messages-welcome/MessagesWelcomeCarousel"),
);

const welcomePaneQuery = "(min-width: 860px)";

function subscribeWelcomePane(onChange: () => void) {
  if (typeof window.matchMedia !== "function") {
    return () => undefined;
  }
  const query = window.matchMedia(welcomePaneQuery);
  query.addEventListener?.("change", onChange);
  return () => query.removeEventListener?.("change", onChange);
}

function welcomePaneSnapshot() {
  return (
    typeof window.matchMedia === "function" &&
    window.matchMedia(welcomePaneQuery).matches
  );
}

function welcomePaneServerSnapshot() {
  return false;
}

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const filterLabels: Record<ConversationFilter, TranslationKey> = {
  all: "conversations.filterAll",
  class: "conversations.filterClass",
  direct: "conversations.filterDirect",
  room: "conversations.filterRoom",
  unread: "conversations.filterUnread",
};

const muteOptions: readonly {
  duration: ConversationMuteDuration;
  label: TranslationKey;
}[] = [
  { duration: "1h", label: "conversations.mute1h" },
  { duration: "4h", label: "conversations.mute4h" },
  { duration: "8am", label: "conversations.mute8am" },
  { duration: "forever", label: "conversations.muteForever" },
];

function kindLabelKey(kind: Conversation["kind"]): TranslationKey {
  return kind === "class"
    ? "conversations.classKind"
    : kind === "room"
      ? "conversations.roomKind"
      : "conversations.directKind";
}

const sessionPreviewLimit = 5;

const CONVERSATION_LIST_REFRESH_MS = 15_000;

function cachedNewestMessage(
  data: InfiniteData<MessagePage> | undefined,
): Message | undefined {
  return data?.pages[0]?.items.reduce<Message | undefined>(
    (newest, item) =>
      !newest || item.sequence > newest.sequence ? item : newest,
    undefined,
  );
}

// ConversationsPage điều phối toàn bộ bố cục 3 cột của phân hệ Tin nhắn, đồng bộ tin mới, nhịp trạng thái hoạt động và chuyển đổi sang Lavie AI.
export function ConversationsPage() {
  const { conversationId } = useParams();
  const lavieActive = useMatch("/app/messages/lavie/*") !== null;
  const { language, t } = useI18n();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const session = useSession();
  const tenantID = session.currentUser?.active_tenant?.id;
  const actorID = session.currentUser?.user.id ?? "";
  const conversations = useConversations(tenantID, true, {
    refetchInterval: CONVERSATION_LIST_REFRESH_MS,
  });
  const capabilities = useTenantCapabilities(tenantID, Boolean(tenantID));
  const createAvailability = conversationCreationAvailability(capabilities);
  const createDirect = useCreateDirectConversation(tenantID);
  const conversationPreferences = useConversationPreferences(
    tenantID,
    actorID || undefined,
  );
  const hiddenThroughSequence = conversationId
    ? conversationPreferences.deletionOf(conversationId)?.lastSequence
    : undefined;
  const conversation = useConversation(tenantID, conversationId, {
    afterSequence: hiddenThroughSequence,
  });
  useConversationPresenceHeartbeat(tenantID);
  const presenceSettings = useConversationPresenceSettings(tenantID);
  const updatePresence = useUpdateConversationPresence(tenantID);
  const sharePresence = presenceSettings?.share_presence ?? true;
  const classroomPreferences = useClassroomPreferences(
    tenantID,
    actorID || undefined,
  );
  const [createOpen, setCreateOpen] = useState(false);
  const [targetEmail, setTargetEmail] = useState("");
  const [emailError, setEmailError] = useState<string | null>(null);
  const [createdTitle, setCreatedTitle] = useState<string | null>(null);
  const [filter, setFilter] = useState<ConversationFilter>("all");
  const [query, setQuery] = useState("");
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const listRead = useMarkConversationListRead(tenantID);
  const rowMenu = useMenuAfterClose();
  const rowMenuTriggers = useRef(new Map<string, HTMLButtonElement>());
  const [deleteTarget, setDeleteTarget] = useState<Conversation | null>(null);
  const deleteConfirmed = useRef<string | null>(null);
  const [rowFeedback, setRowFeedback] = useState("");
  const [rowError, setRowError] = useState<{
    item: Conversation;
    text: string;
  } | null>(null);
  const [sessionGroupOpen, setSessionGroupOpen] = useState<
    ReadonlyMap<string, boolean>
  >(() => new Map());
  const [fullSessionGroups, setFullSessionGroups] = useState<
    ReadonlySet<string>
  >(() => new Set());
  const openedConversation = useRef<string | undefined>(undefined);
  const createTrigger = useRef<HTMLButtonElement | null>(null);
  const headerCreateButton = useRef<HTMLButtonElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const suppressShortcutsOnFocus = useRef(false);
  const detailHeading = useRef<HTMLHeadingElement>(null);
  const items = useMemo(() => {
    const byID = new Map<string, Conversation>();
    for (const page of conversations.data?.pages ?? []) {
      for (const item of page.items) {
        byID.set(item.id, item);
      }
    }
    return [...byID.values()];
  }, [conversations.data?.pages]);
  const formatter = useMemo(
    () =>
      new Intl.DateTimeFormat(language === "vi" ? "vi-VN" : "en-US", {
        dateStyle: "medium",
        timeStyle: "short",
      }),
    [language],
  );
  const sessionDayFormatter = useMemo(() => {
    if (language !== "vi") {
      return new Intl.DateTimeFormat("en-US", {
        day: "numeric",
        month: "short",
      });
    }
    const parts = new Intl.DateTimeFormat("vi-VN", {
      day: "2-digit",
      month: "2-digit",
    });
    return {
      format: (value: Date) => {
        const pieces = parts.formatToParts(value);
        const part = (type: Intl.DateTimeFormatPartTypes) =>
          pieces.find((piece) => piece.type === type)?.value ?? "";
        return `${part("day")}/${part("month")}`;
      },
    };
  }, [language]);
  const sessionTimeFormatter = useMemo(
    () =>
      new Intl.DateTimeFormat(language === "vi" ? "vi-VN" : "en-US", {
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: language === "vi" ? "h23" : "h12",
      }),
    [language],
  );
  const sessionMonthFormatter = useMemo(
    () => new Intl.DateTimeFormat("en-US", { month: "short" }),
    [],
  );
  const sessionMonthLabel = (date: Date) =>
    language === "vi"
      ? `Th${date.getMonth() + 1}`
      : sessionMonthFormatter.format(date);

  useEffect(() => {
    if (conversationId && conversation.isSuccess) {
      const frame = window.requestAnimationFrame(() => {
        detailHeading.current?.focus();
      });
      return () => window.cancelAnimationFrame(frame);
    }
    return undefined;
  }, [conversation.isSuccess, conversationId]);

  const listConcealed = shouldConcealTenantScopedData(conversations.error);
  const listForbidden =
    conversations.error instanceof APIRequestError &&
    conversations.error.status === 403;
  const initialListError =
    conversations.isError && (listConcealed || items.length === 0);
  const refreshingError =
    conversations.isError &&
    !listConcealed &&
    items.length > 0 &&
    !conversations.isFetchNextPageError;

  const { opened: markConversationOpened } = conversationPreferences;
  useEffect(() => {
    if (conversationId && conversationId !== openedConversation.current) {
      markConversationOpened(conversationId);
    }
    openedConversation.current = conversationId;
  }, [conversationId, markConversationOpened]);

  const markedUnread = useMemo(
    () => new Set(conversationPreferences.preferences.markedUnread),
    [conversationPreferences.preferences.markedUnread],
  );
  const listedItems = useMemo(
    () =>
      items.filter(
        (item) =>
          item.id === conversationId ||
          !isConversationDeletedFromList(
            item,
            conversationPreferences.preferences.deleted[item.id],
          ),
      ),
    [conversationId, conversationPreferences.preferences.deleted, items],
  );
  const hasUnread = (item: Conversation) =>
    item.unread_count > 0 ||
    item.unread_count_capped ||
    markedUnread.has(item.id);
  const unreadConversations = listedItems.filter(hasUnread).length;
  const hasRoomConversations = items.some((item) => item.kind === "room");
  const visibleFilters = conversationFilters.filter(
    (value) => value !== "room" || hasRoomConversations || filter === "room",
  );
  const tabFilters = visibleFilters.filter(
    (value) => value === "all" || value === "unread",
  );
  const categoryFilters = visibleFilters.filter(
    (value) => value !== "all" && value !== "unread",
  );
  const activeCategory = categoryFilters.find((value) => value === filter);
  const searching = query.trim().length > 0;
  const filtered = useMemo(
    () =>
      filterConversations(searching ? items : listedItems, filter, query, {
        markedUnread,
      }),
    [filter, items, listedItems, markedUnread, query, searching],
  );
  const panelOpen = shortcutsOpen && !searching;
  const { pinned: pinnedItems, others: otherItems } =
    partitionPinnedConversations(
      filtered,
      conversationPreferences.preferences.pinned,
    );
  const grouped = filter === "all" && !searching && pinnedItems.length > 0;
  const { active: activeItems, ended: endedRoomItems } =
    !searching && (filter === "all" || filter === "room")
      ? partitionEndedRoomConversations(otherItems)
      : { active: otherItems, ended: [] as Conversation[] };
  const listedClassIDs = new Set<string>();
  if (filter === "all" && !searching) {
    for (const item of [...pinnedItems, ...activeItems]) {
      if (item.kind === "class" && item.class_id) {
        listedClassIDs.add(item.class_id);
      }
    }
  }
  const { byClass: sessionsByClass, rest: endedRoomRest } =
    groupEndedRoomsByClass(endedRoomItems, listedClassIDs);
  const now = new Date();

  const openCreate = (event: MouseEvent<HTMLButtonElement>) => {
    createTrigger.current = event.currentTarget;
    setCreatedTitle(null);
    setCreateOpen(true);
  };

  const openCreateFromShortcut = () => {
    createTrigger.current = headerCreateButton.current;
    const candidate = query.trim().toLowerCase();
    setTargetEmail(emailPattern.test(candidate) ? candidate : "");
    setEmailError(null);
    setCreatedTitle(null);
    setShortcutsOpen(false);
    setCreateOpen(true);
  };

  const focusSearchQuietly = () => {
    suppressShortcutsOnFocus.current = true;
    searchInput.current?.focus();
    suppressShortcutsOnFocus.current = false;
  };

  const closeSearch = () => {
    setQuery("");
    setShortcutsOpen(false);
    focusSearchQuietly();
  };

  const handleSearchAreaKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape" && (shortcutsOpen || query)) {
      event.preventDefault();
      closeSearch();
    }
  };

  const handleSearchAreaBlur = (event: FocusEvent<HTMLDivElement>) => {
    const next = event.relatedTarget;
    if (!(next instanceof Node) || !event.currentTarget.contains(next)) {
      setShortcutsOpen(false);
    }
  };

  const keepSearchFocus = (event: MouseEvent<HTMLDivElement>) => {
    if (
      !(event.target instanceof Element) ||
      !event.target.closest("a, button")
    ) {
      event.preventDefault();
    }
  };

  const renderShortcuts = (placement: "panel" | "results") => {
    const titleID = `conversation-shortcuts-title-${placement}`;
    return (
      <div
        className={`conversation-shortcuts conversation-shortcuts--${placement}${
          placement === "panel" ? " scroll-autohide" : ""
        }`}
        onMouseDown={placement === "panel" ? keepSearchFocus : undefined}
      >
        <p className="conversation-shortcuts__title" id={titleID}>
          {t("conversations.shortcutsTitle")}
        </p>
        <ul aria-labelledby={titleID}>
          <li>
            <button
              className="conversation-shortcut"
              disabled={!createAvailability.available}
              onClick={openCreateFromShortcut}
              type="button"
            >
              <span aria-hidden="true" className="conversation-shortcut__icon">
                <Mail />
              </span>
              <span className="conversation-shortcut__text">
                <strong>{t("conversations.shortcutDirect")}</strong>
                <span>{t("conversations.shortcutDirectHint")}</span>
              </span>
              <ArrowUpRight
                aria-hidden="true"
                className="conversation-shortcut__arrow"
              />
            </button>
          </li>
          <li>
            <Link className="conversation-shortcut" to="/app/classrooms">
              <span aria-hidden="true" className="conversation-shortcut__icon">
                <School />
              </span>
              <span className="conversation-shortcut__text">
                <strong>{t("conversations.shortcutClasses")}</strong>
                <span>{t("conversations.shortcutClassesHint")}</span>
              </span>
              <ArrowUpRight
                aria-hidden="true"
                className="conversation-shortcut__arrow"
              />
            </Link>
          </li>
        </ul>
      </div>
    );
  };

  const submitDirect = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const normalizedEmail = targetEmail.trim().toLowerCase();
    if (!normalizedEmail) {
      setEmailError(t("conversations.targetEmailRequired"));
      return;
    }
    if (!emailPattern.test(normalizedEmail)) {
      setEmailError(t("conversations.targetEmailInvalid"));
      return;
    }
    setEmailError(null);
    createDirect.mutate(
      { target_member_email: normalizedEmail },
      {
        onSuccess: (created) => {
          setCreateOpen(false);
          setTargetEmail("");
          setCreatedTitle(created.title);
          navigate(`/app/messages/${created.id}`);
        },
      },
    );
  };

  const previewFor = (item: Conversation) => {
    if (!tenantID) {
      return null;
    }
    const watermark =
      conversationPreferences.preferences.deleted[item.id]?.lastSequence ?? 0;
    const cached = cachedNewestMessage(
      queryClient.getQueryData<InfiniteData<MessagePage>>(
        conversationQueryKeys.messages(tenantID, item.id),
      ),
    );
    const newest = cached && cached.sequence > watermark ? cached : undefined;
    const last =
      item.last_message &&
      item.last_message.sequence > watermark &&
      (!newest || item.last_message.sequence > newest.sequence)
        ? item.last_message
        : null;
    const pollPrefix = t("chatActions.pollPrefix");
    let author: { display_name: string; user_id: string };
    let text: string;
    if (last) {
      author = last.author;
      const placeholder = contentKindPlaceholderKey(last.kind);
      text =
        last.state === "deleted"
          ? t(
              last.deletion_kind === "moderated"
                ? "conversations.messageModerated"
                : "conversations.messageDeleted",
            )
          : // Bản xem trước của thẻ bình chọn hiển thị câu hỏi kèm nhãn [Bình chọn].
            contentKindExcerpt(
              last.kind,
              chatMarkupToPlainText(
                parseQuotedMessage(last.excerpt ?? "").body,
                { pollPrefix },
              ),
              pollPrefix,
            )
              .replace(/\s+/g, " ")
              .trim() ||
            (placeholder ? t(placeholder) : "") ||
            t("conversations.attachmentPreview");
    } else if (newest) {
      author = newest.author;
      text =
        newest.state === "deleted"
          ? t(
              newest.deletion_kind === "moderated"
                ? "conversations.messageModerated"
                : "conversations.messageDeleted",
            )
          : (newest.poll ? chatPollSummary(newest.poll, pollPrefix) : "") ||
            chatMarkupToPlainText(parseMessageQuote(newest).body, {
              pollPrefix,
            })
              .replace(/\s+/g, " ")
              .trim() ||
            cardPreviewText(newest.embed, t, language) ||
            t("conversations.attachmentPreview");
    } else {
      return null;
    }
    if (author.user_id === actorID) {
      return `${t("conversations.youPrefix")}: ${text}`;
    }
    return item.kind === "direct" ? text : `${author.display_name}: ${text}`;
  };

  const focusRowAfterChange = (conversationID: string) => {
    window.requestAnimationFrame(() => {
      const trigger = rowMenuTriggers.current.get(conversationID);
      if (trigger?.isConnected) {
        trigger.focus();
        return;
      }
      const firstRow = document.querySelector<HTMLElement>(
        ".conversation-list__link",
      );
      if (firstRow) firstRow.focus();
      else focusSearchQuietly();
    });
  };

  const runRowAction = (item: Conversation, action: () => string) => {
    rowMenu.schedule(() => {
      setRowError(null);
      setRowFeedback(action());
      focusRowAfterChange(item.id);
      return true;
    });
  };

  const rowHasUnread = (item: Conversation) =>
    hasUnread(item) || (item.unseen_reaction_count ?? 0) > 0;

  const markRowRead = (item: Conversation, quiet = false) => {
    conversationPreferences.markRead(item.id);
    if (
      item.unread_count > 0 ||
      item.unread_count_capped ||
      (item.unseen_reaction_count ?? 0) > 0
    ) {
      listRead.mutate(item, {
        onError: () => {
          if (!quiet) {
            setRowError({
              item,
              text: t("conversations.rowReadError", {
                title: conversationDisplayTitle(item),
              }),
            });
          }
        },
      });
    }
  };

  const confirmDelete = () => {
    const item = deleteTarget;
    if (!item || !tenantID) return;
    const cached = cachedNewestMessage(
      queryClient.getQueryData<InfiniteData<MessagePage>>(
        conversationQueryKeys.messages(tenantID, item.id),
      ),
    );
    conversationPreferences.deleteHistory(
      item.id,
      Math.max(item.last_message?.sequence ?? 0, cached?.sequence ?? 0),
    );
    markRowRead(item, true);
    deleteConfirmed.current = item.id;
    setDeleteTarget(null);
    setRowError(null);
    setRowFeedback(
      t("conversations.deletedFeedback", {
        title: conversationDisplayTitle(item),
      }),
    );
    if (conversationId === item.id) {
      navigate("/app/messages");
    }
  };

  const renderRowMenu = (
    item: Conversation,
    pinned: boolean,
    muted: boolean,
  ) => (
    <Menu>
      <MenuTrigger asChild>
        <button
          aria-label={t("conversations.rowOptions", {
            title: conversationDisplayTitle(item),
          })}
          className="conversation-list__more"
          data-tooltip={t("conversations.rowOptionsTooltip")}
          ref={(element) => {
            if (element) rowMenuTriggers.current.set(item.id, element);
            else rowMenuTriggers.current.delete(item.id);
          }}
          type="button"
        >
          <MoreHorizontal aria-hidden="true" />
        </button>
      </MenuTrigger>
      <MenuContent
        align="start"
        className="conversation-row-menu"
        onCloseAutoFocus={rowMenu.onCloseAutoFocus}
      >
        <MenuItem
          onSelect={() =>
            runRowAction(item, () => {
              conversationPreferences.togglePin(item.id);
              return t(
                pinned
                  ? "conversations.unpinnedFeedback"
                  : "conversations.pinnedFeedback",
                { title: conversationDisplayTitle(item) },
              );
            })
          }
        >
          {t(pinned ? "conversations.menuUnpin" : "conversations.menuPin")}
        </MenuItem>
        <MenuSeparator />
        {rowHasUnread(item) ? (
          <MenuItem
            onSelect={() =>
              runRowAction(item, () => {
                markRowRead(item);
                return t("conversations.markedReadFeedback", {
                  title: conversationDisplayTitle(item),
                });
              })
            }
          >
            {t("conversations.menuMarkRead")}
          </MenuItem>
        ) : (
          <MenuItem
            onSelect={() =>
              runRowAction(item, () => {
                conversationPreferences.markUnread(item.id);
                return t("conversations.markedUnreadFeedback", {
                  title: conversationDisplayTitle(item),
                });
              })
            }
          >
            {t("conversations.menuMarkUnread")}
          </MenuItem>
        )}
        <MenuSeparator />
        {muted ? (
          <MenuItem
            onSelect={() =>
              runRowAction(item, () => {
                conversationPreferences.unmute(item.id);
                return t("conversations.unmutedFeedback", {
                  title: conversationDisplayTitle(item),
                });
              })
            }
          >
            {t("conversations.menuUnmute")}
          </MenuItem>
        ) : (
          <MenuSub>
            <MenuSubTrigger>{t("conversations.menuMute")}</MenuSubTrigger>
            <MenuSubContent className="conversation-row-menu conversation-row-menu--sub">
              {muteOptions.map((option) => (
                <MenuItem
                  key={option.duration}
                  onSelect={() =>
                    runRowAction(item, () => {
                      conversationPreferences.mute(item.id, option.duration);
                      return t("conversations.mutedFeedback", {
                        title: conversationDisplayTitle(item),
                      });
                    })
                  }
                >
                  {t(option.label)}
                </MenuItem>
              ))}
            </MenuSubContent>
          </MenuSub>
        )}
        <MenuSeparator />
        <MenuItem
          onSelect={() =>
            rowMenu.schedule(() => {
              deleteConfirmed.current = null;
              window.setTimeout(() => setDeleteTarget(item), 0);
              return false;
            })
          }
          tone="danger"
        >
          {t("conversations.menuDelete")}
        </MenuItem>
      </MenuContent>
    </Menu>
  );

  const renderRow = (item: Conversation) => {
    const pinned = conversationPreferences.isPinned(item.id);
    const muted = conversationPreferences.isMuted(item.id);
    const markedOnly =
      item.unread_count === 0 &&
      !item.unread_count_capped &&
      markedUnread.has(item.id);
    const preview = previewFor(item);
    const kindLabel = t(kindLabelKey(item.kind));
    const kindChip =
      item.kind === "class"
        ? t("conversations.kindChipClass")
        : item.kind === "room"
          ? t("conversations.kindChipRoom")
          : null;
    const sessionDate = item.kind === "room" ? roomSessionDate(item) : null;
    const roomState =
      item.kind !== "room"
        ? null
        : item.media_space_status === "open"
          ? "live"
          : item.media_space_status === "scheduled"
            ? "upcoming"
            : item.media_space_status === "ended" ||
                item.media_space_status === "cancelled"
              ? "ended"
              : null;
    const online = isPeerOnline(item);
    const recentBadge = peerPresenceBadge(item);
    const recentLine = recentBadge
      ? peerPresenceLine(item.peer_presence)
      : null;
    const unreadLabel = t("conversations.unreadBadge", {
      count: item.unread_count_capped ? "100+" : item.unread_count,
    });
    const compactUnread =
      item.unread_count_capped || item.unread_count > 99
        ? "99+"
        : String(item.unread_count);
    const unseenReactions = item.unseen_reaction_count ?? 0;
    const sessions =
      item.kind === "class" && item.class_id
        ? sessionsByClass.get(item.class_id)
        : undefined;
    return (
      <Fragment key={item.id}>
        <li
          className="conversation-list__item"
          data-muted={muted ? "true" : undefined}
          data-pinned={pinned ? "true" : undefined}
        >
          <NavLink
            className={({ isActive }) =>
              `conversation-list__link${
                isActive ? " conversation-list__link--active" : ""
              }`
            }
            onClick={() => setShortcutsOpen(false)}
            to={`/app/messages/${item.id}`}
          >
            <span className="conversation-list__avatar">
              <ConversationAvatar
                conversation={item}
                coverTheme={
                  item.class_id
                    ? classroomPreferences.coverFor(item.class_id)
                    : undefined
                }
              />
              {online && (
                <span
                  aria-hidden="true"
                  className="conversation-presence-dot"
                />
              )}
              {recentBadge && (
                <span
                  aria-hidden="true"
                  className="conversation-presence-badge"
                >
                  {t(recentBadge.key, recentBadge.values)}
                </span>
              )}
            </span>
            <span className="conversation-list__text">
              <span className="conversation-list__line">
                <strong className="conversation-list__title">
                  {sessionDate ? (
                    <>
                      {t("conversations.roomSessionLabel", {
                        date: sessionDayFormatter.format(sessionDate),
                      })}
                      <span
                        aria-hidden="true"
                        className="conversation-list__title-context"
                      >
                        {" · "}
                      </span>
                      <span className="conversation-list__title-context">
                        {item.title}
                      </span>
                    </>
                  ) : (
                    conversationDisplayTitle(item)
                  )}
                  {online && (
                    <span className="visually-hidden">
                      {". "}
                      {t("conversations.presenceOnline")}
                    </span>
                  )}
                  {recentLine && (
                    <span className="visually-hidden">
                      {". "}
                      {t(recentLine.key, recentLine.values)}
                    </span>
                  )}
                </strong>
                <span className="conversation-list__meta">
                  {muted && (
                    <span className="conversation-list__status">
                      <BellOff aria-hidden="true" />
                      <span className="visually-hidden">
                        {t("conversations.statusMuted")}
                      </span>
                    </span>
                  )}
                  <time
                    className="conversation-list__time"
                    dateTime={item.updated_at}
                    title={formatter.format(new Date(item.updated_at))}
                  >
                    {compactConversationTime(item.updated_at, now, language)}
                  </time>
                </span>
              </span>
              <span className="conversation-list__line">
                <span className="conversation-list__summary">
                  {kindChip && (
                    <span
                      className="conversation-list__kind"
                      data-kind={item.kind}
                      data-live={roomState === "live" ? "true" : undefined}
                    >
                      {kindChip}
                    </span>
                  )}
                  {roomState && (
                    <span
                      className="conversation-list__room-state"
                      data-state={roomState}
                    >
                      {roomState === "live" && (
                        <span
                          aria-hidden="true"
                          className="conversation-list__live-dot"
                        />
                      )}
                      {t(
                        roomState === "live"
                          ? "conversations.roomLive"
                          : roomState === "upcoming"
                            ? "conversations.roomUpcoming"
                            : "conversations.roomEnded",
                      )}
                    </span>
                  )}
                  {roomState && preview && (
                    <span
                      aria-hidden="true"
                      className="conversation-list__separator"
                    >
                      ·
                    </span>
                  )}
                  {(preview || !kindChip) && (
                    <span className="conversation-list__preview">
                      {kindChip && roomState && preview && (
                        <span className="visually-hidden">, </span>
                      )}
                      {preview ?? kindLabel}
                    </span>
                  )}
                </span>
                {pinned && (
                  <span className="conversation-list__pin-mark">
                    <Pin aria-hidden="true" />
                    <span className="visually-hidden">
                      {t("conversations.statusPinned")}
                    </span>
                  </span>
                )}
                {item.unread_count > 0 && (
                  <span
                    className="conversation-list__unread"
                    data-muted={muted ? "true" : undefined}
                  >
                    <span aria-hidden="true">{compactUnread}</span>
                    <span className="visually-hidden">{unreadLabel}</span>
                  </span>
                )}
                {markedOnly && (
                  <span
                    className="conversation-list__unread conversation-list__unread--dot"
                    data-muted={muted ? "true" : undefined}
                  >
                    <span className="visually-hidden">
                      {t("conversations.statusMarkedUnread")}
                    </span>
                  </span>
                )}
              </span>
              {unseenReactions > 0 && (
                <span className="conversation-list__line conversation-list__line--reaction">
                  <ChatUnseenReactionLine
                    actor={item.unseen_reaction_actor}
                    count={unseenReactions}
                    reactionKey={item.unseen_reaction_key}
                  />
                </span>
              )}
            </span>
          </NavLink>
          {renderRowMenu(item, pinned, muted)}
        </li>
        {sessions && sessions.length > 0 && renderClassSessions(item, sessions)}
      </Fragment>
    );
  };

  const renderSessionRow = (session: Conversation, classTitle: string) => {
    const date = roomSessionDate(session);
    const label = date
      ? `${t("conversations.roomSessionLabel", {
          date: sessionDayFormatter.format(date),
        })} · ${sessionTimeFormatter.format(date)}`
      : session.title;
    const muted = conversationPreferences.isMuted(session.id);
    const markedOnly =
      session.unread_count === 0 &&
      !session.unread_count_capped &&
      markedUnread.has(session.id);
    return (
      <li className="conversation-sessions__item" key={session.id}>
        <NavLink
          className={({ isActive }) =>
            `conversation-sessions__link${
              isActive ? " conversation-sessions__link--active" : ""
            }`
          }
          onClick={() => setShortcutsOpen(false)}
          to={`/app/messages/${session.id}`}
        >
          <span aria-hidden="true" className="conversation-sessions__date">
            {date && (
              <>
                <span className="conversation-sessions__day">
                  {String(date.getDate()).padStart(2, "0")}
                </span>
                <span className="conversation-sessions__month">
                  {sessionMonthLabel(date)}
                </span>
              </>
            )}
          </span>
          <span className="conversation-sessions__text">
            <span className="conversation-sessions__title">
              {label}
              <span className="visually-hidden">{`, ${classTitle}`}</span>
            </span>
            <span className="conversation-sessions__meta">
              {t("conversations.roomEnded")}
            </span>
          </span>
          {session.unread_count > 0 && (
            <span
              className="conversation-list__unread"
              data-muted={muted ? "true" : undefined}
            >
              <span aria-hidden="true">
                {session.unread_count_capped || session.unread_count > 99
                  ? "99+"
                  : session.unread_count}
              </span>
              <span className="visually-hidden">
                {t("conversations.unreadBadge", {
                  count: session.unread_count_capped
                    ? "100+"
                    : session.unread_count,
                })}
              </span>
            </span>
          )}
          {markedOnly && (
            <span
              className="conversation-list__unread conversation-list__unread--dot"
              data-muted={muted ? "true" : undefined}
            >
              <span className="visually-hidden">
                {t("conversations.statusMarkedUnread")}
              </span>
            </span>
          )}
        </NavLink>
      </li>
    );
  };

  const renderClassSessions = (
    classItem: Conversation,
    sessions: readonly Conversation[],
  ) => {
    const groupID = `conversation-sessions-${classItem.id}`;
    const activeIndex = sessions.findIndex(
      (session) => session.id === conversationId,
    );
    const expanded = sessionGroupOpen.get(classItem.id) ?? activeIndex >= 0;
    const showAll =
      fullSessionGroups.has(classItem.id) || activeIndex >= sessionPreviewLimit;
    const shown = showAll ? sessions : sessions.slice(0, sessionPreviewLimit);
    const hiddenCount = sessions.length - shown.length;
    const unread = sessions.filter(hasUnread).length;
    return (
      <li className="conversation-sessions">
        <button
          aria-controls={groupID}
          aria-expanded={expanded}
          className="conversation-sessions__toggle"
          onClick={() =>
            setSessionGroupOpen((current) =>
              new Map(current).set(classItem.id, !expanded),
            )
          }
          type="button"
        >
          <Video aria-hidden="true" />
          <span className="conversation-sessions__label">
            {t("conversations.classSessionsToggle", { count: sessions.length })}
            <span className="visually-hidden">{`, ${classItem.title}`}</span>
          </span>
          {unread > 0 && (
            <span className="conversation-sessions__unread">
              <span aria-hidden="true">{unread}</span>
              <span className="visually-hidden">
                {t("conversations.classSessionsUnread", { count: unread })}
              </span>
            </span>
          )}
          <ChevronDown
            aria-hidden="true"
            className="conversation-sessions__chevron"
          />
        </button>
        <ul
          className="conversation-sessions__list"
          hidden={!expanded}
          id={groupID}
        >
          {shown.map((session) => renderSessionRow(session, classItem.title))}
          {hiddenCount > 0 && (
            <li>
              <button
                className="conversation-sessions__more"
                onClick={() =>
                  setFullSessionGroups((current) =>
                    new Set(current).add(classItem.id),
                  )
                }
                type="button"
              >
                {t("conversations.classSessionsShowMore", {
                  count: hiddenCount,
                })}
              </button>
            </li>
          )}
        </ul>
      </li>
    );
  };

  const renderSection = (
    section: ConversationListSection,
    label: string,
    sectionItems: readonly Conversation[],
  ) => {
    const collapsed = conversationPreferences.isCollapsed(section);
    const listID = `conversation-section-${section}`;
    return (
      <div className="conversation-section" key={section}>
        <button
          aria-controls={listID}
          aria-expanded={!collapsed}
          className="conversation-section__toggle"
          onClick={() => conversationPreferences.toggleCollapsed(section)}
          type="button"
        >
          <ChevronDown aria-hidden="true" />
          <span>{label}</span>
          <span className="conversation-section__count">
            {sectionItems.length}
          </span>
        </button>
        <ul className="conversation-list" hidden={collapsed} id={listID}>
          {sectionItems.map(renderRow)}
        </ul>
      </div>
    );
  };

  if (initialListError && !lavieActive) {
    const State = listForbidden ? ForbiddenState : ErrorState;
    return (
      <div className="page-content conversations-page conversations-page--state">
        <State
          actions={
            <Button
              leadingIcon={<RefreshCw />}
              onClick={() => void conversations.refetch()}
              variant="secondary"
            >
              {t("state.retry")}
            </Button>
          }
          description={
            listForbidden
              ? t("conversations.forbiddenDescription")
              : t("conversations.errorDescription")
          }
          title={
            listForbidden
              ? t("conversations.forbiddenTitle")
              : t("conversations.errorTitle")
          }
        />
      </div>
    );
  }

  const listEmpty =
    items.length === 0 || (listedItems.length === 0 && !searching);
  const listStatus =
    filter !== "all" || searching
      ? t("conversations.matchCount", { count: filtered.length })
      : t("conversations.loadedCount", { count: listedItems.length });

  return (
    <div
      className="page-content conversations-page"
      data-lavie={lavieActive ? "true" : undefined}
      data-view={conversationId || lavieActive ? "detail" : "list"}
    >
      {!lavieActive && (
        <section
          aria-labelledby="conversations-page-title"
          className="conversation-list-panel"
        >
          <header className="conversations-page__header">
            <h1 id="conversations-page-title">{t("conversations.title")}</h1>
            <p className="visually-hidden">
              {t("conversations.headerDescription")}
            </p>
            <div className="conversations-page__header-actions">
              <Menu>
                <MenuTrigger asChild>
                  <IconButton
                    className="conversations-page__icon-action"
                    data-tooltip={t("conversations.listOptions")}
                    label={t("conversations.listOptions")}
                    size="sm"
                    variant="quiet"
                  >
                    <MoreHorizontal />
                  </IconButton>
                </MenuTrigger>
                <MenuContent
                  align="end"
                  className="conversation-row-menu conversation-list-options"
                >
                  <MenuCheckboxItem
                    checked={sharePresence}
                    disabled={!tenantID}
                    onCheckedChange={(checked) =>
                      updatePresence.mutate(checked === true)
                    }
                  >
                    <span className="conversation-presence-option">
                      <span>{t("conversations.presenceShare")}</span>
                      <small>{t("conversations.presenceShareHint")}</small>
                    </span>
                  </MenuCheckboxItem>
                </MenuContent>
              </Menu>
              <IconButton
                className="conversations-page__icon-action"
                disabled={!createAvailability.available}
                label={t("conversations.createAction")}
                onClick={openCreate}
                ref={headerCreateButton}
                size="sm"
                variant="quiet"
              >
                <SquarePen />
              </IconButton>
            </div>
          </header>

          {createdTitle && (
            <p className="conversations-page__feedback" role="status">
              {t("conversations.created", { title: createdTitle })}
            </p>
          )}

          {updatePresence.isError && (
            <div className="conversations-page__inline-error" role="alert">
              <span>{t("conversations.presenceShareError")}</span>
              <Button
                onClick={() => {
                  if (updatePresence.variables !== undefined) {
                    updatePresence.mutate(updatePresence.variables);
                  }
                }}
                size="sm"
                variant="secondary"
              >
                {t("state.retry")}
              </Button>
            </div>
          )}

          <p className="visually-hidden" role="status">
            {rowFeedback}
          </p>
          {rowError && (
            <div className="conversations-page__inline-error" role="alert">
              <span>{rowError.text}</span>
              <Button
                onClick={() => {
                  const failed = rowError.item;
                  setRowError(null);
                  markRowRead(failed);
                }}
                size="sm"
                variant="secondary"
              >
                {t("state.retry")}
              </Button>
            </div>
          )}

          <TenantOperationNotice
            availability={createAvailability}
            label={t("capabilities.operationCreateConversation")}
            onRetry={() => void capabilities.refetch()}
          />

          {refreshingError && (
            <div className="conversations-page__inline-error" role="alert">
              <span>{t("conversations.refreshError")}</span>
              <Button
                onClick={() => void conversations.refetch()}
                size="sm"
                variant="secondary"
              >
                {t("state.retry")}
              </Button>
            </div>
          )}

          <div
            className="conversation-search-area"
            data-open={panelOpen ? "true" : undefined}
            onBlur={handleSearchAreaBlur}
            onKeyDown={handleSearchAreaKeyDown}
          >
            <div aria-label={t("conversations.searchLabel")} role="search">
              <label className="visually-hidden" htmlFor="conversation-search">
                {t("conversations.searchLabel")}
              </label>
              <SearchField
                active={shortcutsOpen || searching}
                clearLabel={t("conversations.searchClear")}
                id="conversation-search"
                onChange={(event) => {
                  setQuery(event.target.value);
                  if (event.target === document.activeElement) {
                    setShortcutsOpen(true);
                  }
                }}
                onClear={closeSearch}
                onFocus={() => {
                  if (!suppressShortcutsOnFocus.current) {
                    setShortcutsOpen(true);
                  }
                }}
                ref={searchInput}
                value={query}
              />
            </div>
            {panelOpen && renderShortcuts("panel")}
          </div>

          {!listConcealed && items.length > 0 && (
            <div
              aria-label={t("conversations.filtersLabel")}
              className="conversation-filters"
              hidden={panelOpen}
              role="group"
            >
              {tabFilters.map((value) => (
                <button
                  aria-pressed={filter === value}
                  className="conversation-filter"
                  key={value}
                  onClick={() => setFilter(value)}
                  type="button"
                >
                  {t(filterLabels[value])}
                  {value === "unread" && unreadConversations > 0 && (
                    <span className="conversation-filter__count">
                      {unreadConversations}
                    </span>
                  )}
                </button>
              ))}
              <Menu modal={false}>
                <MenuTrigger asChild>
                  <button
                    aria-label={
                      activeCategory
                        ? t("conversations.filterCategoryActive", {
                            category: t(filterLabels[activeCategory]),
                          })
                        : undefined
                    }
                    className="conversation-filter conversation-filter--category"
                    data-active={activeCategory ? "true" : undefined}
                    type="button"
                  >
                    <span className="conversation-filter__label">
                      {activeCategory
                        ? t(filterLabels[activeCategory])
                        : t("conversations.filterCategory")}
                    </span>
                    <ChevronDown aria-hidden="true" />
                  </button>
                </MenuTrigger>
                <MenuContent align="end" className="conversation-filter-menu">
                  <MenuRadioGroup
                    onValueChange={(value) => {
                      const next = categoryFilters.find(
                        (category) => category === value,
                      );
                      if (next) {
                        setFilter(next);
                      }
                    }}
                    value={activeCategory ?? ""}
                  >
                    {categoryFilters.map((value) => (
                      <MenuRadioItem key={value} value={value}>
                        {t(filterLabels[value])}
                      </MenuRadioItem>
                    ))}
                  </MenuRadioGroup>
                </MenuContent>
              </Menu>
            </div>
          )}

          {lavieEnabled(capabilities) && (
            <LaviePinnedEntry hidden={panelOpen} />
          )}

          <div
            className="conversation-list-panel__scroll scroll-autohide"
            hidden={panelOpen}
          >
            {initialListError && (
              <div className="conversations-page__inline-error" role="alert">
                <span>{t("conversations.errorDescription")}</span>
                <Button
                  onClick={() => void conversations.refetch()}
                  size="sm"
                  variant="secondary"
                >
                  {t("state.retry")}
                </Button>
              </div>
            )}

            {conversations.isPending && (
              <SkeletonGroup label={t("conversations.loading")}>
                <Skeleton height={56} />
                <Skeleton height={56} />
                <Skeleton height={56} />
              </SkeletonGroup>
            )}

            {!listConcealed && conversations.data && listEmpty && (
              <EmptyState
                actions={
                  createAvailability.available ? (
                    <Button
                      leadingIcon={<Mail />}
                      onClick={openCreateFromShortcut}
                      variant="secondary"
                    >
                      {t("conversations.shortcutDirect")}
                    </Button>
                  ) : undefined
                }
                description={t("conversations.emptyDescription")}
                title={t("conversations.emptyTitle")}
              />
            )}

            {!listConcealed && !listEmpty && items.length > 0 && (
              <>
                <p className="visually-hidden" role="status">
                  {listStatus}
                </p>
                {filtered.length === 0 ? (
                  <div className="conversation-list__no-match">
                    <strong>{t("conversations.noMatchTitle")}</strong>
                    <span>{t("conversations.noMatchDescription")}</span>
                  </div>
                ) : grouped ? (
                  <>
                    {renderSection(
                      "favorites",
                      t("conversations.favoritesSection"),
                      pinnedItems,
                    )}
                    {activeItems.length > 0 &&
                      renderSection(
                        "chats",
                        t("conversations.chatsSection"),
                        activeItems,
                      )}
                    {endedRoomRest.length > 0 &&
                      renderSection(
                        "endedRooms",
                        t("conversations.endedRoomsSection"),
                        endedRoomRest,
                      )}
                  </>
                ) : (
                  <>
                    {pinnedItems.length + activeItems.length > 0 && (
                      <ul className="conversation-list">
                        {[...pinnedItems, ...activeItems].map(renderRow)}
                      </ul>
                    )}
                    {endedRoomRest.length > 0 &&
                      renderSection(
                        "endedRooms",
                        t("conversations.endedRoomsSection"),
                        endedRoomRest,
                      )}
                  </>
                )}
              </>
            )}

            {conversations.isFetchNextPageError && (
              <div className="conversations-page__inline-error" role="alert">
                <span>{t("conversations.loadMoreError")}</span>
                <Button
                  onClick={() => void conversations.fetchNextPage()}
                  size="sm"
                  variant="secondary"
                >
                  {t("state.retry")}
                </Button>
              </div>
            )}

            {conversations.hasNextPage && (
              <div className="conversation-list-panel__pagination">
                <Button
                  leadingIcon={<ChevronDown />}
                  loading={conversations.isFetchingNextPage}
                  loadingLabel={t("conversations.loadingMore")}
                  onClick={() => void conversations.fetchNextPage()}
                  size="sm"
                  variant="secondary"
                >
                  {t("conversations.loadMore")}
                </Button>
              </div>
            )}

            {searching &&
              !listConcealed &&
              items.length > 0 &&
              renderShortcuts("results")}
          </div>
        </section>
      )}

      {lavieActive ? (
        <LavieRoute capabilities={capabilities} />
      ) : (
        <ConversationDetail
          actorID={actorID}
          conversation={conversation}
          coverFor={classroomPreferences.coverFor}
          createAvailability={createAvailability}
          detailHeading={detailHeading}
          features={
            capabilities.isError ? undefined : capabilities.data?.features
          }
          formatter={formatter}
          hiddenThroughSequence={hiddenThroughSequence}
          isMuted={conversationPreferences.isMuted}
          isPinned={conversationPreferences.isPinned}
          onDeleteHistory={(item) => {
            deleteConfirmed.current = null;
            setDeleteTarget(item);
          }}
          onMute={conversationPreferences.mute}
          onStartConversation={openCreate}
          onTogglePin={conversationPreferences.togglePin}
          onUnmute={conversationPreferences.unmute}
          selected={Boolean(conversationId)}
          tenantID={tenantID ?? ""}
        />
      )}

      <Dialog
        onOpenChange={(open) => {
          if (createDirect.isPending) {
            return;
          }
          setCreateOpen(open);
          if (!open) {
            setEmailError(null);
            createDirect.reset();
          }
        }}
        open={createOpen}
      >
        <DialogContent
          className="conversations-dialog"
          closeLabel={t("conversations.closeDialog")}
          icon={<Mail />}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            createTrigger.current?.focus();
          }}
        >
          <form className="conversations-dialog__form" onSubmit={submitDirect}>
            <DialogTitle>{t("conversations.createDialogTitle")}</DialogTitle>
            <DialogDescription>
              {t("conversations.createDialogDescription")}
            </DialogDescription>
            <TextField
              autoComplete="off"
              autoFocus
              disabled={createDirect.isPending}
              error={emailError ?? undefined}
              hint={t("conversations.targetEmailHint")}
              label={t("conversations.targetEmailLabel")}
              onChange={(event) => {
                setTargetEmail(event.target.value);
                if (emailError) {
                  setEmailError(null);
                }
              }}
              type="email"
              value={targetEmail}
            />
            {createDirect.isError && (
              <p className="conversations-page__form-error" role="alert">
                {t("conversations.createError")}
              </p>
            )}
            <DialogFooter className="conversations-dialog__footer">
              <DialogClose asChild>
                <Button disabled={createDirect.isPending} variant="secondary">
                  {t("conversations.cancel")}
                </Button>
              </DialogClose>
              <Button
                loading={createDirect.isPending}
                loadingLabel={t("conversations.creating")}
                type="submit"
              >
                {t("conversations.create")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        open={deleteTarget !== null}
      >
        <DialogContent
          className="conversations-dialog conversations-dialog--delete"
          closeLabel={t("conversations.closeDialog")}
          icon={<Trash2 />}
          onCloseAutoFocus={(event) => {
            const deletedID = deleteConfirmed.current;
            if (!deletedID) return;
            deleteConfirmed.current = null;
            event.preventDefault();
            focusRowAfterChange(deletedID);
          }}
        >
          <DialogTitle>{t("conversations.deleteTitle")}</DialogTitle>
          <DialogDescription>
            {t("conversations.deleteDescription", {
              title: deleteTarget ? conversationDisplayTitle(deleteTarget) : "",
            })}
          </DialogDescription>
          <DialogFooter className="conversations-dialog__footer">
            <DialogClose asChild>
              <Button variant="secondary">{t("conversations.cancel")}</Button>
            </DialogClose>
            <Button onClick={confirmDelete} variant="danger">
              {t("conversations.deleteConfirm")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function DetailBackLink() {
  const { t } = useI18n();
  return (
    <Link className="conversation-detail-panel__back" to="/app/messages">
      <ArrowLeft aria-hidden="true" />
      <span>{t("conversations.backToList")}</span>
    </Link>
  );
}

// ConversationWelcomePane hiển thị màn hình chào mừng giới thiệu tính năng khi người dùng chưa chọn cuộc trò chuyện nào.
function ConversationWelcomePane({
  createAvailability,
  features,
  onStartConversation,
}: {
  createAvailability: TenantOperationAvailability;
  features: TenantCapabilities["features"] | undefined;
  onStartConversation: (event: MouseEvent<HTMLButtonElement>) => void;
}) {
  const { t } = useI18n();
  const wide = useSyncExternalStore(
    subscribeWelcomePane,
    welcomePaneSnapshot,
    welcomePaneServerSnapshot,
  );

  if (!wide) {
    return (
      <section className="conversation-detail-panel conversation-detail-panel--prompt">
        <EmptyState
          description={t("conversations.detailPromptDescription")}
          title={t("conversations.detailPromptTitle")}
        />
      </section>
    );
  }

  const [titleStart, titleEnd = ""] = t("conversations.welcomeTitle").split(
    "{brand}",
  );
  return (
    <section
      aria-labelledby="conversation-welcome-title"
      className="conversation-detail-panel conversation-detail-panel--welcome"
    >
      <div className="conversation-tour__intro">
        <h2 id="conversation-welcome-title">
          {titleStart}
          <strong>TutorHub</strong>
          {titleEnd}
        </h2>
        <p>{t("conversations.welcomeDescription")}</p>
      </div>
      <Suspense
        fallback={
          <div aria-hidden="true" className="conversation-tour__fallback" />
        }
      >
        <MessagesWelcomeCarousel
          createAvailability={createAvailability}
          features={features}
          onStartConversation={onStartConversation}
        />
      </Suspense>
      <p className="conversation-tour__hint">
        {t("conversations.welcomeHint")}
      </p>
    </section>
  );
}

// ConversationDetail hiển thị tiêu đề cuộc trò chuyện đang mở, thanh chuyển nhanh Lớp học/Tài liệu, luồng tin nhắn và khung soạn thảo.
function ConversationDetail({
  actorID,
  conversation,
  coverFor,
  createAvailability,
  detailHeading,
  features,
  formatter,
  hiddenThroughSequence,
  isMuted,
  isPinned,
  onDeleteHistory,
  onMute,
  onStartConversation,
  onTogglePin,
  onUnmute,
  selected,
  tenantID,
}: {
  actorID: string;
  conversation: ReturnType<typeof useConversation>;
  coverFor: (classID: string) => ClassCoverTheme;
  createAvailability: TenantOperationAvailability;
  detailHeading: RefObject<HTMLHeadingElement | null>;
  features: TenantCapabilities["features"] | undefined;
  formatter: Intl.DateTimeFormat;
  hiddenThroughSequence?: number;
  isMuted: (conversationID: string) => boolean;
  isPinned: (conversationID: string) => boolean;
  onDeleteHistory: (conversation: Conversation) => void;
  onMute: (conversationID: string, duration: ConversationMuteDuration) => void;
  onStartConversation: (event: MouseEvent<HTMLButtonElement>) => void;
  onTogglePin: (conversationID: string) => void;
  onUnmute: (conversationID: string) => void;
  selected: boolean;
  tenantID: string;
}) {
  const { t } = useI18n();
  const [toolsTarget, setToolsTarget] = useState<HTMLDivElement | null>(null);
  const infoPanel = useConversationInfoPanelState(conversation.data?.id ?? "");
  const infoToggle = useRef<HTMLButtonElement>(null);
  const infoHeading = useRef<HTMLHeadingElement>(null);
  const threadControls = useRef<ConversationThreadControls>(null);

  if (!selected) {
    return (
      <ConversationWelcomePane
        createAvailability={createAvailability}
        features={features}
        onStartConversation={onStartConversation}
      />
    );
  }

  if (conversation.isPending) {
    return (
      <section className="conversation-detail-panel conversation-detail-panel--state">
        <DetailBackLink />
        <SkeletonGroup label={t("conversations.detailLoading")}>
          <Skeleton height={36} width="55%" />
          <Skeleton height={90} />
          <Skeleton height={150} />
        </SkeletonGroup>
      </section>
    );
  }

  if (conversation.isError) {
    const concealed = shouldConcealTenantScopedData(conversation.error);
    const State =
      conversation.error instanceof APIRequestError &&
      conversation.error.status === 403
        ? ForbiddenState
        : concealed
          ? EmptyState
          : ErrorState;
    return (
      <section className="conversation-detail-panel conversation-detail-panel--state">
        <DetailBackLink />
        <State
          actions={
            concealed ? undefined : (
              <Button
                leadingIcon={<RefreshCw />}
                onClick={() => void conversation.refetch()}
                variant="secondary"
              >
                {t("state.retry")}
              </Button>
            )
          }
          description={
            concealed
              ? t("conversations.notFoundDescription")
              : t("conversations.detailErrorDescription")
          }
          title={
            concealed
              ? t("conversations.notFoundTitle")
              : t("conversations.detailErrorTitle")
          }
        />
      </section>
    );
  }

  const item = conversation.data;
  const readOnly =
    item.class_status === "archived" ||
    item.viewer_access.can_post_messages !== true;
  const pinned = isPinned(item.id);
  const classPath =
    item.kind === "class" && item.class_id
      ? `/app/classrooms/${item.class_id}`
      : null;
  const roomPath =
    item.kind === "room" &&
    item.media_space_id &&
    item.media_space_status === "open"
      ? `/app/media/spaces/${item.media_space_id}/prejoin`
      : null;
  const infoOpen = infoPanel.open;
  const online = isPeerOnline(item);
  const recentBadge = peerPresenceBadge(item);
  const presence =
    item.kind === "direct" ? peerPresenceLine(item.peer_presence) : null;
  const status: { state: string; text: string } = readOnly
    ? { state: "read-only", text: t("conversations.readOnly") }
    : presence
      ? {
          state: online ? "online" : "recent",
          text: t(presence.key, presence.values),
        }
      : item.kind === "direct"
        ? { state: "direct", text: t("conversationInfo.kindDirect") }
        : item.kind === "class"
          ? { state: "class", text: t("conversationInfo.kindClass") }
          : {
              state: "room",
              text: t(
                item.media_space_status === "open"
                  ? "conversations.roomLive"
                  : item.media_space_status === "scheduled"
                    ? "conversations.roomUpcoming"
                    : "conversations.roomEnded",
              ),
            };

  const openInfo = () => {
    infoPanel.setOpen(true);
    window.requestAnimationFrame(() => infoHeading.current?.focus());
  };

  const closeInfo = (returnFocus = true) => {
    infoPanel.setOpen(false);
    if (returnFocus) {
      window.requestAnimationFrame(() => infoToggle.current?.focus());
    }
  };

  const revealThread = () => {
    if (!infoPanel.docked) closeInfo(false);
  };

  return (
    <div
      className="conversation-detail-shell"
      data-info-panel={
        infoOpen ? (infoPanel.docked ? "docked" : "overlay") : undefined
      }
    >
      <article
        aria-labelledby="conversation-detail-title"
        className="conversation-detail-panel"
      >
        <header className="conversation-detail-panel__header">
          <DetailBackLink />
          <span className="conversation-detail-panel__avatar">
            <ConversationAvatar
              conversation={item}
              coverTheme={item.class_id ? coverFor(item.class_id) : undefined}
              size="sm"
            />
            {online && (
              <span aria-hidden="true" className="conversation-presence-dot" />
            )}
            {recentBadge && (
              <span aria-hidden="true" className="conversation-presence-badge">
                {t(recentBadge.key, recentBadge.values)}
              </span>
            )}
          </span>
          <div className="conversation-detail-panel__identity">
            <h2
              id="conversation-detail-title"
              ref={detailHeading}
              tabIndex={-1}
            >
              {conversationDisplayTitle(item)}
            </h2>
            <p
              className="conversation-detail-panel__meta"
              data-state={status.state}
            >
              {status.text}
            </p>
          </div>
          <div className="conversation-detail-panel__actions">
            {classPath && (
              <Link className="conversation-cta" to={classPath}>
                <span>{t("conversations.openClass")}</span>
                <ArrowUpRight aria-hidden="true" />
              </Link>
            )}
            {roomPath && (
              <Link className="conversation-cta" to={roomPath}>
                <span>{t("conversations.openRoom")}</span>
                <ArrowUpRight aria-hidden="true" />
              </Link>
            )}
            <div
              className="conversation-detail-panel__tools"
              ref={setToolsTarget}
            />
            <IconButton
              aria-controls={infoOpen ? "conversation-info-panel" : undefined}
              aria-expanded={infoOpen}
              className="conversation-thread-tools__button conversation-info-toggle"
              data-active={infoOpen || undefined}
              data-tooltip={t("conversationInfo.toggle")}
              label={t("conversationInfo.toggle")}
              onClick={() => (infoOpen ? closeInfo() : openInfo())}
              ref={infoToggle}
              size="sm"
              variant="quiet"
            >
              <PanelRight />
            </IconButton>
          </div>
        </header>

        {(classPath || roomPath) && (
          <div className="conversation-subbar">
            <nav
              aria-label={t("conversations.detailNavLabel")}
              className="conversation-subbar__nav"
            >
              <span aria-current="page" className="conversation-subbar__tab">
                {t("conversations.chatTab")}
              </span>
              {classPath && (
                <>
                  <Link className="conversation-subbar__link" to={classPath}>
                    {t("conversations.openClass")}
                    <ArrowUpRight aria-hidden="true" />
                  </Link>
                  <Link
                    className="conversation-subbar__link"
                    to={`${classPath}?tab=materials`}
                  >
                    {t("conversations.openMaterials")}
                    <ArrowUpRight aria-hidden="true" />
                  </Link>
                </>
              )}
              {roomPath && (
                <Link className="conversation-subbar__link" to={roomPath}>
                  {t("conversations.openRoom")}
                  <ArrowUpRight aria-hidden="true" />
                </Link>
              )}
            </nav>
          </div>
        )}

        <ConversationMessages
          actorID={actorID}
          canPostMessages={!readOnly}
          conversation={item}
          conversationID={item.id}
          formatter={formatter}
          hiddenThroughSequence={hiddenThroughSequence}
          key={item.id}
          readOnlyNotice={
            readOnly ? t("conversations.readOnlyDescription") : undefined
          }
          tenantID={tenantID}
          threadControls={threadControls}
          toolbarTarget={toolsTarget}
        />
      </article>
      {infoOpen && (
        <ConversationInfoPanel
          actorID={actorID}
          closable={!infoPanel.docked}
          conversation={item}
          coverTheme={item.class_id ? coverFor(item.class_id) : undefined}
          headingRef={infoHeading}
          hiddenThroughSequence={hiddenThroughSequence}
          id="conversation-info-panel"
          key={item.id}
          muted={isMuted(item.id)}
          onClose={() => closeInfo()}
          onDeleteHistory={() => onDeleteHistory(item)}
          onMute={(duration) => onMute(item.id, duration)}
          onShowMessage={(messageID) => {
            revealThread();
            threadControls.current?.showMessage(messageID);
          }}
          onTogglePin={() => onTogglePin(item.id)}
          onUnmute={() => onUnmute(item.id)}
          pinned={pinned}
          tenantID={tenantID}
        />
      )}
    </div>
  );
}
