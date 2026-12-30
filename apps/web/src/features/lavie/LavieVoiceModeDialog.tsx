// Tệp LavieVoiceModeDialog.tsx hiển thị giao diện đàm thoại giọng nói trực tiếp hai chiều với Lavie AI qua WebRTC.
import {
  completeLavieVoiceSession,
  createLavieVoiceSession,
  type LavieVoiceSessionCompletion,
} from "@tutorhub/api-client";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@tutorhub/ui";
import {
  GraduationCap,
  Hand,
  LoaderCircle,
  Mic,
  MicOff,
  PhoneOff,
  RefreshCw,
  School,
  Zap,
} from "lucide-react";
import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
} from "react";
import { useI18n, type TranslationKey } from "../../app/i18n";
import { formatCountdown } from "./lavieModel";
import { lavieBaseUrl, withLavieWrite } from "./lavieQueries";
import {
  LAVIE_MIC_PROBLEM_KEYS,
  LAVIE_VOICE_FAILURE_KEYS,
  LAVIE_VOICES,
  type LavieLiveMode,
  type LavieVoiceFailure,
  type LavieVoiceLocale,
  type LavieVoiceName,
} from "./lavieVoiceModel";
import {
  browserLiveEnv,
  createLiveVoiceSession,
  type LivePhase,
  type LiveSessionEnv,
  type LiveSnapshot,
  type LiveVoiceSession,
} from "./lavieVoiceSession";
import "./lavieVoiceMode.css";

/**
 * LAVIE-05B (lazy chunk, FR-LAVIE-08 #3): 🎧 live voice with Lavie.
 *
 * Setup (mode, voice, class) → the call: one polite live region announces
 * the phase only when it changes; captions are shown but never announced;
 * 🎙️ mute, ✋ interrupt (or Space) and the red end button sit at the
 * bottom. Ending — the button, Escape, ✕ or the time limit — stops every
 * track and saves the transcript; a failed save offers "Lưu lại bản ghi".
 * Nothing but the transcript text leaves this dialog.
 */

export interface LavieVoiceModeDialogProps {
  tenantID: string;
  locale: LavieVoiceLocale;
  initialMode: LavieLiveMode;
  solveLocked: boolean;
  solveLockedReason: string | null;
  /** 🏫 the class of the conversation (empty: none). */
  classTitle: string;
  threadID?: string;
  clientThreadID?: string;
  classID?: string;
  /** Voice seconds left today. */
  remainingSeconds: number;
  returnFocus: HTMLElement | null;
  onClose: () => void;
  onCompleted: (completion: LavieVoiceSessionCompletion) => void;
  /** Exam lock, class policy, feature off…: the chat updates its state. */
  onFailure: (failure: LavieVoiceFailure) => void;
  /** Tests replace the browser APIs. */
  env?: Partial<LiveSessionEnv>;
}

/** The voice picked last stays chosen while the page is open (memory only). */
let rememberedVoice: LavieVoiceName = "sage";

const phaseKeys: Record<LivePhase, TranslationKey> = {
  connecting: "lavie.livePhaseConnecting",
  listening: "lavie.livePhaseListening",
  speaking: "lavie.livePhaseSpeaking",
  thinking: "lavie.livePhaseThinking",
};

const voiceLabels: Record<LavieVoiceName, string> = {
  alloy: "Alloy",
  ash: "Ash",
  ballad: "Ballad",
  coral: "Coral",
  echo: "Echo",
  marin: "Marin",
  sage: "Sage",
  shimmer: "Shimmer",
  verse: "Verse",
};

const setupSnapshot: LiveSnapshot = {
  bargeInMs: null,
  elapsedSeconds: 0,
  endReason: null,
  failure: null,
  interruptions: 0,
  maxSeconds: 0,
  micMuted: false,
  micProblem: null,
  phase: "connecting",
  stage: "setup",
  transport: null,
  turns: [],
};
const noSubscribe = () => () => undefined;

