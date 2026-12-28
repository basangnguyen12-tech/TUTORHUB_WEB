import type { ReactNode } from "react";
import { useI18n } from "../../app/i18n";
import { UserAvatar } from "../UserAvatar";

/** The band behind the portrait, in the pixels of a 240px card. */
const BAND = { height: 88, width: 238 } as const;

/**
 * The engraver's rosette of diplomas: one circle turned 48 times around the
 * middle of the portrait. It is a single path, so a thread full of cards adds
 * one element per card and nothing to draw twice.
 */
const ROSETTE = Array.from({ length: 48 }, (_, turn) => {
  const angle = (2 * Math.PI * turn) / 48;
  const left = BAND.width / 2 + 66 * Math.cos(angle) - 80;
  const middle = 74 + 66 * Math.sin(angle);
  return `M${left.toFixed(1)} ${middle.toFixed(1)}a80 80 0 1 0 160 0a80 80 0 1 0-160 0`;
}).join("");

/**
 * MSG-CONTACT-CARD-PORTRAIT-01: the face of a contact card. A finely engraved
 * band, the person's portrait standing on its edge, then the name, what the
 * card is, and one action across the card.
 *
 * Shared by the sent card in the thread and the send dialog's preview, so
 * the preview is exactly what the recipients get. The portrait and the
 * engraving are decorative: the name, or the unavailable notice, always
 * follows them.
 */
export function ContactCardFace({
  avatar,
  children,
  label,
  name,
  own = false,
}: {
  /** The person's avatar; `null` for a person who is no longer available,
   * who gets a pale default portrait and a band without its engraving. */
  avatar: ReactNode;
  /** Error and action under the name. */
  children?: ReactNode;
  /** Accessible name of the card region. */
  label: string;
  /** The person's name, or the unavailable notice when `avatar` is `null`. */
  name: string;
  /** The viewer's own card says so instead of offering an action. */
  own?: boolean;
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
      <span aria-hidden="true" className="conversation-card__band">
        {!unavailable && (
          <svg
            fill="none"
            focusable="false"
            preserveAspectRatio="xMidYMin slice"
            viewBox={`0 0 ${BAND.width} ${BAND.height}`}
          >
            <path d={ROSETTE} />
          </svg>
        )}
      </span>
      <span aria-hidden="true" className="conversation-card__portrait">
        {unavailable ? <UserAvatar /> : avatar}
      </span>
      <div className="conversation-card__details">
        {unavailable ? (
          <p className="conversation-card__name conversation-card__name--muted">
            {name}
          </p>
        ) : (
          <strong className="conversation-card__name">{name}</strong>
        )}
        <span className="conversation-card__caption">
          {t(
            own
              ? "conversations.contactCardOwn"
              : "conversations.contactCardEyebrow",
          )}
        </span>
      </div>
      {children}
    </section>
  );
}
