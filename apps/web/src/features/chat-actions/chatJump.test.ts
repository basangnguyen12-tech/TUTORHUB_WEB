import { describe, expect, it } from "vitest";
import {
  JUMP_EDGE_MARGIN_PX,
  centeredScrollTop,
  isReplySurfaceJump,
  type ReplySurfaceClick,
} from "./chatJump";

describe("centeredScrollTop (MSG-SYNC-05C)", () => {
  const thread = {
    containerHeight: 600,
    containerTop: 100,
    scrollHeight: 4000,
    scrollTop: 1000,
  };

  it("brings the original to the middle of the thread", () => {
    // The row is 900 px below the viewport top: absolute top 1900.
    expect(
      centeredScrollTop({ ...thread, targetHeight: 80, targetTop: 1000 }),
    ).toBe(1900 - (600 - 80) / 2);
    // Already on screen: it still centres (Zalo), a small move.
    expect(
      centeredScrollTop({ ...thread, targetHeight: 80, targetTop: 150 }),
    ).toBe(1050 - 260);
  });

  it("aligns an original taller than the thread to its top", () => {
    expect(
      centeredScrollTop({ ...thread, targetHeight: 700, targetTop: 400 }),
    ).toBe(1300 - JUMP_EDGE_MARGIN_PX);
  });

  it("stays inside the scrollable range, so a short thread does not move", () => {
    expect(
      centeredScrollTop({
        ...thread,
        scrollHeight: 500,
        scrollTop: 0,
        targetHeight: 60,
        targetTop: 120,
      }),
    ).toBe(0);
    expect(
      centeredScrollTop({ ...thread, targetHeight: 60, targetTop: 3700 }),
    ).toBe(4000 - 600);
    expect(
      centeredScrollTop({
        ...thread,
        scrollTop: 0,
        targetHeight: 60,
        targetTop: 110,
      }),
    ).toBe(0);
  });
});

describe("isReplySurfaceJump (MSG-SYNC-05C)", () => {
  const plain: ReplySurfaceClick = {
    altKey: false,
    button: 0,
    ctrlKey: false,
    detail: 1,
    metaKey: false,
    onSurface: true,
    pointerType: "mouse",
    selecting: false,
    shiftKey: false,
  };

  it("opens the original on a plain left click on the bubble background", () => {
    expect(isReplySurfaceJump(plain)).toBe(true);
    // Browsers that do not report a pointer type are treated as a mouse.
    expect(isReplySurfaceJump({ ...plain, pointerType: undefined })).toBe(true);
    // Keyboard "clicks" report detail 0.
    expect(isReplySurfaceJump({ ...plain, detail: 0 })).toBe(true);
  });

  it("leaves text, selection, double clicks, modifiers and touch alone", () => {
    for (const click of [
      { onSurface: false },
      { selecting: true },
      { detail: 2 },
      { detail: 3 },
      { button: 1 },
      { altKey: true },
      { ctrlKey: true },
      { metaKey: true },
      { shiftKey: true },
      { pointerType: "touch" },
      { pointerType: "pen" },
    ] satisfies Partial<ReplySurfaceClick>[]) {
      expect(isReplySurfaceJump({ ...plain, ...click })).toBe(false);
    }
  });
});
