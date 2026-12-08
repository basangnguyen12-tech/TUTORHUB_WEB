import type { ReactNode } from "react";
import { useI18n } from "../../app/i18n";
import { IdCardIcon } from "../ConversationToolIcons";

/**
 * MSG-CONTACT-CARD-ID-01: the face of a contact card, drawn as its
 * IdCardIcon — a 20:14 frame, a head and shoulders standing on the bottom
 * edge at the left, the label, name and one action as the short lines on the
 * right. A small copy of the icon marks the top-left corner, above the head,
 * drawn in the frame's ink.
 *
 * Shared by the sent card in the thread and the send dialog's preview, so
 * the preview is exactly what the recipients get. The bust is decorative:
 * the name, or the unavailable notice, always sits beside it.
 */
export function ContactCardFace({
  avatar,
  children,
  label,
  name,
}: {
  /** The person's avatar as the head; `null` draws an empty head, for a
   * person who is no longer available. */
  avatar: ReactNode;
  /** Chip, error and action lines under the name. */
  children?: ReactNode;
  /** Accessible name of the card region. */
  label: string;
  /** The person's name, or the unavailable notice when `avatar` is `null`. */
  name: string;
}) {
  const { t } = useI18n();
  const unavailable = avatar === null;
  return (
    <section
      aria-label={label}
      className={
        unavailable
          ? "conversation-card conversation-card--contact conversation-card--muted"
          : "conversation-card conversation-card--contact"
      }
    >
      <IdCardIcon className="conversation-card__corner-icon" />
      <span aria-hidden="true" className="conversation-card__photo">
        {unavailable ? <span className="conversation-card__head" /> : avatar}
        <span className="conversation-card__shoulders" />
      </span>
      <div className="conversation-card__details">
        <span className="conversation-card__eyebrow">
          {t("conversations.contactCardEyebrow")}
        </span>
        {unavailable ? (
          <p className="conversation-card__name conversation-card__name--muted">
            {name}
          </p>
        ) : (
          <strong className="conversation-card__name">{name}</strong>
        )}
        {children}
      </div>
    </section>
  );
}
