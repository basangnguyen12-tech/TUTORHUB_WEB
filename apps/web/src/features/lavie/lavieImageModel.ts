import type {
  LavieDailyUsage,
  LavieImageAspectRatio,
  LavieMessage,
} from "@tutorhub/api-client";
import { createContext, useContext } from "react";

/**
 * LAVIE-06B: 🎨 explicit picture generation (ADR-0049).
 *
 * A picture is only made when the user turns 🎨 on, writes a description
 * and sends it: the request carries `image_generation: {aspect_ratio}`.
 * Lavie may suggest a picture in an ordinary answer ("… 🎨 Tạo ảnh …");
 * confirming it puts the question back in the composer with 🎨 on, so the
 * user still sends it.
 */

export const LAVIE_IMAGE_RATIOS: readonly LavieImageAspectRatio[] = [
  "1:1",
  "16:9",
  "9:16",
];

export const LAVIE_IMAGE_DEFAULT_RATIO: LavieImageAspectRatio = "1:1";

/** The words every picture suggestion of the server prompt contains. */
const SUGGESTION_MARKER = "🎨 Tạo ảnh";

export interface LavieImageAllowance {
  limit: number;
  /** Never negative. */
  remaining: number;
  /** Epoch ms when the daily allowance resets, if known. */
  resetAt: number | null;
}

export function lavieImageAllowance(
  usage: LavieDailyUsage | undefined,
): LavieImageAllowance | null {
  const counter = usage?.images_out;
  if (!usage || !counter) return null;
  const limit = Math.max(0, counter.limit);
  const reset = Date.parse(usage.reset_at);
  return {
    limit,
    remaining: Math.max(0, limit - counter.used),
    resetAt: Number.isFinite(reset) ? reset : null,
  };
}

/** A saved answer that suggests a picture the user has not made yet. */
export function suggestsLavieImage(
  message: Pick<LavieMessage, "content" | "generated_images" | "status">,
) {
  return (
    message.status === "complete" &&
    !message.generated_images?.length &&
    message.content.includes(SUGGESTION_MARKER)
  );
}

/** `lavie-image-<first 8 hex digits>.png`. */
export function lavieImageFileName(imageID: string) {
  const short = imageID
    .replace(/[^0-9a-f]/gi, "")
    .slice(0, 8)
    .toLowerCase();
  return `lavie-image-${short || "ai"}.png`;
}

/** What the picture cards and the suggestion button may ask the chat. */
export interface LavieImageActions {
  /** Why a new picture cannot be asked for right now; null when it can. */
  lockedReason: string | null;
  /** Make the picture of this answer again, at the given ratio. */
  regenerate: (assistantID: string, ratio: LavieImageAspectRatio) => void;
  /** Put the answer's question in the composer with 🎨 on at `ratio`. */
  edit: (assistantID: string, ratio: LavieImageAspectRatio) => void;
  /** Confirm a suggestion: the question goes back with 🎨 on. */
  confirmSuggestion: (assistantID: string) => void;
}

/** Absent (null) while 🎨 is off for the tenant. */
export const LavieImageActionsContext = createContext<LavieImageActions | null>(
  null,
);

export function useLavieImageActions() {
  return useContext(LavieImageActionsContext);
}
