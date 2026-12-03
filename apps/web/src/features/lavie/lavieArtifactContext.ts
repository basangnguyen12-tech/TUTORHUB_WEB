import { createContext, use } from "react";

export type LavieArtifactTab = "preview" | "source";

/** One artifact version shown in the panel. */
export interface LavieArtifactSelection {
  readonly artifactID: string;
  readonly version: number;
}

/**
 * LAVIE-03B: lets an inline card open the Artifacts panel of the workspace.
 * Outside the workspace (tests, previews) there is no provider and cards
 * are shown without the open action.
 */
export interface LavieArtifactPanelControl {
  /** ID of the panel region, for `aria-controls`. */
  readonly panelID: string;
  /** What the panel shows now, `null` while it is closed. */
  readonly shown: LavieArtifactSelection | null;
  /** Opens (or switches) the panel; focus returns to `opener` on close. */
  show(selection: LavieArtifactSelection, opener: HTMLElement | null): void;
}

export const LavieArtifactPanelContext =
  createContext<LavieArtifactPanelControl | null>(null);

export function useLavieArtifactPanel() {
  return use(LavieArtifactPanelContext);
}

export function sameSelection(
  a: LavieArtifactSelection | null,
  b: LavieArtifactSelection | null,
) {
  return a?.artifactID === b?.artifactID && a?.version === b?.version;
}
