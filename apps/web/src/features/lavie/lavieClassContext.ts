import { createContext, useContext } from "react";
import type { LavieCitationRef } from "./lavieCitationModel";

/**
 * LAVIE-04B: what the workspace lets answers and chips do — open a class
 * PDF at a page, and share a turn or an artifact. Both open lazy dialogs.
 */

export interface LavieDocumentTarget {
  fileID: string;
  page: number;
  displayName: string;
}

export interface LavieDocumentOpener {
  /** The class whose documents open here (the thread's class). */
  classID: string;
  /** A class document's name, when the list is loaded. */
  displayName: (fileID: string) => string | null;
  open: (target: LavieDocumentTarget, opener: HTMLElement | null) => void;
}

export const LavieDocumentOpenContext =
  createContext<LavieDocumentOpener | null>(null);

export function useLavieDocumentOpener() {
  return useContext(LavieDocumentOpenContext);
}

export type LavieShareSource =
  | { kind: "turn"; threadID: string; assistantMessageID: string }
  | {
      kind: "artifact";
      threadID: string;
      artifactID: string;
      version: number;
      title: string;
    };

export interface LavieShareControl {
  open: (source: LavieShareSource, opener: HTMLElement | null) => void;
}

export const LavieShareContext = createContext<LavieShareControl | null>(null);

export function useLavieShare() {
  return useContext(LavieShareContext);
}

/** The citations of the answer being rendered (by marker number). */
export const LavieCitationListContext = createContext<
  readonly LavieCitationRef[] | null
>(null);

export function useLavieCitationList() {
  return useContext(LavieCitationListContext);
}