function isControl(target: EventTarget | null) {
  return (
    target instanceof HTMLElement &&
    target.closest("button, select, input, textarea, a, [role='button']") !==
      null
  );
}

export default function LavieVoiceModeDialog({
  classID,
  classTitle,
  clientThreadID,
  env: override,
  initialMode,
  locale,
  onClose,
  onCompleted,
  onFailure,
  remainingSeconds,
  returnFocus,
  solveLocked: solveLockedProp,
  solveLockedReason,
  tenantID,
  threadID,
}: LavieVoiceModeDialogProps) {
  const { t } = useI18n();
  const voiceID = useId();
  const [solveRefused, setSolveRefused] = useState(false);
  const solveLocked = solveLockedProp || solveRefused;
  const [mode, setMode] = useState<LavieLiveMode>(
    solveLocked ? "tutor" : initialMode,
  );
  const [voice, setVoice] = useState<LavieVoiceName>(rememberedVoice);
  const [session, setSession] = useState<LiveVoiceSession | null>(null);
  const sessionRef = useRef<LiveVoiceSession | null>(null);
  const snapshot = useSyncExternalStore(
    session?.subscribe ?? noSubscribe,
    session?.getSnapshot ?? (() => setupSnapshot),
  );
  const { stage, phase } = snapshot;
  const orb = useRef<HTMLDivElement>(null);
  const audio = useRef<HTMLAudioElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const startButton = useRef<HTMLButtonElement>(null);
  const resultButton = useRef<HTMLButtonElement>(null);
  const captions = useRef<HTMLOListElement>(null);
  const latest = useRef({ onCompleted, onFailure });
  useEffect(() => {
    latest.current = { onCompleted, onFailure };
  });
  const effectiveMode: LavieLiveMode = solveLocked ? "tutor" : mode;

  const begin = () => {
    sessionRef.current?.dispose();
    const api: Pick<LiveSessionEnv, "createSession" | "completeSession"> = {
      completeSession: (sessionID, input) =>
        withLavieWrite((csrfToken) =>
          completeLavieVoiceSession(tenantID, sessionID, input, csrfToken, {
            baseUrl: lavieBaseUrl(),
          }),
        ),
      createSession: (input, signal) =>
        withLavieWrite((csrfToken) =>
          createLavieVoiceSession(tenantID, input, csrfToken, {
            baseUrl: lavieBaseUrl(),
            signal,
          }),
        ),
    };
    const next = createLiveVoiceSession(
      {
        locale,
        mode: effectiveMode,
        voice,
        ...(threadID ? { threadID } : {}),
        ...(clientThreadID ? { clientThreadID } : {}),
        ...(classID ? { classID } : {}),
      },
      { ...browserLiveEnv(api), ...override },
      {
        onLevel: (mic, remote) => {
          const element = orb.current;
          if (!element) return;
          element.style.setProperty("--lavie-live-mic", mic.toFixed(3));
          element.style.setProperty("--lavie-live-remote", remote.toFixed(3));
        },
        onSaved: (completion) => latest.current.onCompleted(completion),
      },
    );
    next.attachAudio(audio.current);
    sessionRef.current = next;
    setSession(next);
    void next.start();
  };

  // The dialog going away ends the call (its transcript is still saved).
  useEffect(
    () => () => {
      sessionRef.current?.dispose();
      sessionRef.current = null;
    },
    [],
  );

  // A refused start tells the chat (exam lock, class policy, feature off);
  // a class that turned full solutions off leaves Tutor as the only mode.
  const failure = stage === "failed" ? snapshot.failure : null;
  if (failure?.kind === "solve_disabled" && !solveRefused)
    setSolveRefused(true);
  useEffect(() => {
    if (failure) latest.current.onFailure(failure);
  }, [failure]);

  // Ended while connecting: nothing to save, the dialog closes.
  useEffect(() => {
    if (stage === "closed") onClose();
  }, [onClose, stage]);

  // Focus follows the stage, so the keyboard never sits on a removed control.
  useLayoutEffect(() => {
    if (stage === "live" || stage === "connecting") stageRef.current?.focus();
    else if (stage === "setup") startButton.current?.focus();
    else if (stage === "failed" || stage === "save_failed")
      resultButton.current?.focus();
  }, [stage]);

  // New captions scroll into view while the reader is at the bottom.
  const turnCount = snapshot.turns.length;
  const lastLength = snapshot.turns[turnCount - 1]?.text.length ?? 0;
  useEffect(() => {
    const list = captions.current;
    if (!list) return;
    if (list.scrollHeight - list.scrollTop - list.clientHeight < 80)
      list.scrollTop = list.scrollHeight;
  }, [turnCount, lastLength]);

  const live = stage === "live";
  const inCall = live || stage === "connecting";
  const busySaving = stage === "saving";

  const requestClose = () => {
    if (inCall) {
      sessionRef.current?.end("user");
      return;
    }
    if (busySaving) return;
    onClose();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (
      live &&
      (event.key === " " || event.code === "Space") &&
      !isControl(event.target) &&
      !event.repeat
    ) {
      event.preventDefault();
      sessionRef.current?.interrupt();
    }
  };

  const phaseText =
    stage === "connecting" || stage === "live"
      ? t(phaseKeys[stage === "connecting" ? "connecting" : phase])
      : stage === "saving"
        ? t("lavie.liveSaving")
        : stage === "saved"
          ? t("lavie.liveSaved")
          : stage === "save_failed"
            ? t("lavie.liveSaveFailed")
            : stage === "failed"
              ? t("lavie.liveFailed")
              : "";

  const allowance = Math.min(300, Math.max(0, remainingSeconds));
  const modeLabel =
    effectiveMode === "solve" ? t("lavie.modeSolve") : t("lavie.modeTutor");
  const ModeIcon = effectiveMode === "solve" ? Zap : GraduationCap;

  const failureMessage = snapshot.micProblem
    ? t(LAVIE_MIC_PROBLEM_KEYS[snapshot.micProblem])
    : snapshot.failure
      ? snapshot.failure.kind === "blocked" && snapshot.failure.message
        ? snapshot.failure.message
        : snapshot.failure.kind === "quota"
          ? t("lavie.voiceQuotaRetry", {
              time: formatCountdown(snapshot.failure.retryAfterSeconds),
            })
          : t(LAVIE_VOICE_FAILURE_KEYS[snapshot.failure.kind])
      : t("lavie.liveFailed");
  const canRetryStart =
    snapshot.micProblem !== null ||
    snapshot.failure === null ||
    ["network", "unavailable", "session_active", "solve_disabled"].includes(
      snapshot.failure.kind,
    );

  return (
    <Dialog
      onOpenChange={(open) => {
        if (!open) requestClose();
      }}
      open
    >
      <DialogContent
        className="conversations-dialog lavie-dialog lavie-live"
        closeLabel={inCall ? t("lavie.liveCloseCall") : t("lavie.liveClose")}
        data-phase={live ? phase : stage}
        data-stage={stage}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          if (returnFocus?.isConnected) returnFocus.focus();
        }}
        onEscapeKeyDown={(event) => {
          if (inCall || busySaving) {
            event.preventDefault();
            if (inCall) sessionRef.current?.end("user");
          }
        }}
        onInteractOutside={(event) => {
          // A stray click never hangs up or loses a transcript.
          if (stage !== "setup" && stage !== "failed") event.preventDefault();
        }}
        onKeyDown={onKeyDown}
        onOpenAutoFocus={(event) => {
          // Radix would focus the first control; start on "Bắt đầu" instead.
          event.preventDefault();
          startButton.current?.focus();
        }}
      >
        <header className="lavie-live__header">
          <DialogTitle className="lavie-live__title">
            {t("lavie.liveTitle")}
          </DialogTitle>
          <div className="lavie-live__badges">
            <span className="lavie-live__badge" data-mode={effectiveMode}>
              <ModeIcon aria-hidden="true" />
              {modeLabel}
            </span>
            {classTitle && (
              <span className="lavie-live__badge" data-kind="class">
                <School aria-hidden="true" />
                <span className="lavie-live__badge-text">{classTitle}</span>
              </span>
            )}
            {inCall && (
              <span className="lavie-live__timer">
                <span className="visually-hidden">
                  {t("lavie.liveTimerLabel")}{" "}
                </span>
                {formatCountdown(snapshot.elapsedSeconds)}
                {snapshot.maxSeconds > 0 &&
                  ` / ${formatCountdown(snapshot.maxSeconds)}`}
              </span>
            )}
          </div>
          <DialogDescription className="lavie-live__disclosure">
            {t("lavie.liveDisclosure")}
          </DialogDescription>
        </header>

        {/* The only live region: it changes when the phase changes. */}
        <p aria-live="polite" className="visually-hidden">
          {phaseText}
        </p>

        {stage === "setup" && (
          <div className="lavie-live__setup">
            <fieldset className="lavie-live__field">
              <legend>{t("lavie.liveModeLabel")}</legend>
              <div className="lavie-live__modes">
                <label className="lavie-live__mode" data-mode="tutor">
                  <input
                    checked={effectiveMode === "tutor"}
                    name={`${voiceID}-mode`}
                    onChange={() => setMode("tutor")}
                    type="radio"
                    value="tutor"
                  />
                  <GraduationCap aria-hidden="true" />
                  <span>{t("lavie.modeTutor")}</span>
                </label>
                <label
                  className="lavie-live__mode"
                  data-disabled={solveLocked || undefined}
                  data-mode="solve"
                >
                  <input
                    aria-describedby={
                      solveLocked ? `${voiceID}-solve-locked` : undefined
                    }
                    checked={effectiveMode === "solve"}
                    disabled={solveLocked}
                    name={`${voiceID}-mode`}
                    onChange={() => setMode("solve")}
                    type="radio"
                    value="solve"
                  />
                  <Zap aria-hidden="true" />
                  <span>{t("lavie.modeSolve")}</span>
                </label>
              </div>
              {solveLocked && (
                <p className="lavie-live__hint" id={`${voiceID}-solve-locked`}>
                  {solveRefused
                    ? t("lavie.solveLockedServer")
                    : (solveLockedReason ?? t("lavie.modeSolveLocked"))}
                </p>
              )}
            </fieldset>
            <div className="lavie-live__field">
              <label htmlFor={voiceID}>{t("lavie.liveVoiceLabel")}</label>
              <select
                className="th-field__control"
                id={voiceID}
                onChange={(event) => {
                  const next = LAVIE_VOICES.find(
                    (name) => name === event.target.value,
                  );
                  if (next) {
                    rememberedVoice = next;
                    setVoice(next);
                  }
                }}
                value={voice}
              >
                {LAVIE_VOICES.map((name) => (
                  <option key={name} value={name}>
                    {voiceLabels[name]}
                  </option>
                ))}
              </select>
            </div>
            <p className="lavie-live__hint">
              {t("lavie.liveAllowance", { time: formatCountdown(allowance) })}
            </p>
            <div className="lavie-live__actions">
              <button
                className="lavie-live__start"
                onClick={begin}
                ref={startButton}
                type="button"
              >
                <Mic aria-hidden="true" />
                {t("lavie.liveStart")}
              </button>
            </div>
          </div>
        )}

        {inCall && (
          <div
            aria-label={t("lavie.liveStageLabel")}
            className="lavie-live__stage"
            ref={stageRef}
            role="group"
            tabIndex={-1}
          >
            <div className="lavie-live__orb-wrap" aria-hidden="true">
              <div
                className="lavie-live__orb"
                data-phase={live ? phase : "connecting"}
                ref={orb}
              />
            </div>
            <p aria-hidden="true" className="lavie-live__phase">
              {stage === "connecting" ? (
                <LoaderCircle className="lavie-live__spinner" />
              ) : null}
              {phaseText}
            </p>
            <section
              aria-label={t("lavie.liveCaptions")}
              className="lavie-live__captions"
            >
              {snapshot.turns.length === 0 ? (
                <p className="lavie-live__captions-empty">
                  {live ? t("lavie.liveCaptionsEmpty") : ""}
                </p>
              ) : (
                <ol className="lavie-live__turns" ref={captions}>
                  {snapshot.turns.map((turn, index) => (
                    <li
                      className="lavie-live__turn"
                      data-role={turn.role}
                      key={`${index}:${turn.role}`}
                    >
                      <span className="lavie-live__speaker">
                        {turn.role === "user"
                          ? t("lavie.liveYou")
                          : t("lavie.liveLavie")}
                      </span>
                      <span className="lavie-live__text">{turn.text}</span>
                    </li>
                  ))}
                </ol>
              )}
            </section>
            <div className="lavie-live__controls">
              <button
                aria-label={
                  snapshot.micMuted
                    ? t("lavie.liveUnmute")
                    : t("lavie.liveMute")
                }
                aria-pressed={snapshot.micMuted}
                className="lavie-live__control"
                disabled={!live}
                onClick={() => sessionRef.current?.toggleMic()}
                type="button"
              >
                {snapshot.micMuted ? (
                  <MicOff aria-hidden="true" />
                ) : (
                  <Mic aria-hidden="true" />
                )}
              </button>
              <button
                aria-keyshortcuts="Space"
                aria-label={t("lavie.liveInterrupt")}
                className="lavie-live__control"
                disabled={!live || phase !== "speaking"}
                onClick={() => sessionRef.current?.interrupt()}
                type="button"
              >
                <Hand aria-hidden="true" />
              </button>
              <button
                className="lavie-live__control lavie-live__end"
                onClick={() => sessionRef.current?.end("user")}
                type="button"
              >
                <PhoneOff aria-hidden="true" />
                <span>{t("lavie.liveEnd")}</span>
              </button>
            </div>
          </div>
        )}

        {(stage === "saving" || stage === "saved") && (
          <div className="lavie-live__result">
            <LoaderCircle aria-hidden="true" className="lavie-live__spinner" />
            <p>{phaseText}</p>
          </div>
        )}

        {stage === "save_failed" && (
          <div className="lavie-live__result" data-kind="error">
            <p>
              <strong>{t("lavie.liveSaveFailed")}</strong>{" "}
              {snapshot.failure
                ? t(LAVIE_VOICE_FAILURE_KEYS[snapshot.failure.kind])
                : ""}
            </p>
            <div className="lavie-live__actions">
              <button
                className="lavie-pill lavie-pill--primary"
                onClick={() => sessionRef.current?.retrySave()}
                ref={resultButton}
                type="button"
              >
                <RefreshCw aria-hidden="true" />
                {t("lavie.liveSaveRetry")}
              </button>
              <button className="lavie-pill" onClick={onClose} type="button">
                {t("lavie.liveDiscard")}
              </button>
            </div>
          </div>
        )}

        {stage === "failed" && (
          <div className="lavie-live__result" data-kind="error">
            <p
              role={snapshot.failure?.kind === "blocked" ? "alert" : undefined}
            >
              {failureMessage}
            </p>
            <div className="lavie-live__actions">
              {canRetryStart && (
                <button
                  className="lavie-pill lavie-pill--primary"
                  onClick={begin}
                  ref={resultButton}
                  type="button"
                >
                  <RefreshCw aria-hidden="true" />
                  {snapshot.micProblem
                    ? t("lavie.micTryAgain")
                    : t("lavie.retry")}
                </button>
              )}
              <button
                className="lavie-pill"
                onClick={onClose}
                ref={canRetryStart ? undefined : resultButton}
                type="button"
              >
                {t("lavie.liveClose")}
              </button>
            </div>
          </div>
        )}

        {/* Lavie's voice (webrtc); never shown, never recorded. */}
        <audio
          autoPlay
          className="lavie-live__audio"
          playsInline
          ref={(element) => {
            audio.current = element;
            sessionRef.current?.attachAudio(element);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}
