/**
 * MSG-INFO-PANEL-01: Telegram-style conversation info column for Messages.
 *
 * Hero (avatar, name, status) → quick action tiles → shared Photos / Files /
 * Links with sticky tabs and month headers, a select mode for photos and a
 * full-screen photo viewer → detail card built only from real conversation
 * data → "delete" card last (MSG-UX-POLISH-01, ADR-0053 §3). Shared content comes from the thread's own
 * message cache (see app/conversationInfo.ts); attachment bytes are loaded
 * through the authenticated content endpoint into revocable object URLs
 * that never outlive the panel.
 */
import type { Conversation, MessageAttachment } from "@tutorhub/api-client";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogTitle,
  Menu,
  MenuCheckboxItem,
  MenuContent,
  MenuItem,
  MenuSeparator,
  MenuTrigger,
} from "@tutorhub/ui";
import {
  ArrowUpRight,
  Bell,
  BellOff,
  CalendarClock,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  EllipsisVertical,
  FolderOpen,
  GraduationCap,
  ImageOff,
  Lock,
  MessageSquareText,
  Pin,
  PinOff,
  RefreshCw,
  Search,
  ShieldX,
  SquareCheck,
  Trash2,
  TriangleAlert,
  Users,
  Video,
  X,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { Link } from "react-router";
import type { ClassCoverTheme } from "../app/classroomPreferences";
import {
  groupByMonth,
  sharedContentTabs,
  sharedTabCounts,
  useConversationSharedContent,
  useRefreshSharedMediaCounts,
  type SharedAttachmentItem,
  type SharedContentTab,
  type SharedItemSource,
  type SharedLinkItem,
} from "../app/conversationInfo";
import type { ConversationMuteDuration } from "../app/conversationPreferences";
import { fetchConversationAttachmentBlob } from "../app/conversations";
import { useI18n, type TranslationKey } from "../app/i18n";
import {
  isPeerOnline,
  peerPresenceLine,
  useConversationPresenceSettings,
  useUpdateConversationPresence,
} from "../app/presence";
import { useMenuAfterClose } from "../features/chat-actions/useMenuAfterClose";
import {
  attachmentCacheKey,
  chatInitials,
  createAttachmentObjectURLCache,
  formatAttachmentSize,
} from "../features/media/classroomChatMedia";
import { ConversationAvatar } from "./ConversationAvatar";
import { FileTypeIcon } from "./FileTypeIcon";
import "./ConversationInfoPanel.css";

const muteOptions: readonly {
  duration: ConversationMuteDuration;
  label: TranslationKey;
}[] = [
  { duration: "1h", label: "conversations.mute1h" },
  { duration: "4h", label: "conversations.mute4h" },
  { duration: "8am", label: "conversations.mute8am" },
  { duration: "forever", label: "conversations.muteForever" },
];

const tabLabels: Record<SharedContentTab, TranslationKey> = {
  files: "conversationInfo.tabFiles",
  links: "conversationInfo.tabLinks",
  media: "conversationInfo.tabMedia",
};

const classStatusLabels: Record<
  NonNullable<Conversation["class_status"]>,
  TranslationKey
> = {
  active: "conversationInfo.classStatusActive",
  archived: "conversationInfo.classStatusArchived",
  draft: "conversationInfo.classStatusDraft",
};

const roomStatusLabels: Record<
  NonNullable<Conversation["media_space_status"]>,
  TranslationKey
> = {
  cancelled: "conversationInfo.roomStatusCancelled",
  ended: "conversationInfo.roomStatusEnded",
  open: "conversationInfo.roomStatusOpen",
  scheduled: "conversationInfo.roomStatusScheduled",
};

/** MSG-UX-POLISH-01: detail rows use one neutral tile; only delete is red. */
type RowTone = "neutral" | "red";

interface DetailRow {
  icon: ReactNode;
  key: string;
  label: string;
  to?: string;
  tone: RowTone;
  value: string;
}

type LoadAttachment = (attachment: MessageAttachment) => Promise<string>;

export interface ConversationInfoPanelProps {
  actorID: string;
  conversation: Conversation;
  coverTheme?: ClassCoverTheme;
  /** The panel title; focused when the panel is opened from its toggle. */
  headingRef?: RefObject<HTMLHeadingElement | null>;
  /** Messages up to this sequence were deleted on the viewer's side. */
  hiddenThroughSequence?: number;
  id: string;
  muted: boolean;
  onClose: () => void;
  onDeleteHistory: () => void;
  onMute: (duration: ConversationMuteDuration) => void;
  onSearch: () => void;
  onShowMessage: (messageID: string) => void;
  onTogglePin: () => void;
  onUnmute: () => void;
  pinned: boolean;
  tenantID: string;
}

function triggerDownload(url: string, fileName: string) {
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  anchor.rel = "noopener";
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
}

/**
 * Shows the link without its scheme or a lone trailing slash, with
 * percent-encoded letters (e.g. Vietnamese paths) decoded for reading.
 */
function displayURL(text: string) {
  let readable = text;
  try {
    readable = decodeURI(text);
  } catch {
    // Malformed escapes stay as written.
  }
  return readable.replace(/^https?:\/\//iu, "").replace(/\/$/u, "");
}

/** Loads lazily once the element scrolls near the viewport. */
function useInView<T extends Element>(): [
  (element: T | null) => void,
  boolean,
] {
  const [element, setElement] = useState<T | null>(null);
  const [seen, setSeen] = useState(
    () => typeof IntersectionObserver === "undefined",
  );
  useEffect(() => {
    if (!element || seen) return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setSeen(true);
          observer.disconnect();
        }
      },
      { rootMargin: "240px 0px" },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [element, seen]);
  return [setElement, seen];
}

type AttachmentURLStatus = "idle" | "loading" | "ready" | "error";

function useAttachmentURL(
  attachment: MessageAttachment,
  load: LoadAttachment,
  enabled: boolean,
) {
  const [state, setState] = useState<{
    id: string;
    status: Exclude<AttachmentURLStatus, "idle">;
    url?: string;
  } | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!enabled) return undefined;
    let active = true;
    load(attachment)
      .then((url) => {
        if (active) setState({ id: attachment.id, status: "ready", url });
      })
      .catch(() => {
        if (active) setState({ id: attachment.id, status: "error" });
      });
    return () => {
      active = false;
    };
  }, [attachment, attempt, enabled, load]);
  const current = state?.id === attachment.id ? state : null;
  const status: AttachmentURLStatus =
    current?.status ?? (enabled ? "loading" : "idle");
  return {
    retry: () => {
      setState(null);
      setAttempt((value) => value + 1);
    },
    status,
    url: current?.status === "ready" ? current.url : undefined,
  };
}

