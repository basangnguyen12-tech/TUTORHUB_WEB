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
  ChevronLeft,
  ChevronUp,
  MessageSquareText,
  Pin,
  PinOff,
  Plus,
  Star,
  StarOff,
} from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import { useI18n, type TranslationKey } from "../../app/i18n";
import "./chatActions.css";

export interface ChatBoardEntry {
  readonly authorName: string;
  readonly createdAt: string;
  readonly excerpt: string;
  readonly messageID: string;
  readonly pinned: boolean;
  /** Rendered poll card when the message is a poll. */
  readonly poll: ReactNode | null;
  readonly sequence: number;
  readonly starred: boolean;
}

type BoardTab = "all" | "pinned" | "starred" | "polls";

const tabs: readonly {
  empty: TranslationKey;
  label: TranslationKey;
  value: BoardTab;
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
    empty: "chatActions.boardEmptyStarred",
    label: "chatActions.boardStarred",
    value: "starred",
  },
  {
    empty: "chatActions.boardEmptyPolls",
    label: "chatActions.boardPolls",
    value: "polls",
  },
];

/**
 * MSG-ACTIONS-ZALO-01 (Zalo ref 5a6ae253): the conversation Board — a right
 * drawer with All | Pinned | Starred | Polls. Poll cards stay interactive;
 * pinned and starred cards quote the message and lead back to it.
 */
export function ChatBoardPanel({
  avatar,
  entries,
  formatTime,
  initialTab = "all",
  loadingOlder,
  onCreatePoll,
  onLoadOlder,
  onOpenChange,
  onUnpin,
  onUnstar,
  onViewOriginal,
  open,
  pinnedOrder,
  returnFocus,
  starredOrder,
  unresolved,
}: {
  avatar: () => ReactNode;
  entries: readonly ChatBoardEntry[];
  formatTime: (value: string) => string;
  initialTab?: BoardTab;
  loadingOlder: boolean;
  onCreatePoll?: () => void;
  onLoadOlder?: () => void;
  onOpenChange: (open: boolean) => void;
  onUnpin: (messageID: string) => void;
  onUnstar: (messageID: string) => void;
  /** Close the Board and bring the message into view. */
  onViewOriginal: (messageID: string) => void;
  open: boolean;
  pinnedOrder: readonly string[];
  /** Where focus goes when the Board closes (it has no Radix trigger). */
  returnFocus?: () => void;
  starredOrder: readonly string[];
  /** Pins or stars that point into history that is not loaded yet. */
  unresolved: boolean;
}) {
  const { t } = useI18n();
  const [tab, setTab] = useState<BoardTab>(initialTab);
  const jumpTarget = useRef<string | null>(null);

  const byID = new Map(entries.map((entry) => [entry.messageID, entry]));
  const ordered = (ids: readonly string[]) =>
    ids.flatMap((id) => {
      const entry = byID.get(id);
      return entry ? [entry] : [];
    });
  const lists: Record<BoardTab, readonly ChatBoardEntry[]> = {
    all: [...entries].sort((left, right) => right.sequence - left.sequence),
    pinned: ordered(pinnedOrder),
    polls: entries
      .filter((entry) => entry.poll)
      .sort((left, right) => right.sequence - left.sequence),
    starred: ordered(starredOrder),
  };

  const viewOriginal = (messageID: string) => {
    jumpTarget.current = messageID;
    onOpenChange(false);
  };

  const renderEntry = (entry: ChatBoardEntry) => {
    const footer = (
      <p className="chat-board-card__footer">
        <time dateTime={entry.createdAt}>{formatTime(entry.createdAt)}</time>
        <span aria-hidden="true"> | </span>
        <button
          className="chat-board-card__link"
          onClick={() => viewOriginal(entry.messageID)}
          type="button"
        >
          {t("chatActions.boardViewOriginal")}
        </button>
      </p>
    );
    if (entry.poll) {
      return (
        <article className="chat-board-card chat-board-card--poll">
          {entry.poll}
          {footer}
        </article>
      );
    }
    return (
      <article
        aria-label={`${entry.authorName}: ${entry.excerpt}`}
        className="chat-board-card"
      >
        <header className="chat-board-card__header">
          {avatar()}
          <span className="chat-board-card__who">
            <strong>{entry.authorName}</strong>
            <span className="chat-board-card__labels">
              {entry.pinned && (
                <span>
                  <Pin aria-hidden="true" />
                  {t("chatActions.boardPinned")}
                </span>
              )}
              {entry.starred && (
                <span data-tone="star">
                  <Star aria-hidden="true" />
                  {t("chatActions.boardStarred")}
                </span>
              )}
            </span>
          </span>
        </header>
        <blockquote className="chat-board-card__quote">
          <MessageSquareText aria-hidden="true" />
          <span>{entry.excerpt}</span>
        </blockquote>
        {footer}
        <div className="chat-board-card__actions">
          {entry.pinned && (
            <button
              className="chat-board-card__action"
              onClick={() => onUnpin(entry.messageID)}
              type="button"
            >
              <PinOff aria-hidden="true" />
              {t("chatActions.boardUnpin")}
            </button>
          )}
          {entry.starred && (
            <button
              className="chat-board-card__action"
              onClick={() => onUnstar(entry.messageID)}
              type="button"
            >
              <StarOff aria-hidden="true" />
              {t("chatActions.boardUnstar")}
            </button>
          )}
        </div>
      </article>
    );
  };

  return (
    <Drawer onOpenChange={onOpenChange} open={open}>
      <DrawerContent
        className="conversations-dialog chat-board"
        hideClose
        onCloseAutoFocus={(event) => {
          const target = jumpTarget.current;
          jumpTarget.current = null;
          if (target) {
            event.preventDefault();
            onViewOriginal(target);
          } else if (returnFocus) {
            event.preventDefault();
            returnFocus();
          }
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
          {onCreatePoll ? (
            <button
              aria-label={t("chatActions.pollCreate")}
              className="chat-board__icon-button"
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
            {tabs.map((item) => (
              <TabsTrigger
                className="chat-board__tab"
                key={item.value}
                value={item.value}
              >
                {t(item.label)}
              </TabsTrigger>
            ))}
          </TabsList>
          {tabs.map((item) => {
            const list = lists[item.value];
            return (
              <TabsContent
                className="chat-board__panel scroll-autohide"
                key={item.value}
                value={item.value}
              >
                {list.length === 0 ? (
                  <p className="chat-board__empty">{t(item.empty)}</p>
                ) : (
                  <ul className="chat-board__list">
                    {list.map((entry) => (
                      <li key={entry.messageID}>{renderEntry(entry)}</li>
                    ))}
                  </ul>
                )}
                {unresolved && item.value !== "polls" && (
                  <div className="chat-board__older">
                    <p>{t("chatActions.boardOlder")}</p>
                    {onLoadOlder && (
                      <Button
                        leadingIcon={<ChevronUp />}
                        loading={loadingOlder}
                        onClick={onLoadOlder}
                        size="sm"
                        variant="secondary"
                      >
                        {t("chatActions.boardLoadOlder")}
                      </Button>
                    )}
                  </div>
                )}
              </TabsContent>
            );
          })}
        </Tabs>
        <p className="chat-board__note">{t("chatActions.boardDeviceNote")}</p>
      </DrawerContent>
    </Drawer>
  );
}
