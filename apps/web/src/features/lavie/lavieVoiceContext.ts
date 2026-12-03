import { createContext, useContext } from "react";
import type { LavieSynthesize } from "./lavieSpeechPlayer";
import type { LavieVoiceLocale } from "./lavieVoiceModel";

/**
 * LAVIE-05B: what an answer needs to be read aloud. The chat provides it
 * only while `lavie_ai` and `lavie_voice` are both on; without it no 🔊
 * button is shown.
 */
export interface LavieSpeechControl {
  locale: LavieVoiceLocale;
  /** Server speech for one answer (fallback when the device has no voice). */
  synthesize: (messageID: string) => LavieSynthesize;
}

export const LavieSpeechContext = createContext<LavieSpeechControl | null>(
  null,
);

export function useLavieSpeechControl() {
  return useContext(LavieSpeechContext);
}
