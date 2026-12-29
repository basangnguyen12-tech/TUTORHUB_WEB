import type { SVGProps } from "react";

export interface SidebarToggleIconProps extends SVGProps<SVGSVGElement> {
  /** Which edge the panel it toggles sits on; the bar is drawn on that side. */
  side?: "left" | "right";
}

/**
 * NAV-SIDEBAR-SAAS-02: SaaS studio-style sidebar toggle — a landscape rounded
 * frame (no divider reaching its edges, no chevron) with a short, detached
 * bar placed on the target direction (`side="left"` when collapsing/opening
 * leftward, `side="right"` when expanding/collapsing rightward).
 *
 * Geometry measured from the reference capture on a 24px grid: frame ≈ 1.4:1,
 * bar ≈ two thirds of the inner height, centred. Sized like a lucide icon
 * (24px attributes, stroke on the root) so contextual CSS such as
 * `.th-icon-button__icon svg` sizes and strokes it like its neighbours.
 */
export function SidebarToggleIcon({
  className,
  side = "left",
  ...props
}: SidebarToggleIconProps) {
  return (
    <svg
      aria-hidden="true"
      className={
        className ? `sidebar-toggle-icon ${className}` : "sidebar-toggle-icon"
      }
      fill="none"
      focusable="false"
      height={24}
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={1.75}
      viewBox="0 0 24 24"
      width={24}
      xmlns="http://www.w3.org/2000/svg"
      {...props}
      data-side={side}
    >
      <rect height="13" rx="3" width="18" x="3" y="5.5" />
      <path d={side === "left" ? "M7.5 9v6" : "M16.5 9v6"} />
    </svg>
  );
}
