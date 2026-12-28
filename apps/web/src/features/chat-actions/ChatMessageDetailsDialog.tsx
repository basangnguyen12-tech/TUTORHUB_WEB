import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@tutorhub/ui";
import { Info } from "lucide-react";
import { useI18n } from "../../app/i18n";
import {
  chatReactionEmoji,
  chatReactionLabelKeys,
  type ChatReactionCount,
} from "./chatReactions";
import "./chatActions.css";

/**
 * MSG-ACTIONS-ZALO-01: "View details" of one message — sender, exact sent
 * and edit times, what the message carries, and the viewer's own marks.
 */
export function ChatMessageDetailsDialog({
  authorName,
  contentKinds,
  createdAt,
  editedAt,
  formatter,
  onClose,
  pinned,
  reactions,
  returnFocus,
  starred,
}: {
  authorName: string;
  /** Already localized, e.g. ["Text", "Attachments (2)"]. */
  contentKinds: readonly string[];
  createdAt: string;
  editedAt?: string | null;
  formatter: Intl.DateTimeFormat;
  onClose: () => void;
  pinned: boolean;
  /** The viewer's own reactions, most taps first (Zalo counts each tap). */
  reactions: readonly ChatReactionCount[];
  /** Where focus goes when the dialog closes (it has no Radix trigger). */
  returnFocus?: () => void;
  starred: boolean;
}) {
  const { t } = useI18n();
  const status = [
    pinned ? t("chatActions.statusPinned") : null,
    starred ? t("chatActions.statusStarred") : null,
  ].filter(Boolean);
  const format = (value: string) => {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? value : formatter.format(date);
  };
  return (
    <Dialog
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      open
    >
      <DialogContent
        className="conversations-dialog chat-details-dialog"
        closeLabel={t("chatActions.detailsClose")}
        icon={<Info />}
        onCloseAutoFocus={(event) => {
          if (returnFocus) {
            event.preventDefault();
            returnFocus();
          }
        }}
      >
        <DialogTitle>{t("chatActions.detailsTitle")}</DialogTitle>
        <DialogDescription>
          {t("chatActions.detailsDescription", { name: authorName })}
        </DialogDescription>
        <dl className="chat-details-dialog__list">
          <div>
            <dt>{t("chatActions.detailsSender")}</dt>
            <dd>{authorName}</dd>
          </div>
          <div>
            <dt>{t("chatActions.detailsSent")}</dt>
            <dd>
              <time dateTime={createdAt}>{format(createdAt)}</time>
            </dd>
          </div>
          {editedAt && (
            <div>
              <dt>{t("chatActions.detailsEdited")}</dt>
              <dd>
                <time dateTime={editedAt}>{format(editedAt)}</time>
              </dd>
            </div>
          )}
          <div>
            <dt>{t("chatActions.detailsType")}</dt>
            <dd>{contentKinds.join(" · ")}</dd>
          </div>
          <div>
            <dt>{t("chatActions.detailsReaction")}</dt>
            <dd>
              {reactions.length > 0
                ? reactions.map((item, index) => (
                    <span key={item.key}>
                      {index > 0 && " · "}
                      <span
                        aria-hidden="true"
                        className="conversation-reaction-emoji"
                      >
                        {chatReactionEmoji(item.key)}
                      </span>{" "}
                      {t("chatActions.reactionItem", {
                        count: item.count,
                        reaction: t(chatReactionLabelKeys[item.key]),
                      })}
                    </span>
                  ))
                : t("chatActions.detailsNone")}
            </dd>
          </div>
          <div>
            <dt>{t("chatActions.detailsStatus")}</dt>
            <dd>
              {status.length > 0
                ? status.join(" · ")
                : t("chatActions.detailsNone")}
            </dd>
          </div>
        </dl>
        <DialogFooter>
          <Button onClick={onClose} variant="secondary">
            {t("chatActions.detailsClose")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
