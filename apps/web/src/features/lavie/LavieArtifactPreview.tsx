import { LoaderCircle, TriangleAlert } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useI18n } from "../../app/i18n";
import {
  LavieArtifactFrame,
  frameThemeOf,
  lavieSandboxURL,
  type LavieFrameKind,
} from "./lavieArtifactSandbox";

export type LavieFramePhase = "rendering" | "ready" | "error" | "escaped";

interface FrameState {
  phase: LavieFramePhase;
  message: string;
}

/**
 * One sandboxed preview. Mounting builds the iframe, unmounting removes it
 * (and stops every script in it) at once; the panel keys this component by
 * version and reload count, so there is never more than one.
 */
export function LavieFramePreview({
  kind,
  onFrame,
  onPhase,
  source,
  title,
}: {
  kind: LavieFrameKind;
  onFrame: (frame: LavieArtifactFrame | null) => void;
  onPhase: (phase: LavieFramePhase) => void;
  source: string;
  title: string;
}) {
  const { t } = useI18n();
  const host = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<FrameState>({
    phase: "rendering",
    message: "",
  });
  const [runtimeError, setRuntimeError] = useState<{
    message: string;
    line: number;
  } | null>(null);

  // A plain string, so a new `t` never rebuilds the frame.
  const frameTitle = t("lavie.artifactFrameTitle", { title });

  useEffect(() => {
    const element = host.current;
    if (!element) return undefined;
    const report = (phase: LavieFramePhase, message = "") => {
      setState({ phase, message });
      onPhase(phase);
    };
    const frame = new LavieArtifactFrame(element, {
      title: frameTitle,
      sandboxURL: lavieSandboxURL(),
      handlers: {
        onRendered: () => report("ready"),
        onRenderError: (message) => report("error", message),
        onRuntimeError: (message, line) => setRuntimeError({ message, line }),
        onEscaped: () => report("escaped"),
      },
    });
    onFrame(frame);
    frame
      .render(kind, source, frameThemeOf(element))
      .catch((error: unknown) =>
        report("error", error instanceof Error ? error.message : String(error)),
      );
    return () => {
      onFrame(null);
      frame.dispose();
    };
  }, [frameTitle, kind, onFrame, onPhase, source]);

  return (
    <div className="lavie-frame" data-kind={kind} data-phase={state.phase}>
      <div className="lavie-frame__host" ref={host} />
      {state.phase === "rendering" && (
        <p className="lavie-frame__overlay" role="status">
          <LoaderCircle aria-hidden="true" className="lavie-spin" />
          {t("lavie.artifactRendering")}
        </p>
      )}
      {(state.phase === "error" || state.phase === "escaped") && (
        <p
          className="lavie-frame__overlay lavie-frame__overlay--error"
          role="alert"
        >
          <TriangleAlert aria-hidden="true" />
          {state.phase === "escaped"
            ? t("lavie.artifactEscaped")
            : t("lavie.artifactRenderError", {
                message: state.message || "—",
              })}
        </p>
      )}
      {runtimeError && state.phase !== "escaped" && (
        <p className="lavie-frame__statusbar" role="status">
          <TriangleAlert aria-hidden="true" />
          {runtimeError.line > 0
            ? t("lavie.artifactRuntimeError", {
                line: runtimeError.line,
                message: runtimeError.message,
              })
            : t("lavie.artifactRuntimeErrorNoLine", {
                message: runtimeError.message,
              })}
        </p>
      )}
    </div>
  );
}
