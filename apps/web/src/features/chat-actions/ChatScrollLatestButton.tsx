import { ArrowDown } from "lucide-react";
import { useI18n } from "../../app/i18n";
import { chatReactionEmoji, unseenReactionKey } from "./chatReactions";
import "./chatActions.css";

/**
 * MSG-ACTIONS-ZALO-01 (Telegram ref c330e083): a round ↓ button over the
 * thread's bottom-right corner while the reader is scrolled up, with the
 * unread count on top.
 */
export function ChatScrollLatestButton({
  onClick,
  unreadCount,
  unreadCapped = false,
}: {
  onClick: () => void;
  unreadCount: number;
  unreadCapped?: boolean;
}) {
  const { t } = useI18n();
  const badge = unreadCapped || unreadCount > 99 ? "99+" : String(unreadCount);
  return (
    <button
      aria-label={
        unreadCount > 0
          ? t("chatActions.scrollLatestUnread", { count: badge })
          : t("chatActions.scrollLatest")
      }
      className="conversation-scroll-latest"
      onClick={onClick}
      type="button"
    >
      <ArrowDown aria-hidden="true" />
      {unreadCount > 0 && (
        <span aria-hidden="true" className="conversation-scroll-latest__badge">
          {badge}
        </span>
      )}
    </button>
  );
}

/**
 * MSG-SYNC-05B (ADR-0048 v2 §6, D10): "someone reacted to your message" —
 * a pill over the thread's bottom-right corner, stacked above ↓ when that
 * is shown. It jumps to the newest such message and acknowledges the
 * reactions on every device of the viewer. MSG-SYNC-05C: an open, visible
 * thread acknowledges by itself (Zalo), so this only stays when that
 * failed; it draws the Noto Color emoji of the newest unseen reaction.
 */
export function ChatUnseenReactionsButton({
  count,
  onClick,
  reactionKey,
  stacked,
}: {
  count: number;
  onClick: () => void;
  /** The newest unseen reaction; ❤️ when an older server sends none. */
  reactionKey?: string;
  /** The ↓ button is shown below it. */
  stacked: boolean;
}) {
  const { t } = useI18n();
  const badge = count > 99 ? "99+" : String(count);
  const key = unseenReactionKey(reactionKey);
  return (
    <button
      aria-label={t("chatActions.unseenReactionsJump", { count: badge })}
      className="conversation-unseen-reactions"
      data-reaction={key}
      data-stacked={stacked ? "true" : undefined}
      onClick={onClick}
      type="button"
    >
      <span
        aria-hidden="true"
        className="conversation-reaction-emoji conversation-unseen-reactions__emoji"
      >
        {chatReactionEmoji(key)}
      </span>
      {count > 1 && (
        <span
          aria-hidden="true"
          className="conversation-unseen-reactions__count"
        >
          {badge}
        </span>
      )}
    </button>
  );
}
