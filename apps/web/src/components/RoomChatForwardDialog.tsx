import type { ActiveMessage } from "@tutorhub/api-client";
import { useEffect, useMemo } from "react";
import {
  coverThemeFor,
  useClassroomPreferences,
} from "../app/classroomPreferences";
import { useI18n } from "../app/i18n";
import { ChatForwardDialog } from "../features/chat-actions/ChatForwardDialog";
import { chatForwardPayload } from "../features/chat-actions/chatForward";
import { chatMarkupToPlainText } from "../features/chat-format/chatMarkup";
// The forward dialog is drawn with the Messages tokens and dialog shell. The
// room loads this module only when Forward is pressed, so the stylesheet
// arrives with it instead of weighing on every room.
import "../pages/ConversationsPage.css";
import { ConversationAvatar } from "./ConversationAvatar";
import { parseMessageQuote } from "./ConversationQuote";
import { cardPreviewText } from "./conversation-composer/composerCards";

/**
 * MSG-FORWARD-01: "Forward" from the live-room chat. Same dialog and rules
 * as the Messages tab: the body without a reply's quote, its files, or its
 * shareable card, sent into conversations the viewer can post in.
 */
export default function RoomChatForwardDialog({
  actorID,
  message,
  onClose,
  returnFocus,
  tenantID,
}: {
  actorID: string;
  message: ActiveMessage;
  onClose: () => void;
  returnFocus: () => void;
  tenantID: string;
}) {
  const { language, t } = useI18n();
  const classroomPreferences = useClassroomPreferences(
    tenantID || undefined,
    actorID || undefined,
  );
  // MSG-SYNC-01: a reply-by-ID forwards its own body only.
  const body = parseMessageQuote(message).body;
  const payload = useMemo(
    () => chatForwardPayload(message, body),
    [body, message],
  );
  // MSG-SYNC-03 (D6): a poll (or an invitation) is never forwarded; if one
  // reaches here, close instead of leaving an empty layer open.
  useEffect(() => {
    if (!payload) onClose();
  }, [onClose, payload]);
  if (!payload) return null;
  const excerpt =
    chatMarkupToPlainText(body, { pollPrefix: t("chatActions.pollPrefix") })
      .replace(/\s+/g, " ")
      .trim() ||
    cardPreviewText(message.embed, t, language) ||
    message.attachments?.map((item) => item.display_name).join(", ") ||
    t("conversations.attachmentPreview");

  return (
    <ChatForwardDialog
      avatar={(target) => (
        <ConversationAvatar
          conversation={target}
          coverTheme={
            target.class_id
              ? coverThemeFor(classroomPreferences.preferences, target.class_id)
              : undefined
          }
          size="sm"
        />
      )}
      items={[
        {
          authorName: message.author.display_name,
          excerpt,
          id: message.id,
          payload,
        },
      ]}
      onClose={() => onClose()}
      returnFocus={returnFocus}
      tenantID={tenantID}
      theme="dark"
    />
  );
}
