import {
  Menu,
  MenuContent,
  MenuItem,
  MenuSeparator,
  MenuTrigger,
} from "@tutorhub/ui";
import {
  Ban,
  Copy,
  CopyPlus,
  Info,
  ListChecks,
  MoreHorizontal,
  Pin,
  PinOff,
  RotateCcw,
  Star,
  StarOff,
  Trash2,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import { useI18n } from "../../app/i18n";
import { LavieMark } from "../../components/LavieMark";
import { useMenuAfterClose } from "./useMenuAfterClose";
import "./chatActions.css";

export interface ChatMessageMenuActions {
  /**
   * LAVIE-02B: "✨ Hỏi Lavie AI" — only for an active text or code message
   * when the tenant has Lavie on; it opens Lavie with this message quoted.
   */
  onAskLavie?: () => void;
  onCopy?: () => void;
  onDetails: () => void;
  /** Recall for everyone; receives the menu trigger for focus return. */
  onRecall?: (trigger: HTMLButtonElement) => void;
  /**
   * MSG-SYNC-01: "recall" unsends the viewer's own message; "remove" is a
   * moderator removing another member's message ("Gỡ tin nhắn").
   */
  recallKind?: "recall" | "remove";
  onHide: () => void;
  /**
   * MSG-SYNC-05B (D6 follow-up): opens Create poll filled with this poll's
   * question, options and settings; only for members who may create polls.
   */
  onRecreatePoll?: () => void;
  onSelectMany: () => void;
  /**
   * MSG-SYNC-03 (D5): pins are shared, so Pin / Unpin is offered only to
   * members who may pin for everyone (viewer_access.can_pin_messages).
   */
  onTogglePin?: () => void;
  onToggleStar: () => void;
}

/**
 * MSG-ACTIONS-ZALO-01 (Zalo ref 9bfdf9c3): the "…" menu of a message, in Zalo
 * order — Ask Lavie AI (LAVIE-02B, when offered), Copy, Recreate poll
 * (MSG-SYNC-05B, on polls), Pin (when allowed), Star, Select messages,
 * Details, a rule, then Unsend and Delete for me in red.
 */
export function ChatMessageMoreMenu({
  actions,
  pinned,
  starred,
}: {
  actions: ChatMessageMenuActions;
  pinned: boolean;
  starred: boolean;
}) {
  const { t } = useI18n();
  // State, not a ref: the Unsend action hands the trigger to the inline
  // confirm so focus can come back to it.
  const [trigger, setTrigger] = useState<HTMLButtonElement | null>(null);
  const after = useMenuAfterClose();
  const item = (
    label: string,
    icon: ReactNode,
    run: () => boolean,
    tone: "default" | "danger" = "default",
  ) => (
    <MenuItem
      className="conversation-message-menu__item"
      onSelect={() => after.schedule(run)}
      tone={tone}
    >
      <span aria-hidden="true" className="conversation-message-menu__icon">
        {icon}
      </span>
      <span>{label}</span>
    </MenuItem>
  );

  return (
    <Menu>
      <MenuTrigger asChild>
        <button
          aria-label={t("chatActions.more")}
          className="conversation-message__action"
          data-tooltip={t("chatActions.more")}
          ref={setTrigger}
          type="button"
        >
          <span aria-hidden="true">
            <MoreHorizontal />
          </span>
        </button>
      </MenuTrigger>
      <MenuContent
        align="end"
        className="conversation-message-menu"
        collisionPadding={8}
        onCloseAutoFocus={after.onCloseAutoFocus}
      >
        {actions.onAskLavie &&
          item(t("chatActions.askLavie"), <LavieMark />, () => {
            // Lavie's composer takes focus on arrival; the menu leaves it be.
            actions.onAskLavie?.();
            return true;
          })}
        {actions.onCopy &&
          item(t("chatActions.copy"), <Copy />, () => {
            actions.onCopy?.();
            return false;
          })}
        {actions.onRecreatePoll &&
          item(t("chatActions.pollRecreate"), <CopyPlus />, () => {
            // Next tick, so the dialog remembers "…" as its return target.
            window.setTimeout(() => actions.onRecreatePoll?.(), 0);
            return false;
          })}
        {actions.onTogglePin &&
          item(
            t(pinned ? "chatActions.unpin" : "chatActions.pin"),
            pinned ? <PinOff /> : <Pin />,
            () => {
              actions.onTogglePin?.();
              return false;
            },
          )}
        {item(
          t(starred ? "chatActions.unstar" : "chatActions.star"),
          starred ? <StarOff /> : <Star />,
          () => {
            actions.onToggleStar();
            return false;
          },
        )}
        {item(t("chatActions.selectMany"), <ListChecks />, () => {
          actions.onSelectMany();
          return true;
        })}
        {item(t("chatActions.details"), <Info />, () => {
          window.setTimeout(actions.onDetails, 0);
          return false;
        })}
        <MenuSeparator className="conversation-message-menu__separator" />
        {actions.onRecall &&
          item(
            t(
              actions.recallKind === "remove"
                ? "conversations.moderateRemove"
                : "conversations.recall",
            ),
            actions.recallKind === "remove" ? <Ban /> : <RotateCcw />,
            () => {
              if (trigger) actions.onRecall?.(trigger);
              return true;
            },
            "danger",
          )}
        {item(
          t("chatActions.deleteForMe"),
          <Trash2 />,
          () => {
            actions.onHide();
            return true;
          },
          "danger",
        )}
      </MenuContent>
    </Menu>
  );
}
