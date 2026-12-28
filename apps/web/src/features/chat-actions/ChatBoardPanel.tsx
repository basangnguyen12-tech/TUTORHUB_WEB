import {
  Button,
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerTitle,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@tutorhub/ui";
import {
  ChevronDown,
  ChevronLeft,
  Lock,
  MessageSquareText,
  Pin,
  PinOff,
  Plus,
  Star,
  StarOff,
  Users,
} from "lucide-react";
import { useId, useRef, useState, type ReactNode } from "react";
import { useI18n, type TranslationKey } from "../../app/i18n";
import "./chatActions.css";

/** MSG-SYNC-03: one shared pin (GET …/pins). */
export interface ChatBoardPinEntry {
  readonly authorAvatarURL?: string | null;
  readonly authorName: string;
  readonly createdAt: string;
  readonly excerpt: string;
  readonly messageID: string;
  readonly pinnedByName?: string;
  readonly sequence: number;
}

/** MSG-SYNC-03: one shared poll (GET …/polls), rendered as its live card. */
export interface ChatBoardPollEntry {
  readonly card: ReactNode;
  readonly createdAt: string;
  readonly messageID: string;
  readonly sequence: number;
}

/** MSG-SYNC-04: one of the viewer's starred messages (GET …/viewer-marks). */
export interface ChatBoardStarEntry {
  readonly authorAvatarURL?: string | null;
  readonly authorName: string;
  readonly createdAt: string;
  readonly excerpt: string;
  readonly messageID: string;
  /** Rendered poll card when the starred message is a poll. */
  readonly poll: ReactNode | null;
}

/** A server-backed list: what it holds and how far it got. */
export interface ChatBoardSource<Entry> {
  readonly entries: readonly Entry[];
  readonly forbidden: boolean;
  readonly hasMore?: boolean;
  readonly loadingMore?: boolean;
  readonly onLoadMore?: () => void;
  readonly onRetry: () => void;
  readonly status: "pending" | "error" | "success";
}

/**
 * MSG-SYNC-05B (ADR-0048 v2 §6, D5): the class switch that lets every
 * member who can post pin messages, for class moderators only.
 */
export interface ChatBoardMemberPinSetting {
  readonly allowed: boolean;
  /** Why the last change failed, when it did. */
  readonly error: string | null;
  readonly onChange: (allowed: boolean) => void;
  readonly pending: boolean;
}

type SharedTab = "all" | "pinned" | "polls";

const sharedTabs: readonly {
  empty: TranslationKey;
  label: TranslationKey;
  value: SharedTab;
}[] = [
  {
    empty: "chatActions.boardEmptyAll",
    label: "chatActions.boardAll",
    value: "all",
  },
  {
    empty: "chatActions.boardEmptyPinned",
    label: "chatActions.boardPinned",
    value: "pinned",
  },
  {
    empty: "chatActions.boardEmptyPolls",
    label: "chatActions.boardPolls",
    value: "polls",
  },
];

/**
 * MSG-ACTIONS-ZALO-01 (Zalo ref 5a6ae253) + MSG-SYNC-03 (ADR-0048 v2 §4,
 * research §5.2): the conversation Board, a right drawer in two clearly
 * separate regions. "Shared board · Everyone sees this" holds the server's
 * pins and polls (All | Pinned | Polls; no Polls tab in a direct chat, D4),
 * each with loading, empty and error + Try again. "🔒 My stars · Only you
 * see this" holds the viewer's starred messages, server-synced across the
 * viewer's devices since MSG-SYNC-04 and paged the same way. MSG-SYNC-05B:
 * class moderators also get "Allow students to pin messages" at the top of
 * the shared region.
 */
export function ChatBoardPanel({
  avatar,
  formatTime,
  initialTab = "all",
  memberPinSetting,
  onCreatePoll,
  onOpenChange,
  onUnpin,
  onUnstar,
  onViewOriginal,
  open,
  pins,
  polls,
  returnFocus,
  starred,
}: {
  avatar: (avatarURL?: string | null) => ReactNode;
  formatTime: (value: string) => string;
  initialTab?: SharedTab;
  /** MSG-SYNC-05B: present only for class moderators. */
  memberPinSetting?: ChatBoardMemberPinSetting;
  onCreatePoll?: () => void;
  onOpenChange: (open: boolean) => void;
  /** Absent when the viewer may not unpin for everyone (D5). */
  onUnpin?: (messageID: string) => void;
  onUnstar: (messageID: string) => void;
  /** Close the Board and bring the message into view. */
  onViewOriginal: (messageID: string) => void;
  open: boolean;
  pins: ChatBoardSource<ChatBoardPinEntry>;
  /** Null in a direct conversation: polls are class and room only (D4). */
  polls: ChatBoardSource<ChatBoardPollEntry> | null;
  /** Where focus goes when the Board closes (it has no Radix trigger). */
  returnFocus?: () => void;
  /** MSG-SYNC-04: the viewer's own stars (server, every device). */
  starred: ChatBoardSource<ChatBoardStarEntry>;
}) {
  const { t } = useI18n();
  const tabs = polls
    ? sharedTabs
    : sharedTabs.filter((item) => item.value !== "polls");
  const [chosenTab, setTab] = useState<SharedTab>(initialTab);
  const tab = tabs.some((item) => item.value === chosenTab) ? chosenTab : "all";
  const [starsOpen, setStarsOpen] = useState(true);
  const jumpTarget = useRef<string | null>(null);
  /** Closed by a click elsewhere: focus stays where the viewer clicked. */
  const dismissedOutside = useRef(false);
  const baseID = useId();
  const sharedTitleID = `${baseID}-shared`;
  const privateTitleID = `${baseID}-private`;
  const starsID = `${baseID}-stars`;
  const memberPinsNoteID = `${baseID}-member-pins-note`;

  const viewOriginal = (messageID: string) => {
    jumpTarget.current = messageID;
    onOpenChange(false);
  };

  const pollIDs = new Set(polls?.entries.map((entry) => entry.messageID));
  const pinnedIDs = new Set(pins.entries.map((entry) => entry.messageID));

  const footer = (createdAt: string, messageID: string) => (
    <p className="chat-board-card__footer">
      <time dateTime={createdAt}>{formatTime(createdAt)}</time>
      <span aria-hidden="true"> | </span>
      <button
        className="chat-board-card__link"
        onClick={() => viewOriginal(messageID)}
        type="button"
      >
        {t("chatActions.boardViewOriginal")}
      </button>
    </p>
  );

  const unpinButton = (messageID: string) =>
    onUnpin ? (
      <button
        className="chat-board-card__action"
        onClick={() => onUnpin(messageID)}
        type="button"
      >
        <PinOff aria-hidden="true" />
        {t("chatActions.boardUnpin")}
      </button>
    ) : null;

  const renderPin = (entry: ChatBoardPinEntry) => (
    <article
      aria-label={`${entry.authorName}: ${entry.excerpt}`}
      className="chat-board-card"
    >
      <header className="chat-board-card__header">
        {avatar(entry.authorAvatarURL)}
        <span className="chat-board-card__who">
          <strong>{entry.authorName}</strong>
          <span className="chat-board-card__labels">
            <span>
              <Pin aria-hidden="true" />
              {entry.pinnedByName
                ? t("chatActions.boardPinnedBy", { name: entry.pinnedByName })
                : t("chatActions.boardPinned")}
            </span>
          </span>
        </span>
      </header>
      <blockquote className="chat-board-card__quote">
        <MessageSquareText aria-hidden="true" />
        <span>{entry.excerpt}</span>
      </blockquote>
      {footer(entry.createdAt, entry.messageID)}
      <div className="chat-board-card__actions">
        {unpinButton(entry.messageID)}
      </div>
    </article>
  );

  const renderPoll = (entry: ChatBoardPollEntry) => (
    <article className="chat-board-card chat-board-card--poll">
      {entry.card}
      {footer(entry.createdAt, entry.messageID)}
      {pinnedIDs.has(entry.messageID) && (
        <div className="chat-board-card__actions">
          <span className="chat-board-card__badge">
            <Pin aria-hidden="true" />
            {t("chatActions.boardPinned")}
          </span>
          {unpinButton(entry.messageID)}
        </div>
      )}
    </article>
  );

  type SharedItem =
    | { kind: "pin"; entry: ChatBoardPinEntry; sequence: number }
    | { kind: "poll"; entry: ChatBoardPollEntry; sequence: number };

  const sharedList = (value: SharedTab): SharedItem[] => {
    const pinItems = pins.entries
      // A pinned poll shows as its live card under All.
      .filter((entry) => value !== "all" || !pollIDs.has(entry.messageID))
      .map((entry) => ({
        entry,
        kind: "pin" as const,
        sequence: entry.sequence,
      }));
    const pollItems = (polls?.entries ?? []).map((entry) => ({
      entry,
      kind: "poll" as const,
      sequence: entry.sequence,
    }));
    if (value === "pinned") return pinItems; // pinned_at newest first
    if (value === "polls") return pollItems;
    return [...pinItems, ...pollItems].sort(
      (left, right) => right.sequence - left.sequence,
    );
  };

  const sourceState = (value: SharedTab) => {
    const sources =
      value === "pinned"
        ? [pins]
        : value === "polls"
          ? polls
            ? [polls]
            : []
          : [pins, ...(polls ? [polls] : [])];
    return {
      error: sources.some((source) => source.status === "error"),
      forbidden: sources.some((source) => source.forbidden),
      pending: sources.some((source) => source.status === "pending"),
      retry: () => {
        for (const source of sources) {
          if (source.status === "error") source.onRetry();
        }
      },
    };
  };

  const tabCount = (value: SharedTab) =>
    value === "pinned"
      ? pins.entries.length
      : value === "polls"
        ? (polls?.entries.length ?? 0)
        : 0;

  return (
    // Non-modal side panel: no dimming scrim, the conversation beside it
    // stays visible and usable. Escape, ‹ and a click outside still close it.
    <Drawer modal={false} onOpenChange={onOpenChange} open={open}>
      <DrawerContent
        className="conversations-dialog chat-board"
        hideClose
        onCloseAutoFocus={(event) => {
          const target = jumpTarget.current;
          const outside = dismissedOutside.current;
          jumpTarget.current = null;
          dismissedOutside.current = false;
          if (target) {
            event.preventDefault();
            onViewOriginal(target);
          } else if (outside) {
            event.preventDefault();
          } else if (returnFocus) {
            event.preventDefault();
            returnFocus();
          }
        }}
        // Focus moving into a dialog opened from the Board (new poll,
        // voters) or tabbing out must not close it; only a click does.
        onFocusOutside={(event) => event.preventDefault()}
        onPointerDownOutside={(event) => {
          const target = event.target;
          // The toolbar's Board button toggles the panel itself.
          if (
            target instanceof Element &&
            target.closest("[data-chat-board-toggle]")
          ) {
            event.preventDefault();
            return;
          }
          dismissedOutside.current = true;
        }}
        side="right"
      >
        <header className="chat-board__header">
          <DrawerClose asChild>
            <button
              aria-label={t("chatActions.boardClose")}
              className="chat-board__icon-button"
              type="button"
            >
              <ChevronLeft aria-hidden="true" />
            </button>
          </DrawerClose>
          <DrawerTitle className="chat-board__title">
            {t("chatActions.boardTitle")}
          </DrawerTitle>
          {onCreatePoll && polls ? (
            <button
              aria-label={t("chatActions.pollCreate")}
              className="chat-board__icon-button"
              data-tooltip={t("chatActions.pollCreate")}
              onClick={onCreatePoll}
              type="button"
            >
              <Plus aria-hidden="true" />
            </button>
          ) : (
            <span aria-hidden="true" className="chat-board__icon-spacer" />
          )}
        </header>
        <DrawerDescription className="visually-hidden">
          {t("chatActions.boardDescription")}
        </DrawerDescription>
        <div className="chat-board__body scroll-autohide">
          <section
            aria-labelledby={sharedTitleID}
            className="chat-board__region"
            data-region="shared"
          >
            <div className="chat-board__region-header">
              <Users aria-hidden="true" />
              <div>
                <h3 className="chat-board__region-title" id={sharedTitleID}>
                  {t("chatActions.boardSharedTitle")}
                </h3>
                <p className="chat-board__region-note">
                  {t("chatActions.boardSharedNote")}
                </p>
              </div>
            </div>
            {memberPinSetting && (
              <div className="chat-board__setting">
                <label className="chat-poll-switch">
                  {/* aria-disabled while saving: a disabled control would
                      drop keyboard focus to <body>. */}
                  <input
                    aria-describedby={memberPinsNoteID}
                    aria-disabled={memberPinSetting.pending || undefined}
                    checked={memberPinSetting.allowed}
                    onChange={(event) => {
                      if (!memberPinSetting.pending) {
                        memberPinSetting.onChange(event.target.checked);
                      }
                    }}
                    role="switch"
                    type="checkbox"
                  />
                  <span
                    aria-hidden="true"
                    className="chat-poll-switch__track"
                  />
                  <span>{t("chatActions.boardMemberPins")}</span>
                </label>
                <p className="chat-board__setting-note" id={memberPinsNoteID}>
                  {t("chatActions.boardMemberPinsNote")}
                </p>
                {memberPinSetting.error && (
                  <p className="chat-board__setting-error" role="alert">
                    {memberPinSetting.error}
                  </p>
                )}
              </div>
            )}
            <Tabs
              className="chat-board__tabs"
              onValueChange={(value) => {
                const next = tabs.find((item) => item.value === value);
                if (next) setTab(next.value);
              }}
              value={tab}
            >
              <TabsList
                aria-label={t("chatActions.boardTabs")}
                className="chat-board__tablist"
              >
                {tabs.map((item) => {
                  const count = tabCount(item.value);
                  return (
                    <TabsTrigger
                      className="chat-board__tab"
                      key={item.value}
                      value={item.value}
                    >
                      {t(item.label)}
                      {count > 0 && (
                        <>
                          {" "}
                          <span className="chat-board__tab-count">{count}</span>
                        </>
                      )}
                    </TabsTrigger>
                  );
                })}
              </TabsList>
              {tabs.map((item) => {
                const list = sharedList(item.value);
                const state = sourceState(item.value);
                return (
                  <TabsContent
                    className="chat-board__panel"
                    key={item.value}
                    value={item.value}
                  >
                    {list.length > 0 && (
                      <ul className="chat-board__list">
                        {list.map((entry) => (
                          <li key={`${entry.kind}-${entry.entry.messageID}`}>
                            {entry.kind === "pin"
                              ? renderPin(entry.entry)
                              : renderPoll(entry.entry)}
                          </li>
                        ))}
                      </ul>
                    )}
                    {state.pending && list.length === 0 && (
                      <p className="chat-board__state" role="status">
                        {t("chatActions.boardLoading")}
                      </p>
                    )}
                    {state.error && (
                      <div className="chat-board__state" role="alert">
                        <p>
                          {t(
                            state.forbidden
                              ? "chatActions.boardForbidden"
                              : "chatActions.boardSharedError",
                          )}
                        </p>
                        {!state.forbidden && (
                          <Button
                            onClick={state.retry}
                            size="sm"
                            variant="secondary"
                          >
                            {t("chatActions.boardRetry")}
                          </Button>
                        )}
                      </div>
                    )}
                    {!state.pending && !state.error && list.length === 0 && (
                      <p className="chat-board__empty">{t(item.empty)}</p>
                    )}
                    {item.value !== "pinned" &&
                      polls?.hasMore &&
                      polls.status === "success" && (
                        <div className="chat-board__older">
                          <Button
                            leadingIcon={<ChevronDown />}
                            loading={polls.loadingMore}
                            onClick={polls.onLoadMore}
                            size="sm"
                            variant="secondary"
                          >
                            {t("chatActions.boardMorePolls")}
                          </Button>
                        </div>
                      )}
                  </TabsContent>
                );
              })}
            </Tabs>
          </section>
          <section
            aria-labelledby={privateTitleID}
            className="chat-board__region"
            data-region="private"
          >
            <div className="chat-board__region-header">
              <Lock aria-hidden="true" />
              <div>
                <h3 className="chat-board__region-title" id={privateTitleID}>
                  {t("chatActions.boardPrivateTitle")}
                </h3>
                <p className="chat-board__region-note">
                  {t("chatActions.boardPrivateNote")}
                </p>
              </div>
              <button
                aria-controls={starsID}
                aria-expanded={starsOpen}
                aria-label={t("chatActions.boardStarredToggle", {
                  count: starred.entries.length,
                })}
                className="chat-board__icon-button chat-board__collapse"
                onClick={() => setStarsOpen((value) => !value)}
                type="button"
              >
                <ChevronDown aria-hidden="true" />
              </button>
            </div>
            <div className="chat-board__panel" hidden={!starsOpen} id={starsID}>
              {starred.entries.length > 0 && (
                <ul
                  aria-label={t("chatActions.boardStarred")}
                  className="chat-board__list"
                >
                  {starred.entries.map((entry) => (
                    <li key={entry.messageID}>
                      {entry.poll ? (
                        <article className="chat-board-card chat-board-card--poll">
                          {entry.poll}
                          {footer(entry.createdAt, entry.messageID)}
                          <div className="chat-board-card__actions">
                            <button
                              className="chat-board-card__action"
                              onClick={() => onUnstar(entry.messageID)}
                              type="button"
                            >
                              <StarOff aria-hidden="true" />
                              {t("chatActions.boardUnstar")}
                            </button>
                          </div>
                        </article>
                      ) : (
                        <article
                          aria-label={`${entry.authorName}: ${entry.excerpt}`}
                          className="chat-board-card"
                        >
                          <header className="chat-board-card__header">
                            {avatar(entry.authorAvatarURL)}
                            <span className="chat-board-card__who">
                              <strong>{entry.authorName}</strong>
                              <span className="chat-board-card__labels">
                                <span data-tone="star">
                                  <Star aria-hidden="true" />
                                  {t("chatActions.boardStarred")}
                                </span>
                              </span>
                            </span>
                          </header>
                          <blockquote className="chat-board-card__quote">
                            <MessageSquareText aria-hidden="true" />
                            <span>{entry.excerpt}</span>
                          </blockquote>
                          {footer(entry.createdAt, entry.messageID)}
                          <div className="chat-board-card__actions">
                            <button
                              className="chat-board-card__action"
                              onClick={() => onUnstar(entry.messageID)}
                              type="button"
                            >
                              <StarOff aria-hidden="true" />
                              {t("chatActions.boardUnstar")}
                            </button>
                          </div>
                        </article>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              {starred.status === "pending" && starred.entries.length === 0 && (
                <p className="chat-board__state" role="status">
                  {t("chatActions.boardLoading")}
                </p>
              )}
              {starred.status === "error" && (
                <div className="chat-board__state" role="alert">
                  <p>
                    {t(
                      starred.forbidden
                        ? "chatActions.boardForbidden"
                        : "chatActions.boardStarredError",
                    )}
                  </p>
                  {!starred.forbidden && (
                    <Button
                      onClick={starred.onRetry}
                      size="sm"
                      variant="secondary"
                    >
                      {t("chatActions.boardRetry")}
                    </Button>
                  )}
                </div>
              )}
              {starred.status === "success" && starred.entries.length === 0 && (
                <p className="chat-board__empty">
                  {t("chatActions.boardEmptyStarred")}
                </p>
              )}
              {starred.hasMore && starred.status === "success" && (
                <div className="chat-board__older">
                  <Button
                    leadingIcon={<ChevronDown />}
                    loading={starred.loadingMore}
                    onClick={starred.onLoadMore}
                    size="sm"
                    variant="secondary"
                  >
                    {t("chatActions.boardMoreStarred")}
                  </Button>
                </div>
              )}
            </div>
          </section>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
