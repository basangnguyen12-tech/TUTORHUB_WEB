import type { SVGProps } from "react";

/**
 * Message composer and card glyphs the Lucide set in use does not ship in
 * the shape we want. Each stands in a Lucide icon slot (24px grid, stroke on
 * the root, `currentColor`), so the surrounding CSS sizes and colours it like
 * its neighbours. Always decorative: the control's label carries the name.
 */
type ToolIconProps = Omit<SVGProps<SVGSVGElement>, "children">;

/**
 * "Gửi danh thiếp" (contact card): Lucide "id-card".
 * Copyright (c) for portions of Lucide are held by Cole Bemis 2013-2022 (MIT);
 * all other copyright (c) Lucide Contributors 2022 (ISC License).
 */
export function IdCardIcon({ strokeWidth = 1.8, ...props }: ToolIconProps) {
  return (
    <svg
      aria-hidden="true"
      fill="none"
      focusable="false"
      height={24}
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={strokeWidth}
      viewBox="0 0 24 24"
      width={24}
      xmlns="http://www.w3.org/2000/svg"
      {...props}
    >
      <path d="M13 19a4 4 0 0 0-8 0" />
      <path d="M16 10h2" />
      <path d="M16 14h2" />
      <circle cx="9" cy="12" r="3" />
      <rect height="14" rx="2" width="20" x="2" y="5" />
    </svg>
  );
}

/**
 * "Nhắn tin" on a contact card: Lucide "message-circle-text", which the
 * installed lucide-react does not export.
 * Copyright (c) for portions of Lucide are held by Cole Bemis 2013-2022 (MIT);
 * all other copyright (c) Lucide Contributors 2022 (ISC License).
 */
export function MessageCircleTextIcon({
  strokeWidth = 1.8,
  ...props
}: ToolIconProps) {
  return (
    <svg
      aria-hidden="true"
      fill="none"
      focusable="false"
      height={24}
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={strokeWidth}
      viewBox="0 0 24 24"
      width={24}
      xmlns="http://www.w3.org/2000/svg"
      {...props}
    >
      <path d="M3.086 17.509a2 2 0 0 0-.094-1.167 10 10 0 1 1 4.777 4.719 2 2 0 0 0-1.099-.092l-3.413.998a1 1 0 0 1-1.236-1.168z" />
      <path d="M8 12h9" />
      <path d="M8 16h5" />
      <path d="M8 8h7" />
    </svg>
  );
}
