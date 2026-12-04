import type { LavieMistake } from "@tutorhub/api-client";
import { createContext, useContext } from "react";

/**
 * LAVIE-07B: what an answer needs from the chat for skills, action cards,
 * the mistake notebook and follow-up chips. `null` outside the chat (a
 * shared copy, a test), where none of them can act.
 */
export interface LavieLearningControl {
  /** Why proposals cannot be decided now (an exam lock), or `null`. */
  lockedReason: string | null;
  /** The answer that may show follow-up chips (last complete one in view). */
  followUpMessageID: string | null;
  /** Sends a suggestion, or puts it in the composer when it cannot go now. */
  followUp: (text: string) => void;
  /** Opens the notebook, on one entry when given. */
  openNotebook: (mistakeID: string | null, opener: HTMLElement | null) => void;
  /** Opens the quick form that saves a tutor answer to the notebook. */
  captureMistake: (messageID: string, opener: HTMLElement | null) => void;
  /** Entries saved by hand from an answer during this visit. */
  saved: ReadonlyMap<string, LavieMistake>;
  /** Polite announcement (the chat's single live region). */
  announce: (text: string) => void;
}

export const LavieLearningContext = createContext<LavieLearningControl | null>(
  null,
);

export function useLavieLearning() {
  return useContext(LavieLearningContext);
}
