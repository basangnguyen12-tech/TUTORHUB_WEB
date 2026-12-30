// Tệp ContactCardFace.tsx kết xuất giao diện thẻ Danh thiếp thành viên (tỷ lệ 10:7):
// dùng chung cho cả thẻ danh thiếp hiển thị trong luồng tin nhắn và khung xem trước trong hộp thoại Gửi danh thiếp.

import type { ReactNode } from "react";
import { useI18n } from "../../app/i18n";
import { UserAvatar } from "../UserAvatar";

const BAND = { height: 88, width: 238 } as const;

const ROSETTE = Array.from({ length: 48 }, (_, turn) => {
  const angle = (2 * Math.PI * turn) / 48;
  const left = BAND.width / 2 + 66 * Math.cos(angle) - 80;
  const middle = 74 + 66 * Math.sin(angle);
  return `M${left.toFixed(1)} ${middle.toFixed(1)}a80 80 0 1 0 160 0a80 80 0 1 0-160 0`;
}).join("");

// ContactCardFace hiển thị khung thẻ danh thiếp gồm biểu tượng thẻ, ảnh đại diện, họ tên và nút hành động Nhắn tin.
export function ContactCardFace({
  avatar,
  children,
  label,
  name,
  own = false,
}: {
  avatar: ReactNode;
  children?: ReactNode;
  label: string;
  name: string;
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
