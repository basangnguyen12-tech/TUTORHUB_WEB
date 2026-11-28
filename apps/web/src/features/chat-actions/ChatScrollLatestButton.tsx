import { ArrowDown } from "lucide-react";
import { useI18n } from "../../app/i18n";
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
