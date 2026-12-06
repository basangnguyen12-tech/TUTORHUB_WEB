import type { ReactNode, SVGProps } from "react";

/**
 * NAV-SIDEBAR-SAAS-03: sidebar glyphs the Lucide set has no match for. Each
 * stands in a Lucide icon slot (24px grid, stroke on the root, `currentColor`)
 * so `.app-navigation__icon` sizes and colours it like its neighbours. Always
 * decorative: the item label next to it carries the name.
 */
type SidebarNavIconProps = Omit<SVGProps<SVGSVGElement>, "children">;

function SidebarNavIcon({
  className,
  name,
  strokeWidth = 1.8,
  children,
  ...props
}: SidebarNavIconProps & { name: string; children: ReactNode }) {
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
      className={["sidebar-nav-icon", `sidebar-nav-icon--${name}`, className]
        .filter(Boolean)
        .join(" ")}
    >
      {children}
    </svg>
  );
}

/**
 * Overview: "home-smile" from the Solar icon set by 480 Design
 * (CC BY 4.0, https://github.com/480-Design/Solar-Icon-Set).
 */
export function HomeSmileIcon(props: SidebarNavIconProps) {
  return (
    <SidebarNavIcon name="home" {...props}>
      <path d="M2 12.204c0-2.289 0-3.433.52-4.381c.518-.949 1.467-1.537 3.364-2.715l2-1.241C9.889 2.622 10.892 2 12 2s2.11.622 4.116 1.867l2 1.241c1.897 1.178 2.846 1.766 3.365 2.715c.519.948.519 2.092.519 4.38v1.522c0 3.9 0 5.851-1.172 7.063S17.771 22 14 22h-4c-3.771 0-5.657 0-6.828-1.212S2 17.626 2 13.725zM9 16c.85.63 1.885 1 3 1s2.15-.37 3-1" />
    </SidebarNavIcon>
  );
}

/** Classrooms: a presenter in front of a board on an easel. */
export function ClassroomIcon(props: SidebarNavIconProps) {
  return (
    <SidebarNavIcon name="classroom" {...props}>
      <path d="M5.125 3.5h13.75A2.625 2.625 0 0 1 21.5 6.125v7.75a2.625 2.625 0 0 1-2.625 2.625H5.125A2.625 2.625 0 0 1 2.5 13.875v-7.75A2.625 2.625 0 0 1 5.125 3.5M7 16.5L5 21m12-4.5l2 4.5M10.5 8a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0m-1.75 5.5c0-2 1.25-2.75 3.25-2.75s3.25.75 3.25 2.75" />
    </SidebarNavIcon>
  );
}

/**
 * Messages: a round bubble with three dots over a second, tinted bubble
 * whose square corner points down-left.
 */
export function MessagesIcon(props: SidebarNavIconProps) {
  return (
    <SidebarNavIcon name="messages" {...props}>
      <path
        d="M8.274 9.915A5 5 0 0 0 2.9 14.9V19.1a.8.8 0 0 0 .8.8H7.9A5 5 0 0 0 12.71 16.263A6.4 6.4 0 0 1 8.274 9.915Z"
        fill="currentColor"
        fillOpacity={0.16}
        stroke="none"
      />
      <path d="M21.07 10.17a6.4 6.4 0 1 1-12.8 0 6.4 6.4 0 1 1 12.8 0M8.274 9.915A5 5 0 0 0 2.9 14.9V19.1a.8.8 0 0 0 .8.8H7.9A5 5 0 0 0 12.71 16.263M11.57 10.17h.01M14.67 10.17h.01M17.77 10.17h.01" />
    </SidebarNavIcon>
  );
}
