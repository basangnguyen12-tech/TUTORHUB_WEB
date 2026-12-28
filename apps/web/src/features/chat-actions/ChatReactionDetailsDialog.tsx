import { APIRequestError, type MessageReactorItem } from "@tutorhub/api-client";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@tutorhub/ui";
import { Smile } from "lucide-react";
import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { useConversationMessageReactions } from "../../app/conversations";
import { useI18n } from "../../app/i18n";
import {
  CHAT_REACTIONS,
  chatReactionEmoji,
  chatReactionLabelKeys,
  isChatReactionKey,
  type ChatReactionCount,
  type ChatReactionKey,
  type ChatReactionSummary,
} from "./chatReactions";
import "./chatActions.css";

type Tab = "all" | ChatReactionKey;

const reactionOrder = CHAT_REACTIONS.map((item) => item.key);

/** A server row's taps per key, most taps first (ties: Zalo order). */
function itemCounts(item: MessageReactorItem): ChatReactionCount[] {
  return Object.entries(item.counts)
    .flatMap(([key, count]) =>
      isChatReactionKey(key) && typeof count === "number" && count > 0
        ? [{ count, key }]
        : [],
    )
    .sort(
      (left, right) =>
        right.count - left.count ||
        reactionOrder.indexOf(left.key) - reactionOrder.indexOf(right.key),
    );
}

/**
 * MSG-REACT-ZALO-02 + MSG-SYNC-02: Zalo's "Biểu cảm" sheet behind the
 * reaction badge — a tab for all reactions and one per emoji. The viewer's
 * own row ("You", with the button that takes their reactions back) is
 * pinned first from the live summary; everyone else is paged from the
 * server, and former members are listed without their name.
 */