export function ConversationInfoPanel({
  actorID,
  conversation,
  coverTheme,
  headingRef,
  hiddenThroughSequence = 0,
  id,
  muted,
  onClose,
  onDeleteHistory,
  onMute,
  onSearch,
  onShowMessage,
  onTogglePin,
  onUnmute,
  pinned,
  tenantID,
}: ConversationInfoPanelProps) {
  const { language, t } = useI18n();
  const shared = useConversationSharedContent(
    tenantID,
    conversation.id,
    hiddenThroughSequence,
  );
  const [tab, setTab] = useState<SharedContentTab>("media");
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const [viewerKey, setViewerKey] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);
  const tabRefs = useRef(new Map<SharedContentTab, HTMLButtonElement>());
  const muteTile = useRef<HTMLButtonElement | null>(null);
  const optionsMenu = useMenuAfterClose();
  const muteMenu = useMenuAfterClose();
  const titleID = `${id}-title`;
  const tabPanelID = `${id}-tabpanel`;

  const [cache] = useState(() => createAttachmentObjectURLCache());
  useEffect(() => () => cache.revokeAll(), [cache]);
  const load = useCallback<LoadAttachment>(
    (attachment) =>
      cache.get(attachmentCacheKey(tenantID, attachment.id), () =>
        fetchConversationAttachmentBlob(
          tenantID,
          attachment.conversation_id,
          attachment.id,
        ),
      ),
    [cache, tenantID],
  );

  const locale = language === "vi" ? "vi-VN" : "en-US";
  const dayFormatter = useMemo(
    () =>
      new Intl.DateTimeFormat(locale, {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
      }),
    [locale],
  );
  const formatDay = (value: string) => {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "" : dayFormatter.format(date);
  };
  const authorName = (source: SharedItemSource) =>
    source.authorID === actorID ? t("conversationInfo.you") : source.authorName;

  const { images, files, links } = shared.content;
  // MSG-UX-POLISH-01 (ADR-0053 §3): exact photo and file counts from the
  // server; links only once every page is loaded. Never "N+".
  const counts = sharedTabCounts(
    conversation.shared_media_counts,
    shared.content,
    shared.hasMore,
  );
  useRefreshSharedMediaCounts(
    tenantID,
    conversation.id,
    `${images.length}:${files.length}`,
  );
  const presenceSettings = useConversationPresenceSettings(tenantID);
  const updatePresence = useUpdateConversationPresence(tenantID);
  const viewerIndex =
    viewerKey === null
      ? -1
      : images.findIndex((item) => item.key === viewerKey);
  // The selection only keeps photos that are still listed.
  const selectedItems = images.filter((item) => selected.has(item.key));

  /* ---------- Derived conversation facts ---------- */
  const readOnly =
    conversation.class_status === "archived" ||
    conversation.viewer_access.can_post_messages !== true;
  const classPath =
    conversation.kind === "class" && conversation.class_id
      ? `/app/classrooms/${conversation.class_id}`
      : null;
  const roomPath =
    conversation.kind === "room" &&
    conversation.media_space_id &&
    conversation.media_space_status === "open"
      ? `/app/media/spaces/${conversation.media_space_id}/prejoin`
      : null;
  const online = isPeerOnline(conversation);
  const presence =
    conversation.kind === "direct"
      ? peerPresenceLine(conversation.peer_presence)
      : null;
  const statusLine =
    conversation.kind === "class"
      ? [
          t("conversationInfo.kindClass"),
          conversation.class_status
            ? t(classStatusLabels[conversation.class_status])
            : "",
        ]
      : conversation.kind === "room"
        ? [
            t("conversationInfo.kindRoom"),
            conversation.media_space_status
              ? t(roomStatusLabels[conversation.media_space_status])
              : "",
          ]
        : readOnly
          ? [t("conversationInfo.kindDirect"), t("conversations.readOnly")]
          : [
              presence
                ? t(presence.key, presence.values)
                : t("conversationInfo.kindDirect"),
            ];

  const detailRows: DetailRow[] = [];
  if (conversation.kind === "class") {
    if (conversation.class_status) {
      detailRows.push({
        icon: <GraduationCap />,
        key: "class-status",
        label: t("conversationInfo.rowClassStatus"),
        tone: "neutral",
        value: t(classStatusLabels[conversation.class_status]),
      });
    }
    if (classPath) {
      detailRows.push(
        {
          icon: <CalendarDays />,
          key: "sessions",
          label: t("conversationInfo.rowOpensInClass"),
          to: `${classPath}?tab=sessions`,
          tone: "neutral",
          value: t("conversationInfo.rowSessions"),
        },
        {
          icon: <FolderOpen />,
          key: "materials",
          label: t("conversationInfo.rowOpensInClass"),
          to: `${classPath}?tab=materials`,
          tone: "neutral",
          value: t("conversationInfo.rowMaterials"),
        },
        {
          icon: <Users />,
          key: "members",
          label: t("conversationInfo.rowOpensInClass"),
          to: `${classPath}?tab=members`,
          tone: "neutral",
          value: t("conversationInfo.rowClassMembers"),
        },
      );
    }
  } else if (conversation.kind === "room") {
    if (conversation.media_space_status) {
      detailRows.push({
        icon: <Video />,
        key: "room-status",
        label: t("conversationInfo.rowRoomStatus"),
        tone: "neutral",
        value: t(roomStatusLabels[conversation.media_space_status]),
      });
    }
    if (roomPath) {
      detailRows.push({
        icon: <ArrowUpRight />,
        key: "join",
        label: t("conversationInfo.rowJoinRoomHint"),
        to: roomPath,
        tone: "neutral",
        value: t("conversationInfo.rowJoinRoom"),
      });
    }
  }
  // A direct chat's members are the header itself: no "Members" row.
  const createdDay = formatDay(conversation.created_at);
  if (createdDay) {
    detailRows.push({
      icon: <CalendarClock />,
      key: "created",
      label: t("conversationInfo.rowCreated"),
      tone: "neutral",
      value: createdDay,
    });
  }
  // Being able to post is the normal case; only read-only is worth a row.
  if (readOnly) {
    detailRows.push({
      icon: <Lock />,
      key: "access",
      label: t("conversationInfo.rowAccess"),
      tone: "neutral",
      value: t("conversationInfo.accessReadOnly"),
    });
  }

  /* ---------- Actions ---------- */
  const download = async (attachment: MessageAttachment) => {
    setDownloadError(null);
    try {
      triggerDownload(await load(attachment), attachment.display_name);
      return true;
    } catch {
      setDownloadError(t("conversationInfo.downloadFailed"));
      return false;
    }
  };

  const startSelecting = () => {
    setTab("media");
    setSelected(new Set());
    setSelecting(true);
  };

  const stopSelecting = () => {
    setSelecting(false);
    setSelected(new Set());
  };

  /** Mute and unmute swap the tile, so focus follows the new one. */
  const focusMuteTile = () => {
    window.requestAnimationFrame(() => muteTile.current?.focus());
  };

  const toggleSelected = (key: string) => {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const downloadSelected = async () => {
    if (downloading || selectedItems.length === 0) return;
    setDownloading(true);
    let done = 0;
    for (const item of selectedItems) {
      if (await download(item.attachment)) done += 1;
    }
    setDownloading(false);
    if (done > 0) {
      setAnnouncement(t("conversationInfo.downloadedCount", { count: done }));
    }
  };

  const showSelectedInChat = () => {
    const [only] = selectedItems;
    if (!only) return;
    stopSelecting();
    onShowMessage(only.messageID);
  };

  const selectTab = (next: SharedContentTab, focus = false) => {
    setTab(next);
    if (next !== "media" && selecting) stopSelecting();
    if (focus) tabRefs.current.get(next)?.focus();
  };

  const onTabKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const index = sharedContentTabs.indexOf(tab);
    const last = sharedContentTabs.length - 1;
    const target =
      event.key === "ArrowRight"
        ? index === last
          ? 0
          : index + 1
        : event.key === "ArrowLeft"
          ? index === 0
            ? last
            : index - 1
          : event.key === "Home"
            ? 0
            : event.key === "End"
              ? last
              : null;
    if (target === null) return;
    event.preventDefault();
    const next = sharedContentTabs[target];
    if (next) selectTab(next, true);
  };

  const onPanelKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key !== "Escape" || event.defaultPrevented) return;
    // Menus and the viewer are portals: their own Escape stays theirs.
    if (
      !(event.target instanceof Node) ||
      !event.currentTarget.contains(event.target)
    ) {
      return;
    }
    event.preventDefault();
    if (selecting) stopSelecting();
    else onClose();
  };

  /* ---------- Shared content ---------- */
  const renderState = () => {
    if (shared.status === "loading") {
      return (
        <div
          aria-label={t("conversationInfo.loading")}
          className="conversation-info__loading"
          data-tab={tab}
          role="status"
        >
          {tab === "media" ? (
            <div aria-hidden="true" className="conversation-info__grid">
              {Array.from({ length: 9 }, (_, index) => (
                <span className="conversation-info__skeleton" key={index} />
              ))}
            </div>
          ) : (
            Array.from({ length: 4 }, (_, index) => (
              <span
                aria-hidden="true"
                className="conversation-info__skeleton-row"
                key={index}
              >
                <span className="conversation-info__skeleton conversation-info__skeleton--tile" />
                <span className="conversation-info__skeleton-lines">
                  <span className="conversation-info__skeleton" />
                  <span className="conversation-info__skeleton" />
                </span>
              </span>
            ))
          )}
        </div>
      );
    }
    if (shared.status === "forbidden") {
      return (
        <InfoState
          description={t("conversationInfo.forbiddenHint")}
          icon={<ShieldX />}
          title={t("conversationInfo.forbiddenTitle")}
          tone="forbidden"
        />
      );
    }
    if (shared.status === "error") {
      return (
        <InfoState
          action={
            <button
              className="conversation-info__state-button"
              onClick={shared.retry}
              type="button"
            >
              <RefreshCw aria-hidden="true" />
              {t("state.retry")}
            </button>
          }
          description={t("conversationInfo.errorHint")}
          detail={
            shared.requestID
              ? t("conversationInfo.requestID", { id: shared.requestID })
              : undefined
          }
          icon={<TriangleAlert />}
          title={t("conversationInfo.errorTitle")}
          tone="error"
        />
      );
    }
    return null;
  };

  const emptyCopy: Record<
    SharedContentTab,
    { hint: TranslationKey; title: TranslationKey }
  > = {
    files: {
      hint: "conversationInfo.emptyFilesHint",
      title: "conversationInfo.emptyFilesTitle",
    },
    links: {
      hint: "conversationInfo.emptyLinksHint",
      title: "conversationInfo.emptyLinksTitle",
    },
    media: {
      hint: "conversationInfo.emptyMediaHint",
      title: "conversationInfo.emptyMediaTitle",
    },
  };

  const renderMedia = () =>
    groupByMonth(images, language).map((group) => {
      const headingID = `${id}-media-${group.key}`;
      return (
        <section
          aria-labelledby={headingID}
          className="conversation-info__group"
          key={group.key}
        >
          <h4 className="conversation-info__month" id={headingID}>
            {group.label}
          </h4>
          <ul className="conversation-info__grid">
            {group.items.map((item) => (
              <li key={item.key}>
                <SharedPhoto
                  item={item}
                  load={load}
                  onActivate={() =>
                    selecting
                      ? toggleSelected(item.key)
                      : setViewerKey(item.key)
                  }
                  selected={selected.has(item.key)}
                  selecting={selecting}
                />
              </li>
            ))}
          </ul>
        </section>
      );
    });

  const renderFiles = () =>
    groupByMonth(files, language).map((group) => {
      const headingID = `${id}-files-${group.key}`;
      return (
        <section
          aria-labelledby={headingID}
          className="conversation-info__group"
          key={group.key}
        >
          <h4 className="conversation-info__month" id={headingID}>
            {group.label}
          </h4>
          <ul className="conversation-info__list">
            {group.items.map((item) => (
              <li className="conversation-info__file" key={item.key}>
                <button
                  aria-label={t("conversationInfo.fileShowInChat", {
                    name: item.attachment.display_name,
                  })}
                  className="conversation-info__file-main"
                  onClick={() => onShowMessage(item.messageID)}
                  type="button"
                >
                  <FileTypeIcon
                    fileName={item.attachment.display_name}
                    mediaType={item.attachment.media_type}
                  />
                  <span className="conversation-info__file-text">
                    <span className="conversation-info__file-name">
                      {item.attachment.display_name}
                    </span>
                    <span className="conversation-info__file-meta">
                      {[
                        formatAttachmentSize(
                          item.attachment.size_bytes,
                          language,
                        ),
                        authorName(item),
                        formatDay(item.createdAt),
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </span>
                </button>
                <button
                  aria-label={t("conversationInfo.downloadFile", {
                    name: item.attachment.display_name,
                  })}
                  className="conversation-info__round-button"
                  onClick={() => void download(item.attachment)}
                  type="button"
                >
                  <Download aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        </section>
      );
    });

  const renderLinks = () =>
    groupByMonth(links, language).map((group) => {
      const headingID = `${id}-links-${group.key}`;
      return (
        <section
          aria-labelledby={headingID}
          className="conversation-info__group"
          key={group.key}
        >
          <h4 className="conversation-info__month" id={headingID}>
            {group.label}
          </h4>
          <ul className="conversation-info__list">
            {group.items.map((item) => (
              <SharedLinkRow
                authorName={authorName(item)}
                day={formatDay(item.createdAt)}
                item={item}
                key={item.key}
                onShowMessage={onShowMessage}
              />
            ))}
          </ul>
        </section>
      );
    });

  const stateView = renderState();
  // The empty state follows what is loaded; the badge follows the server.
  const loadedCount =
    tab === "media"
      ? images.length
      : tab === "files"
        ? files.length
        : links.length;
  // Older pages can only add items when the server count says there are any.
  const mayHaveOlder = shared.hasMore && counts[tab] !== 0;

  return (
    <aside
      // A stable landmark name: the visible title becomes "N selected".
      aria-label={t("conversationInfo.title")}
      className="conversation-info"
      data-selecting={selecting || undefined}
      id={id}
      onKeyDown={onPanelKeyDown}
    >
      <header className="conversation-info__header">
        <button
          aria-label={t(
            selecting
              ? "conversationInfo.cancelSelect"
              : "conversationInfo.close",
          )}
          className="conversation-info__icon-button"
          onClick={selecting ? stopSelecting : onClose}
          type="button"
        >
          <X aria-hidden="true" />
        </button>
        <h2
          className="conversation-info__title"
          id={titleID}
          ref={headingRef}
          tabIndex={-1}
        >
          {selecting
            ? t("conversationInfo.selectedCount", {
                count: selectedItems.length,
              })
            : t("conversationInfo.title")}
        </h2>
        <Menu>
          <MenuTrigger asChild>
            <button
              aria-label={t("conversationInfo.moreOptions")}
              className="conversation-info__icon-button"
              type="button"
            >
              <EllipsisVertical aria-hidden="true" />
            </button>
          </MenuTrigger>
          <MenuContent
            align="end"
            className="conversation-row-menu conversation-info-menu"
            onCloseAutoFocus={optionsMenu.onCloseAutoFocus}
          >
            <MenuItem
              disabled={images.length === 0 || selecting}
              onSelect={startSelecting}
            >
              <SquareCheck aria-hidden="true" />
              {t("conversationInfo.menuSelect")}
            </MenuItem>
            <MenuItem
              onSelect={() =>
                // The thread's search field takes focus, not ⋮.
                optionsMenu.schedule(() => {
                  onSearch();
                  return true;
                })
              }
            >
              <Search aria-hidden="true" />
              {t("conversationInfo.menuSearch")}
            </MenuItem>
            {conversation.kind === "direct" && (
              <MenuCheckboxItem
                checked={presenceSettings?.share_presence ?? true}
                onCheckedChange={(checked) =>
                  updatePresence.mutate(checked === true)
                }
              >
                {t("conversations.presenceShare")}
              </MenuCheckboxItem>
            )}
            {classPath && (
              <MenuItem asChild>
                <Link to={classPath}>
                  <GraduationCap aria-hidden="true" />
                  {t("conversations.openClass")}
                </Link>
              </MenuItem>
            )}
            {roomPath && (
              <MenuItem asChild>
                <Link to={roomPath}>
                  <Video aria-hidden="true" />
                  {t("conversations.openRoom")}
                </Link>
              </MenuItem>
            )}
            <MenuSeparator />
            <MenuItem
              // The dialog opens once the menu has handed focus back to ⋮,
              // so Cancel returns focus there.
              onSelect={() =>
                optionsMenu.schedule(() => {
                  window.setTimeout(onDeleteHistory, 0);
                  return false;
                })
              }
              tone="danger"
            >
              <Trash2 aria-hidden="true" />
              {t("conversations.menuDelete")}
            </MenuItem>
          </MenuContent>
        </Menu>
      </header>

      <div className="conversation-info__scroller scroll-autohide">
        <section className="conversation-info__hero">
          <span className="conversation-info__avatar">
            <ConversationAvatar
              conversation={conversation}
              coverTheme={conversation.class_id ? coverTheme : undefined}
              size="lg"
            />
            {online && (
              <span
                aria-hidden="true"
                className="conversation-info__presence-dot"
              />
            )}
          </span>
          <h3 className="conversation-info__name">{conversation.title}</h3>
          <p
            className="conversation-info__status"
            data-online={online || undefined}
          >
            {statusLine.filter(Boolean).join(" · ")}
          </p>
          {updatePresence.isError && (
            <p className="conversation-info__inline-error" role="alert">
              {t("conversations.presenceShareError")}
            </p>
          )}
        </section>

        <div
          aria-label={t("conversationInfo.actionsLabel")}
          className="conversation-info__actions"
          role="group"
        >
          {muted ? (
            <button
              className="conversation-info__tile"
              data-active="true"
              onClick={() => {
                onUnmute();
                focusMuteTile();
              }}
              ref={muteTile}
              type="button"
            >
              <BellOff aria-hidden="true" />
              <span>{t("conversationInfo.actionUnmute")}</span>
            </button>
          ) : (
            <Menu>
              <MenuTrigger asChild>
                <button
                  className="conversation-info__tile"
                  ref={muteTile}
                  type="button"
                >
                  <Bell aria-hidden="true" />
                  <span>{t("conversationInfo.actionMute")}</span>
                </button>
              </MenuTrigger>
              <MenuContent
                align="start"
                className="conversation-row-menu conversation-info-menu"
                onCloseAutoFocus={muteMenu.onCloseAutoFocus}
              >
                {muteOptions.map((option) => (
                  <MenuItem
                    key={option.duration}
                    onSelect={() =>
                      muteMenu.schedule(() => {
                        onMute(option.duration);
                        focusMuteTile();
                        return true;
                      })
                    }
                  >
                    {t(option.label)}
                  </MenuItem>
                ))}
              </MenuContent>
            </Menu>
          )}
          <button
            className="conversation-info__tile"
            data-active={pinned || undefined}
            onClick={onTogglePin}
            type="button"
          >
            {pinned ? (
              <PinOff aria-hidden="true" />
            ) : (
              <Pin aria-hidden="true" />
            )}
            <span>
              {t(
                pinned
                  ? "conversationInfo.actionUnpin"
                  : "conversationInfo.actionPin",
              )}
            </span>
          </button>
          {classPath && (
            <Link className="conversation-info__tile" to={classPath}>
              <GraduationCap aria-hidden="true" />
              <span>{t("conversationInfo.actionClass")}</span>
            </Link>
          )}
          {roomPath && (
            <Link className="conversation-info__tile" to={roomPath}>
              <Video aria-hidden="true" />
              <span>{t("conversationInfo.actionRoom")}</span>
            </Link>
          )}
        </div>

        <section
          aria-label={t("conversationInfo.tabsLabel")}
          className="conversation-info__shared"
        >
          <div className="conversation-info__tabbar">
            <div
              aria-label={t("conversationInfo.tabsLabel")}
              className="conversation-info__tabs"
              onKeyDown={onTabKeyDown}
              role="tablist"
            >
              {sharedContentTabs.map((value) => (
                <button
                  aria-controls={tabPanelID}
                  aria-selected={tab === value}
                  className="conversation-info__tab"
                  id={`${id}-tab-${value}`}
                  key={value}
                  onClick={() => selectTab(value)}
                  ref={(element) => {
                    if (element) tabRefs.current.set(value, element);
                    else tabRefs.current.delete(value);
                  }}
                  role="tab"
                  tabIndex={tab === value ? 0 : -1}
                  type="button"
                >
                  {t(tabLabels[value])}
                  {shared.status === "ready" && (counts[value] ?? 0) > 0 && (
                    <span className="conversation-info__tab-count">
                      {counts[value]}
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>

          <div
            aria-labelledby={`${id}-tab-${tab}`}
            className="conversation-info__content"
            data-tab={tab}
            id={tabPanelID}
            role="tabpanel"
          >
            {stateView ??
              (loadedCount === 0 ? (
                <InfoState
                  description={t(
                    mayHaveOlder
                      ? "conversationInfo.emptyMoreHint"
                      : emptyCopy[tab].hint,
                  )}
                  title={t(emptyCopy[tab].title)}
                  tone="empty"
                />
              ) : tab === "media" ? (
                renderMedia()
              ) : tab === "files" ? (
                renderFiles()
              ) : (
                renderLinks()
              ))}

            {shared.status === "ready" && shared.hasMore && (
              <div className="conversation-info__more">
                {shared.loadMoreFailed && (
                  <p className="conversation-info__inline-error" role="alert">
                    {t("conversationInfo.loadMoreFailed")}
                  </p>
                )}
                <button
                  aria-busy={shared.loadingMore || undefined}
                  className="conversation-info__more-button"
                  disabled={shared.loadingMore}
                  onClick={shared.loadMore}
                  type="button"
                >
                  {shared.loadingMore ? (
                    <RefreshCw
                      aria-hidden="true"
                      className="conversation-info__spin"
                    />
                  ) : null}
                  {t(
                    shared.loadingMore
                      ? "conversationInfo.loadingMore"
                      : "conversationInfo.loadMore",
                  )}
                </button>
                <p className="conversation-info__more-hint">
                  {t("conversationInfo.loadedHint")}
                </p>
              </div>
            )}
          </div>
        </section>
        <section
          aria-label={t("conversationInfo.detailsLabel")}
          className="conversation-info__card"
        >
          <ul className="conversation-info__rows">
            {detailRows.map((row) => {
              const body = (
                <>
                  <span
                    aria-hidden="true"
                    className="conversation-info__row-icon"
                    data-tone={row.tone}
                  >
                    {row.icon}
                  </span>
                  <span className="conversation-info__row-text">
                    <span className="conversation-info__row-value">
                      {row.value}
                    </span>
                    <span className="conversation-info__row-label">
                      {row.label}
                    </span>
                  </span>
                  {row.to && (
                    <ChevronRight
                      aria-hidden="true"
                      className="conversation-info__row-chevron"
                    />
                  )}
                </>
              );
              return (
                <li key={row.key}>
                  {row.to ? (
                    <Link
                      className="conversation-info__row conversation-info__row--link"
                      to={row.to}
                    >
                      {body}
                    </Link>
                  ) : (
                    <div className="conversation-info__row">{body}</div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>

        <section className="conversation-info__card">
          <button
            className="conversation-info__row conversation-info__row--danger"
            onClick={onDeleteHistory}
            type="button"
          >
            <span
              aria-hidden="true"
              className="conversation-info__row-icon"
              data-tone="red"
            >
              <Trash2 />
            </span>
            <span className="conversation-info__row-text">
              <span className="conversation-info__row-value">
                {t("conversations.menuDelete")}
              </span>
              <span className="conversation-info__row-label">
                {t("conversationInfo.deleteHint")}
              </span>
            </span>
          </button>
        </section>
      </div>

      {downloadError && (
        <p className="conversation-info__toast" role="alert">
          {downloadError}
          <button
            aria-label={t("conversationInfo.dismiss")}
            onClick={() => setDownloadError(null)}
            type="button"
          >
            <X aria-hidden="true" />
          </button>
        </p>
      )}

      {selecting && (
        <div
          aria-label={t("conversationInfo.selectionToolbar")}
          className="conversation-info__selectbar"
          role="toolbar"
        >
          <button
            aria-busy={downloading || undefined}
            disabled={selectedItems.length === 0 || downloading}
            onClick={() => void downloadSelected()}
            type="button"
          >
            <Download aria-hidden="true" />
            <span>{t("conversationInfo.download")}</span>
          </button>
          <button
            disabled={selectedItems.length !== 1}
            onClick={showSelectedInChat}
            type="button"
          >
            <MessageSquareText aria-hidden="true" />
            <span>{t("conversationInfo.showInChatShort")}</span>
          </button>
          <button onClick={stopSelecting} type="button">
            <X aria-hidden="true" />
            <span>{t("conversationInfo.cancel")}</span>
          </button>
        </div>
      )}

      <p aria-live="polite" className="visually-hidden" role="status">
        {announcement}
      </p>

      <ConversationMediaViewer
        actorID={actorID}
        index={viewerIndex}
        items={images}
        load={load}
        onClose={() => setViewerKey(null)}
        onDownload={(attachment) => void download(attachment)}
        onSelect={(key) => setViewerKey(key)}
        onShowInChat={onShowMessage}
      />
    </aside>
  );
}

function InfoState({
  action,
  description,
  detail,
  icon,
  title,
  tone,
}: {
  action?: ReactNode;
  description: string;
  detail?: string;
  icon?: ReactNode;
  title: string;
  tone: "empty" | "error" | "forbidden";
}) {
  return (
    <div
      className="conversation-info__state"
      data-tone={tone}
      role={tone === "error" ? "alert" : "status"}
    >
      {icon && (
        <span aria-hidden="true" className="conversation-info__state-icon">
          {icon}
        </span>
      )}
      <p className="conversation-info__state-title">{title}</p>
      <p className="conversation-info__state-text">{description}</p>
      {detail && <p className="conversation-info__state-detail">{detail}</p>}
      {action}
    </div>
  );
}

function SharedPhoto({
  item,
  load,
  onActivate,
  selected,
  selecting,
}: {
  item: SharedAttachmentItem;
  load: LoadAttachment;
  onActivate: () => void;
  selected: boolean;
  selecting: boolean;
}) {
  const { t } = useI18n();
  const [ref, inView] = useInView<HTMLButtonElement>();
  const image = useAttachmentURL(item.attachment, load, inView);
  const name = item.attachment.display_name;
  const failed = image.status === "error";
  return (
    <button
      aria-busy={image.status === "loading" || undefined}
      aria-label={t(
        selecting
          ? "conversationInfo.selectPhoto"
          : failed
            ? "conversationInfo.retryPhoto"
            : "conversationInfo.openPhoto",
        { name },
      )}
      aria-pressed={selecting ? selected : undefined}
      className="conversation-info__thumb"
      data-selected={selected || undefined}
      data-status={image.status}
      onClick={failed && !selecting ? image.retry : onActivate}
      ref={ref}
      type="button"
    >
      {image.url ? (
        <img alt="" decoding="async" draggable={false} src={image.url} />
      ) : failed ? (
        <ImageOff
          aria-hidden="true"
          className="conversation-info__thumb-error"
        />
      ) : (
        <span aria-hidden="true" className="conversation-info__skeleton" />
      )}
      {selecting && (
        <span aria-hidden="true" className="conversation-info__check">
          {selected && <Check />}
        </span>
      )}
    </button>
  );
}

function SharedLinkRow({
  authorName,
  day,
  item,
  onShowMessage,
}: {
  authorName: string;
  day: string;
  item: SharedLinkItem;
  onShowMessage: (messageID: string) => void;
}) {
  const { t } = useI18n();
  const letter = Array.from(item.host)[0]?.toLocaleUpperCase() ?? "#";
  return (
    <li className="conversation-info__link">
      <span aria-hidden="true" className="conversation-info__link-tile">
        {letter}
      </span>
      <span className="conversation-info__link-text">
        <a
          className="conversation-info__link-title"
          href={item.href}
          rel="noopener noreferrer nofollow"
          target="_blank"
        >
          {displayURL(item.text)}
          <span className="visually-hidden">
            {` ${t("conversationInfo.opensInNewTab")}`}
          </span>
        </a>
        <span className="conversation-info__link-host">{item.host}</span>
        <span className="conversation-info__link-meta">
          {[authorName, day].filter(Boolean).join(" · ")}
        </span>
      </span>
      <button
        aria-label={t("conversationInfo.linkShowInChat", { host: item.host })}
        className="conversation-info__round-button"
        onClick={() => onShowMessage(item.messageID)}
        type="button"
      >
        <MessageSquareText aria-hidden="true" />
      </button>
    </li>
  );
}

/** Thumbnails shown on each side of the current photo in the filmstrip. */
const FILMSTRIP_RADIUS = 6;

function ConversationMediaViewer({
  actorID,
  index,
  items,
  load,
  onClose,
  onDownload,
  onSelect,
  onShowInChat,
}: {
  actorID: string;
  index: number;
  items: readonly SharedAttachmentItem[];
  load: LoadAttachment;
  onClose: () => void;
  onDownload: (attachment: MessageAttachment) => void;
  onSelect: (key: string) => void;
  onShowInChat: (messageID: string) => void;
}) {
  const { language, t } = useI18n();
  const item = index >= 0 ? items[index] : undefined;
  const leavingToChat = useRef<string | null>(null);
  const formatter = useMemo(
    () =>
      new Intl.DateTimeFormat(language === "vi" ? "vi-VN" : "en-US", {
        dateStyle: "medium",
        timeStyle: "short",
      }),
    [language],
  );

  const go = (offset: number) => {
    const next = items[index + offset];
    if (next) onSelect(next.key);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      go(-1);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      go(1);
    }
  };

  const start = Math.max(0, index - FILMSTRIP_RADIUS);
  const strip = items.slice(start, index + FILMSTRIP_RADIUS + 1);
  const sender = item
    ? item.authorID === actorID
      ? t("conversationInfo.you")
      : item.authorName
    : "";
  const sentAt = item ? new Date(item.createdAt) : null;

  return (
    <Dialog
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      open={item !== undefined}
    >
      {item && (
        <DialogContent
          aria-describedby={undefined}
          className="conversation-media-viewer"
          hideClose
          onCloseAutoFocus={(event) => {
            const messageID = leavingToChat.current;
            if (!messageID) return;
            // "Show in chat" hands focus to the message in the thread.
            leavingToChat.current = null;
            event.preventDefault();
            onShowInChat(messageID);
          }}
          onKeyDown={onKeyDown}
        >
          <DialogTitle className="visually-hidden">
            {t("conversationInfo.viewerTitle", {
              name: item.attachment.display_name,
            })}
          </DialogTitle>
          <div className="conversation-media-viewer__top">
            <span className="conversation-media-viewer__sender">
              <span
                aria-hidden="true"
                className="conversation-media-viewer__initials"
              >
                {chatInitials(sender)}
              </span>
              <span className="conversation-media-viewer__sender-text">
                <strong>{sender}</strong>
                <span>
                  {sentAt && !Number.isNaN(sentAt.getTime())
                    ? formatter.format(sentAt)
                    : ""}
                </span>
              </span>
            </span>
            <span className="conversation-media-viewer__counter">
              {t("conversationInfo.viewerCounter", {
                index: index + 1,
                total: items.length,
              })}
            </span>
            <span className="conversation-media-viewer__actions">
              <button
                className="conversation-media-viewer__text-button"
                onClick={() => {
                  leavingToChat.current = item.messageID;
                  onClose();
                }}
                type="button"
              >
                <MessageSquareText aria-hidden="true" />
                <span>{t("conversationInfo.showInChat")}</span>
              </button>
              <button
                aria-label={t("conversationInfo.downloadFile", {
                  name: item.attachment.display_name,
                })}
                className="conversation-media-viewer__icon-button"
                onClick={() => onDownload(item.attachment)}
                type="button"
              >
                <Download aria-hidden="true" />
              </button>
              <DialogClose asChild>
                <button
                  aria-label={t("conversationInfo.viewerClose")}
                  className="conversation-media-viewer__icon-button"
                  type="button"
                >
                  <X aria-hidden="true" />
                </button>
              </DialogClose>
            </span>
          </div>

          <div className="conversation-media-viewer__stage">
            <button
              aria-label={t("conversationInfo.viewerPrevious")}
              className="conversation-media-viewer__nav"
              data-side="previous"
              disabled={index <= 0}
              onClick={() => go(-1)}
              type="button"
            >
              <ChevronLeft aria-hidden="true" />
            </button>
            <ViewerImage item={item} key={item.key} load={load} />
            <button
              aria-label={t("conversationInfo.viewerNext")}
              className="conversation-media-viewer__nav"
              data-side="next"
              disabled={index >= items.length - 1}
              onClick={() => go(1)}
              type="button"
            >
              <ChevronRight aria-hidden="true" />
            </button>
          </div>

          {items.length > 1 && (
            <ul
              aria-label={t("conversationInfo.viewerFilmstrip")}
              className="conversation-media-viewer__strip"
            >
              {strip.map((entry, offset) => (
                <li key={entry.key}>
                  <FilmstripThumb
                    current={entry.key === item.key}
                    item={entry}
                    label={t("conversationInfo.viewerShowPhoto", {
                      index: start + offset + 1,
                    })}
                    load={load}
                    onSelect={() => onSelect(entry.key)}
                  />
                </li>
              ))}
            </ul>
          )}
        </DialogContent>
      )}
    </Dialog>
  );
}

function ViewerImage({
  item,
  load,
}: {
  item: SharedAttachmentItem;
  load: LoadAttachment;
}) {
  const { language, t } = useI18n();
  const image = useAttachmentURL(item.attachment, load, true);
  const { attachment } = item;
  return (
    <figure className="conversation-media-viewer__figure">
      {image.url ? (
        <img alt={attachment.display_name} src={image.url} />
      ) : image.status === "error" ? (
        <span className="conversation-media-viewer__error" role="alert">
          <ImageOff aria-hidden="true" />
          <span>{t("conversationInfo.photoError")}</span>
          <button onClick={image.retry} type="button">
            <RefreshCw aria-hidden="true" />
            {t("state.retry")}
          </button>
        </span>
      ) : (
        <span
          aria-label={t("conversationInfo.photoLoading")}
          className="conversation-media-viewer__loading"
          role="status"
        />
      )}
      <figcaption>
        {attachment.display_name}
        {` · ${formatAttachmentSize(attachment.size_bytes, language)}`}
        {attachment.width_px && attachment.height_px
          ? ` · ${attachment.width_px}×${attachment.height_px}`
          : ""}
      </figcaption>
    </figure>
  );
}

function FilmstripThumb({
  current,
  item,
  label,
  load,
  onSelect,
}: {
  current: boolean;
  item: SharedAttachmentItem;
  label: string;
  load: LoadAttachment;
  onSelect: () => void;
}) {
  const image = useAttachmentURL(item.attachment, load, true);
  return (
    <button
      aria-current={current || undefined}
      aria-label={label}
      className="conversation-media-viewer__thumb"
      onClick={onSelect}
      type="button"
    >
      {image.url ? (
        <img alt="" draggable={false} src={image.url} />
      ) : (
        <span aria-hidden="true" />
      )}
    </button>
  );
}
