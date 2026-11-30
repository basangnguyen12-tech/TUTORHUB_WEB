import { useEffect, useState } from "react";
import { useI18n } from "../app/i18n";

/** Loads that finish sooner never show the bar. */
export const ROUTE_PROGRESS_SHOW_DELAY_MS = 150;
/** How long the bar takes to fill to the end and fade once loading stops. */
export const ROUTE_PROGRESS_DONE_MS = 450;

type Phase = "idle" | "pending" | "visible" | "done";

interface RouteProgressBarProps {
  active: boolean;
}

/**
 * LOADING-UX-01: thin bar across the top while a navigation or a page chunk
 * is loading. It waits a moment before showing, trickles towards the end
 * while active, then fills and fades once the page is ready.
 */
export function RouteProgressBar({ active }: RouteProgressBarProps) {
  const { t } = useI18n();
  const [phase, setPhase] = useState<Phase>(active ? "pending" : "idle");
  const [wasActive, setWasActive] = useState(active);

  if (wasActive !== active) {
    setWasActive(active);
    if (active) {
      setPhase(phase === "done" ? "visible" : "pending");
    } else {
      setPhase(phase === "visible" ? "done" : "idle");
    }
  }

  useEffect(() => {
    if (phase === "pending") {
      const timer = window.setTimeout(
        () => setPhase("visible"),
        ROUTE_PROGRESS_SHOW_DELAY_MS,
      );
      return () => window.clearTimeout(timer);
    }
    if (phase === "done") {
      const timer = window.setTimeout(
        () => setPhase("idle"),
        ROUTE_PROGRESS_DONE_MS,
      );
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [phase]);

  if (phase === "idle" || phase === "pending") return null;

  return (
    <div
      aria-label={t("app.loadingPage")}
      className={
        phase === "done"
          ? "route-progress route-progress--done"
          : "route-progress"
      }
      role="progressbar"
    />
  );
}
