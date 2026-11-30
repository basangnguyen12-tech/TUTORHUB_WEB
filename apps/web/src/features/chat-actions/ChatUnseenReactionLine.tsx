import type { MessageAuthor } from "@tutorhub/api-client";
import { useI18n } from "../../app/i18n";
import {
  chatReactionEmoji,
  chatReactionLabelKeys,
  unseenReactionKey,
} from "./chatReactions";
import "./chatActions.css";

/**
 * MSG-SYNC-05C (ADR-0048 v2 §6, Zalo list line): the third line of a
 * conversation row — the Noto Color emoji of the newest unseen reaction on
 * the viewer's own messages and the name of whoever sent it, e.g.
 * "🤣 Nguyễn Minh Anh". Like Zalo it shows only the newest reaction; how
 * many messages have new reactions is read to screen readers only. It is
 * never bold and never part of the unread badge.
 */
export function ChatUnseenReactionLine({
  actor,
  count,
  reactionKey,
}: {
  actor?: MessageAuthor;
  count: number;
  reactionKey?: string;
}) {
  const { t } = useI18n();
  if (count <= 0) return null;
  const key = unseenReactionKey(reactionKey);
  const name =
    actor?.display_name.trim() || t("conversations.unseenReactionSomeone");
  const reaction = t(chatReactionLabelKeys[key]);
  const label =
    count > 1
      ? t("conversations.unseenReactionLineMany", {
          count: count > 99 ? "99+" : count,
          name,
          reaction,
        })
      : t("conversations.unseenReactionLine", { name, reaction });
  return (
    <span className="conversation-list__reaction-line" data-reaction={key}>
      <span
        aria-hidden="true"
        className="conversation-reaction-emoji conversation-list__reaction-emoji"
      >
        {chatReactionEmoji(key)}
      </span>
      <span aria-hidden="true" className="conversation-list__reaction-name">
        {name}
      </span>
      <span className="visually-hidden">{label}</span>
    </span>
  );
}
