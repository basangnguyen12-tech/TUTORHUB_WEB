import type { SVGProps } from "react";

/**
 * The Lavie AI brand mark: two woven sun orbits around an eight-ray sun.
 *
 * It stands in any Lucide icon slot: the outer element is an `<svg>`, so
 * the slot's own `svg` sizing rules apply unchanged. The colours live in a
 * static file drawn through `<image>`, so the file's gradient, mask and clip
 * ids never collide when several marks share a page. Kept in `components/`
 * (no imports) so the app shell can use it without loading `features/lavie`.
 *
 * Decorative by default: every slot sits it beside a visible "Lavie" label.
 */
export const LAVIE_MARK_SRC = "/images/brand/lavie-mark.svg";

export function LavieMark({
  className,
  ...props
}: Omit<SVGProps<SVGSVGElement>, "children">) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      height={24}
      viewBox="0 0 128 128"
      width={24}
      {...props}
      className={className ? `lavie-mark ${className}` : "lavie-mark"}
    >
      <image height={128} href={LAVIE_MARK_SRC} width={128} />
    </svg>
  );
}