export function ChatReactionDetailsDialog({
  authorName,
  avatar,
  conversationID,
  messageID,
  onClear,
  onClose,
  onGone,
  returnFocus,
  summary,
  tenantID,
}: {
  /** Author of the message the reactions are on. */
  authorName: string;
  avatar: (avatarURL?: string | null) => ReactNode;
  conversationID: string;
  messageID: string;
  /** Takes back the viewer's reactions; shown only when they reacted. */
  onClear: () => void;
  onClose: () => void;
  /** The message was recalled or is no longer visible (404). */
  onGone: () => void;
  /** Where focus goes when the dialog closes (it has no Radix trigger). */
  returnFocus?: () => void;
  /** The live summary (server projection plus unsent taps). */
  summary: ChatReactionSummary;
  tenantID: string;
}) {
  const { t } = useI18n();
  const [tab, setTab] = useState<Tab>("all");
  const tabList = useRef<HTMLDivElement>(null);
  const baseID = useId();
  // A tab whose reactions were all taken back falls back to "All".
  const current: Tab =
    tab === "all" || summary.keys.includes(tab) ? tab : "all";
  const list = useConversationMessageReactions(
    tenantID,
    conversationID,
    messageID,
    current,
  );
  const status =
    list.error instanceof APIRequestError ? list.error.status : null;
  const gone = status === 404;
  const forbidden = status === 403;
  const goneHandler = useRef(onGone);
  useLayoutEffect(() => {
    goneHandler.current = onGone;
  });
  useEffect(() => {
    if (gone) goneHandler.current();
  }, [gone]);

  const tabs: { count: number; key: Tab }[] = [
    { count: summary.total, key: "all" },
    ...summary.counts.map((item) => ({ count: item.count, key: item.key })),
  ];
  const tabID = (key: Tab) => `${baseID}-tab-${key}`;
  const panelID = `${baseID}-panel`;

  const mineCounts: readonly ChatReactionCount[] =
    summary.mine === null
      ? []
      : current === "all"
        ? summary.mine.counts
        : summary.mine.counts.filter((item) => item.key === current);
  const items = list.data?.pages.flatMap((page) => page.items) ?? [];
  const loaded = list.data !== undefined;

  const describe = (counts: readonly ChatReactionCount[]) =>
    counts
      .map((item) =>
        t("chatActions.reactionItem", {
          count: item.count,
          reaction: t(chatReactionLabelKeys[item.key]),
        }),
      )
      .join(", ");

  const countsCell = (counts: readonly ChatReactionCount[]) => (
    <span
      aria-label={describe(counts)}
      className="chat-reaction-person__counts"
      role="img"
    >
      {counts.map((item) => (
        <span aria-hidden="true" key={item.key}>
          <span className="conversation-reaction-emoji">
            {chatReactionEmoji(item.key)}
          </span>
          {item.count}
        </span>
      ))}
    </span>
  );

  const onTabKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const keys = tabs.map((item) => item.key);
    const index = keys.indexOf(current);
    let next = -1;
    if (event.key === "ArrowDown" || event.key === "ArrowRight") {
      next = (index + 1) % keys.length;
    }
    if (event.key === "ArrowUp" || event.key === "ArrowLeft") {
      next = (index - 1 + keys.length) % keys.length;
    }
    if (event.key === "Home") next = 0;
    if (event.key === "End") next = keys.length - 1;
    const key = keys[next];
    if (next >= 0 && key) {
      event.preventDefault();
      setTab(key);
      const target = document.getElementById(tabID(key));
      if (target && tabList.current?.contains(target)) target.focus();
    }
  };

  const retry = () => {
    if (list.data && list.hasNextPage) void list.fetchNextPage();
    else void list.refetch();
  };

  return (
    <Dialog
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      open
    >
      <DialogContent
        className="conversations-dialog chat-reaction-dialog"
        closeLabel={t("chatActions.detailsClose")}
        icon={<Smile />}
        onCloseAutoFocus={(event) => {
          if (returnFocus) {
            event.preventDefault();
            returnFocus();
          }
        }}
      >
        <DialogTitle>{t("chatActions.reactionDetailsTitle")}</DialogTitle>
        <DialogDescription className="visually-hidden">
          {t("chatActions.reactionDetailsDescription", { name: authorName })}
        </DialogDescription>
        <div className="chat-reaction-dialog__body">
          <div
            aria-label={t("chatActions.reactionDetailsTitle")}
            aria-orientation="vertical"
            className="chat-reaction-dialog__tabs"
            onKeyDown={onTabKeyDown}
            ref={tabList}
            role="tablist"
          >
            {tabs.map((item) => {
              const selected = item.key === current;
              return (
                <button
                  aria-controls={panelID}
                  aria-label={
                    item.key === "all"
                      ? t("chatActions.reactionTabAll", { count: item.count })
                      : t("chatActions.reactionItem", {
                          count: item.count,
                          reaction: t(chatReactionLabelKeys[item.key]),
                        })
                  }
                  aria-selected={selected}
                  className="chat-reaction-dialog__tab"
                  id={tabID(item.key)}
                  key={item.key}
                  onClick={() => setTab(item.key)}
                  role="tab"
                  tabIndex={selected ? 0 : -1}
                  type="button"
                >
                  {item.key === "all" ? (
                    <span aria-hidden="true">
                      {t("chatActions.reactionTabAllShort")}
                    </span>
                  ) : (
                    <span
                      aria-hidden="true"
                      className="conversation-reaction-emoji"
                    >
                      {chatReactionEmoji(item.key)}
                    </span>
                  )}
                  <span aria-hidden="true">{item.count}</span>
                </button>
              );
            })}
          </div>
          <div
            aria-busy={list.isFetching ? "true" : undefined}
            aria-labelledby={tabID(current)}
            className="chat-reaction-dialog__panel"
            id={panelID}
            role="tabpanel"
          >
            <ul className="chat-reaction-dialog__people">
              {mineCounts.length > 0 && (
                <li
                  className="chat-reaction-person"
                  data-self="true"
                  key="self"
                >
                  {avatar(list.data?.pages[0]?.viewer?.avatar_url)}
                  <span className="chat-reaction-person__name">
                    {t("chatActions.reactionYou")}
                  </span>
                  {countsCell(mineCounts)}
                  <Button
                    className="chat-reaction-person__remove"
                    onClick={onClear}
                    size="sm"
                    variant="secondary"
                  >
                    {t("chatActions.reactionRemoveMine")}
                  </Button>
                </li>
              )}
              {items.map((item, index) => {
                const counts = itemCounts(item);
                if (counts.length === 0) return null;
                return (
                  <li
                    className="chat-reaction-person"
                    data-former={item.active_member ? undefined : "true"}
                    key={item.user_id ?? `former-${index}`}
                  >
                    {avatar(item.active_member ? item.avatar_url : undefined)}
                    <span className="chat-reaction-person__name">
                      {item.active_member && item.display_name
                        ? item.display_name
                        : t("chatActions.reactionFormerMember")}
                    </span>
                    {countsCell(counts)}
                  </li>
                );
              })}
            </ul>
            {list.isPending && (
              <p className="chat-reaction-dialog__state" role="status">
                {t("chatActions.reactionListLoading")}
              </p>
            )}
            {loaded &&
              !list.isError &&
              items.length === 0 &&
              mineCounts.length === 0 && (
                <p className="chat-reaction-dialog__state">
                  {t("chatActions.reactionListEmpty")}
                </p>
              )}
            {list.isError && !gone && (
              <div className="chat-reaction-dialog__state" role="alert">
                <p>
                  {t(
                    forbidden
                      ? "chatActions.reactionListForbidden"
                      : "chatActions.reactionListError",
                  )}
                </p>
                {!forbidden && (
                  <Button onClick={retry} size="sm" variant="secondary">
                    {t("chatActions.reactionListRetry")}
                  </Button>
                )}
              </div>
            )}
            {loaded && list.hasNextPage && !list.isError && (
              <Button
                disabled={list.isFetchingNextPage}
                onClick={() => void list.fetchNextPage()}
                size="sm"
                variant="secondary"
              >
                {t("chatActions.reactionListMore")}
              </Button>
            )}
          </div>
        </div>
        <DialogFooter>
          <Button onClick={onClose}>{t("chatActions.detailsClose")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
