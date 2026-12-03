import { Check, LoaderCircle, RefreshCw, X } from "lucide-react";
import { useEffect, useLayoutEffect, useRef } from "react";
import { useI18n } from "../../app/i18n";
import { useMediaQuery } from "./lavieHooks";
import { formatCountdown } from "./lavieModel";
import {
  LAVIE_DICTATION_MAX_SECONDS,
  LAVIE_MIC_PROBLEM_KEYS,
  LAVIE_VOICE_FAILURE_KEYS,
} from "./lavieVoiceModel";
import type { LavieDictation } from "./useLavieDictation";

const BARS = 28;

/**
 * Live level of the microphone: bars redrawn every animation frame from
 * the analyser. With reduced motion a single level bar moves gently (a few
 * updates a second, eased) instead of flickering.
 */
export function LavieWaveform({
  analyser,
  className = "lavie-wave",
}: {
  analyser: AnalyserNode | null;
  className?: string;
}) {
  const reduced = useMediaQuery("(prefers-reduced-motion: reduce)");
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = root.current;
    if (!element || !analyser) return undefined;
    const data = new Uint8Array(analyser.fftSize);
    const bars = Array.from(
      element.querySelectorAll<HTMLElement>("[data-bar]"),
    );
    const history: number[] = Array.from({ length: BARS }, () => 0);
    let frame = 0;
    let timer = 0;
    let last = 0;
    const sample = () => {
      analyser.getByteTimeDomainData(data);
      let peak = 0;
      for (const value of data) peak = Math.max(peak, Math.abs(value - 128));
      return Math.min(1, (peak / 128) * 2.2);
    };
    const draw = (now: number) => {
      frame = window.requestAnimationFrame(draw);
      if (now - last < 50) return;
      last = now;
      history.shift();
      history.push(sample());
      bars.forEach((bar, index) => {
        bar.style.setProperty(
          "--lavie-wave-level",
          String(Math.max(0.08, history[index] ?? 0)),
        );
      });
    };
    if (reduced) {
      timer = window.setInterval(() => {
        element.style.setProperty("--lavie-wave-level", String(sample()));
      }, 250);
    } else {
      frame = window.requestAnimationFrame(draw);
    }
    return () => {
      window.cancelAnimationFrame(frame);
      window.clearInterval(timer);
    };
  }, [analyser, reduced]);
  return (
    <div
      aria-hidden="true"
      className={className}
      data-reduced={reduced || undefined}
      ref={root}
    >
      {reduced ? (
        <span className="lavie-wave__meter" />
      ) : (
        Array.from({ length: BARS }, (_, index) => (
          <span className="lavie-wave__bar" data-bar key={index} />
        ))
      )}
    </div>
  );
}

/** The recording strip that takes the composer toolbar's place. */
export function LavieVoiceRecorderBar({
  dictation,
  onCancel,
}: {
  dictation: LavieDictation;
  /** After ✕: focus goes back to the message box. */
  onCancel: () => void;
}) {
  const { t } = useI18n();
  const confirmButton = useRef<HTMLButtonElement>(null);
  const cancelButton = useRef<HTMLButtonElement>(null);
  const { phase } = dictation.state;

  // Recording: focus on ✓ (Enter confirms, Escape cancels). Transcribing:
  // on its cancel button, so the keyboard never lands on a removed control.
  useLayoutEffect(() => {
    if (phase === "recording") confirmButton.current?.focus();
    else if (phase === "transcribing") cancelButton.current?.focus();
  }, [phase]);

  const cancel = () => {
    dictation.cancel();
    onCancel();
  };

  if (phase === "transcribing") {
    return (
      <div className="lavie-recorder" data-phase="transcribing">
        <LoaderCircle aria-hidden="true" className="lavie-recorder__spinner" />
        <span className="lavie-recorder__status" role="status">
          {t("lavie.dictationTranscribing")}
        </span>
        <button
          aria-label={t("lavie.dictationCancelTranscribe")}
          className="lavie-recorder__button"
          onClick={cancel}
          ref={cancelButton}
          type="button"
        >
          <X aria-hidden="true" />
        </button>
      </div>
    );
  }
  const starting = phase === "starting";
  return (
    <div className="lavie-recorder" data-phase={phase}>
      <span className="lavie-recorder__dot" aria-hidden="true" />
      {starting ? (
        <span className="lavie-recorder__status" role="status">
          {t("lavie.dictationStarting")}
        </span>
      ) : (
        <>
          <span className="visually-hidden" role="status">
            {t("lavie.dictationRecording")}
          </span>
          <LavieWaveform analyser={dictation.analyser} />
        </>
      )}
      <span className="lavie-recorder__time">
        <span className="visually-hidden">{t("lavie.dictationElapsed")} </span>
        {formatCountdown(dictation.seconds)} /{" "}
        {formatCountdown(LAVIE_DICTATION_MAX_SECONDS)}
      </span>
      <button
        aria-label={t("lavie.dictationCancel")}
        className="lavie-recorder__button"
        onClick={cancel}
        type="button"
      >
        <X aria-hidden="true" />
      </button>
      <button
        aria-label={t("lavie.dictationConfirm")}
        className="lavie-recorder__button lavie-recorder__button--confirm"
        disabled={starting}
        onClick={dictation.confirm}
        ref={confirmButton}
        type="button"
      >
        <Check aria-hidden="true" />
      </button>
    </div>
  );
}

/** Mic problems, failures and "nothing heard", above the composer box. */
export function LavieDictationNotice({
  dictation,
}: {
  dictation: LavieDictation;
}) {
  const { t } = useI18n();
  const { state } = dictation;
  if (
    state.phase !== "mic" &&
    state.phase !== "empty" &&
    state.phase !== "failed"
  )
    return null;
  let message: string;
  let kind: string = state.phase;
  if (state.phase === "mic") {
    message = t(LAVIE_MIC_PROBLEM_KEYS[state.problem]);
  } else if (state.phase === "empty") {
    message = t("lavie.dictationEmpty");
  } else {
    kind = state.failure.kind;
    message =
      state.failure.kind === "blocked" && state.failure.message
        ? state.failure.message
        : state.failure.kind === "quota"
          ? t("lavie.voiceQuotaRetry", {
              time: formatCountdown(state.failure.retryAfterSeconds),
            })
          : t(LAVIE_VOICE_FAILURE_KEYS[state.failure.kind]);
  }
  return (
    <div className="lavie-notice lavie-voice-notice" data-kind={kind}>
      <p
        role={
          state.phase === "failed" && state.failure.kind === "blocked"
            ? "alert"
            : "status"
        }
      >
        {message}
      </p>
      <div className="lavie-notice__actions">
        {state.phase === "failed" && state.canRetry && (
          <button
            className="lavie-pill"
            onClick={dictation.retry}
            type="button"
          >
            <RefreshCw aria-hidden="true" />
            {t("lavie.retry")}
          </button>
        )}
        {state.phase === "mic" && (
          <button
            className="lavie-pill"
            onClick={dictation.start}
            type="button"
          >
            <RefreshCw aria-hidden="true" />
            {t("lavie.micTryAgain")}
          </button>
        )}
        <button
          aria-label={t("lavie.dismiss")}
          className="lavie-action"
          onClick={dictation.dismiss}
          type="button"
        >
          <X aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
