/**
 * MSG-SYNC-05C (ADR-0048 v2 §6, Zalo reply jump): pure helpers behind
 * "click a reply → smoothly bring the original to the middle of the thread
 * and flash it".
 */

/** Space kept above an original taller than the thread viewport. */
export const JUMP_EDGE_MARGIN_PX = 12;

/** Where a message sits, measured with getBoundingClientRect(). */
export interface JumpGeometry {
  /** The scroller's visible top edge and height. */
  readonly containerTop: number;
  readonly containerHeight: number;
  /** The scroller's scrollTop and scrollHeight right now. */
  readonly scrollTop: number;
  readonly scrollHeight: number;
  /** The target row's top edge and height. */
  readonly targetTop: number;
  readonly targetHeight: number;
}

/**
 * The scrollTop of the thread scroller that centres the target (Zalo stops
 * with the original in the middle). An original taller than the viewport
 * is aligned to the top instead, and the result never leaves the
 * scrollable range, so a short thread simply stays where it is.
 */
export function centeredScrollTop(geometry: JumpGeometry): number {
  const absoluteTop =
    geometry.scrollTop + (geometry.targetTop - geometry.containerTop);
  const desired =
    geometry.targetHeight + JUMP_EDGE_MARGIN_PX * 2 >= geometry.containerHeight
      ? absoluteTop - JUMP_EDGE_MARGIN_PX
      : absoluteTop - (geometry.containerHeight - geometry.targetHeight) / 2;
  const maximum = Math.max(0, geometry.scrollHeight - geometry.containerHeight);
  return Math.round(Math.min(maximum, Math.max(0, desired)));
}

/** What a click on a reply bubble looked like. */
export interface ReplySurfaceClick {
  readonly altKey: boolean;
  readonly button: number;
  readonly ctrlKey: boolean;
  /** 1 for a single click; 2+ while double/triple-clicking to select. */
  readonly detail: number;
  readonly metaKey: boolean;
  /** "mouse" | "pen" | "touch", or empty when the browser does not say. */
  readonly pointerType?: string;
  /** The viewer has text selected (dragging to copy). */
  readonly selecting: boolean;
  readonly shiftKey: boolean;
  /** The click landed on the bubble itself (padding, gaps), not its text. */
  readonly onSurface: boolean;
}

/**
 * MSG-SYNC-05C: besides the quote button (mouse, touch and keyboard), a
 * plain single left click with a mouse on the bare background of a reply
 * bubble opens the original too. Text, links, buttons, files, polls, cards
 * and reactions keep their own behaviour, selecting text never jumps, and
 * touch keeps its tap-to-show-actions behaviour.
 */
export function isReplySurfaceJump(click: ReplySurfaceClick): boolean {
  return (
    click.onSurface &&
    click.button === 0 &&
    click.detail <= 1 &&
    !click.altKey &&
    !click.ctrlKey &&
    !click.metaKey &&
    !click.shiftKey &&
    !click.selecting &&
    click.pointerType !== "touch" &&
    click.pointerType !== "pen"
  );
}
