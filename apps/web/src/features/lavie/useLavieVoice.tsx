import { useQueryClient } from "@tanstack/react-query";
import {
  synthesizeLavieSpeech,
  type LavieDailyUsage,
  type LavieMode,
  type LavieVoiceSessionCompletion,
  type TenantCapabilities,
} from "@tutorhub/api-client";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type RefObject,
} from "react";
import { useNavigate } from "react-router";
import { useI18n } from "../../app/i18n";
import { invalidateTenantCapabilities } from "../../app/tenantCapabilities";
import { LAVIE_PATH } from "./lavieAccess";
import type { LavieComposerVoice } from "./LavieComposer";
import { useCountdown } from "./lavieHooks";
import { formatCountdown, type LavieRole } from "./lavieModel";
import { lavieBaseUrl, lavieQueryKeys, withLavieWrite } from "./lavieQueries";
import { stopLavieSpeech } from "./lavieSpeechPlayer";
import type { LavieSpeechControl } from "./lavieVoiceContext";
import {
  insertDictation,
  lavieVoiceEnabled,
  liveVoiceMode,
  voiceAllowance,
  type LavieVoiceFailure,
} from "./lavieVoiceModel";
import {
  LavieDictationNotice,
  LavieVoiceRecorderBar,
} from "./LavieVoiceRecorderBar";
import { LavieVoiceDialogSlot } from "./LavieVoiceDialogSlot";
import { useLavieDictation } from "./useLavieDictation";

export interface LavieVoiceOptions {
  features: TenantCapabilities["features"] | undefined;
  tenantID: string;
  usage: LavieDailyUsage | undefined;
  examLocked: boolean;
  online: boolean;
  busyAnywhere: boolean;
  threadKey: string;
  threadID: string | undefined;
  mode: LavieMode;
  role: LavieRole | undefined;
  solveLocked: boolean;
  classID: string | null;
  classTitle: string;
  newChatClassID: string | null;
  setNewChatClientID: (id: string) => void;
  /** The chat's latest callbacks and draft (kept current by the chat). */
  bridge: RefObject<LavieVoiceBridge | null>;
}

/** What voice reads and calls back at event time, never while rendering. */
export interface LavieVoiceBridge {
  textarea: RefObject<HTMLTextAreaElement | null>;
  value: string;
  newChatClientID: string | null;
  /** Why "Full solution" is unavailable, if it is. */
  solveLockedReason: string | null;
  changeValue: (next: string) => void;
  focusComposer: () => void;
  announce: (text: string) => void;
  /** A `403 exam_locked`: the chat shows its lock banner until then. */
  onExamLocked: (until: number) => void;
  /** A `403 solve_disabled_by_class_policy`. */
  onSolveRefused: () => void;
}

interface LiveOpen {
  opener: HTMLElement | null;
  /** Fixed when the call opens (a new chat gets its client thread ID). */
  threadID?: string;
  clientThreadID?: string;
  classID?: string;
  solveLockedReason: string | null;
}

/**
 * LAVIE-05B: everything the chat needs for voice — 🎤 and 🎧 for the
 * composer, 🔊 for the answers, and the lazily loaded live voice dialog.
 * With `lavie_ai` or `lavie_voice` off (or the capabilities not loaded) it
 * returns nothing and no voice control is shown.
 */
export function useLavieVoice(options: LavieVoiceOptions) {
  const {
    bridge,
    busyAnywhere,
    classID,
    classTitle,
    examLocked,
    features,
    mode,
    newChatClassID,
    online,
    role,
    setNewChatClientID,
    solveLocked,
    tenantID,
    threadID,
    threadKey,
    usage,
  } = options;
  const { language, t } = useI18n();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const enabled = lavieVoiceEnabled(features);
  const allowance = voiceAllowance(usage);
  const [live, setLive] = useState<LiveOpen | null>(null);
  // Voice turned off: the live call (if any) goes away with it.
  if (!enabled && live) setLive(null);

  const refreshUsage = useCallback(() => {
    void queryClient.invalidateQueries({
      exact: true,
      queryKey: lavieQueryKeys.usage(tenantID),
    });
  }, [queryClient, tenantID]);

  const sideEffects = useCallback(
    (failure: LavieVoiceFailure) => {
      if (failure.kind === "exam_locked")
        bridge.current?.onExamLocked(
          Date.now() + (failure.retryAfterSeconds ?? 60) * 1000,
        );
      else if (failure.kind === "solve_disabled")
        bridge.current?.onSolveRefused();
      else if (failure.kind === "disabled")
        void invalidateTenantCapabilities(queryClient, tenantID);
      if (failure.kind === "quota" || failure.kind === "exam_locked")
        refreshUsage();
    },
    [bridge, queryClient, refreshUsage, tenantID],
  );

  const dictation = useLavieDictation({
    locale: language,
    onSettled: (failure) => {
      refreshUsage();
      if (failure) sideEffects(failure);
    },
    onStart: stopLavieSpeech,
    onText: (text) => {
      const current = bridge.current;
      if (!current) return;
      const box = current.textarea.current;
      const next = insertDictation(
        current.value,
        text,
        box?.selectionStart ?? null,
        box?.selectionEnd ?? null,
      );
      current.changeValue(next.value);
      current.focusComposer();
      // The caret goes after the dictated words once React has rendered.
      window.requestAnimationFrame(() => {
        const element = current.textarea.current;
        if (element && element.value === next.value)
          element.setSelectionRange(next.caret, next.caret);
      });
      current.announce(t("lavie.dictationInserted"));
    },
    tenantID,
  });

  // Another chat, voice turned off, or leaving: nothing keeps playing or
  // recording.
  const cancelDictation = dictation.cancel;
  useEffect(() => {
    stopLavieSpeech();
    cancelDictation();
  }, [cancelDictation, threadKey]);
  useEffect(() => {
    if (!enabled) {
      stopLavieSpeech();
      cancelDictation();
    }
  }, [cancelDictation, enabled]);
  useEffect(() => stopLavieSpeech, []);

  // No voice time left: count down to the daily reset, then ask again.
  const exhausted = allowance !== null && !allowance.canTalk;
  const resetSeconds = useCountdown(exhausted ? allowance.resetAt : null);
  const resetDue =
    exhausted && allowance.resetAt !== null && resetSeconds === 0;
  useEffect(() => {
    if (resetDue) refreshUsage();
  }, [refreshUsage, resetDue]);

  const quotaReason = (needed: "dictate" | "talk") => {
    if (!allowance) return t("lavie.voiceUsageLoading");
    const ok = needed === "dictate" ? allowance.canDictate : allowance.canTalk;
    if (ok) return null;
    return allowance.resetAt !== null && resetSeconds > 0
      ? t("lavie.voiceQuotaExhausted", { time: formatCountdown(resetSeconds) })
      : t("lavie.voiceQuotaExhaustedToday");
  };
  const dictateDisabledReason = examLocked
    ? t("lavie.voiceExamLocked")
    : !online
      ? t("lavie.offline")
      : quotaReason("dictate");
  const talkDisabledReason = examLocked
    ? t("lavie.voiceExamLocked")
    : !online
      ? t("lavie.offline")
      : busyAnywhere
        ? t("lavie.voiceBusy")
        : quotaReason("talk");

  const recording =
    dictation.state.phase === "starting" ||
    dictation.state.phase === "recording" ||
    dictation.state.phase === "transcribing";

  // An exam lock that starts while recording ends the recording.
  useEffect(() => {
    if (examLocked) cancelDictation();
  }, [cancelDictation, examLocked]);

  const openLive = (opener: HTMLElement | null) => {
    const current = bridge.current;
    if (!current) return;
    stopLavieSpeech();
    dictation.cancel();
    const { solveLockedReason } = current;
    let target: LiveOpen;
    if (threadID) {
      target = { opener, solveLockedReason, threadID };
    } else {
      const clientThreadID = current.newChatClientID ?? crypto.randomUUID();
      if (clientThreadID !== current.newChatClientID)
        setNewChatClientID(clientThreadID);
      target = {
        clientThreadID,
        opener,
        solveLockedReason,
        ...(newChatClassID ? { classID: newChatClassID } : {}),
      };
    }
    setLive(target);
  };

  const completed = (completion: LavieVoiceSessionCompletion) => {
    queryClient.setQueryData(lavieQueryKeys.usage(tenantID), completion.usage);
    void queryClient.invalidateQueries({
      queryKey: lavieQueryKeys.threadLists(tenantID),
    });
    const savedThread = completion.thread_id;
    if (savedThread) {
      void queryClient.invalidateQueries({
        queryKey: lavieQueryKeys.thread(tenantID, savedThread),
      });
    }
    const wasNew = !live?.threadID;
    setLive(null);
    if (completion.status === "completed" && completion.messages.length > 0)
      bridge.current?.announce(t("lavie.liveSavedAnnounce"));
    if (wasNew && savedThread) navigate(`${LAVIE_PATH}/${savedThread}`);
    else bridge.current?.focusComposer();
  };

  const composerVoice: LavieComposerVoice | null = enabled
    ? {
        dictateDisabledReason,
        notice: <LavieDictationNotice dictation={dictation} />,
        onDictate: () => {
          if (!dictateDisabledReason) dictation.start();
        },
        onEscape: () => {
          if (!recording) return false;
          dictation.cancel();
          bridge.current?.focusComposer();
          return true;
        },
        onTalk: (opener) => {
          if (!talkDisabledReason) openLive(opener);
        },
        panel: recording ? (
          <LavieVoiceRecorderBar
            dictation={dictation}
            onCancel={() => bridge.current?.focusComposer()}
          />
        ) : null,
        talkDisabledReason,
      }
    : null;

  const speechControl = useMemo<LavieSpeechControl | null>(
    () =>
      enabled
        ? {
            locale: language,
            synthesize: (messageID) => (text, speed, signal) =>
              withLavieWrite((csrfToken) =>
                synthesizeLavieSpeech(
                  tenantID,
                  { locale: language, message_id: messageID, speed, text },
                  csrfToken,
                  { baseUrl: lavieBaseUrl(), signal },
                ),
              ),
          }
        : null,
    [enabled, language, tenantID],
  );

  const dialog =
    enabled && live ? (
      <LavieVoiceDialogSlot
        classID={live.classID}
        classTitle={(live.threadID ? classID : live.classID) ? classTitle : ""}
        clientThreadID={live.clientThreadID}
        initialMode={liveVoiceMode(mode, role, solveLocked)}
        locale={language}
        onClose={() => {
          setLive(null);
        }}
        onCompleted={completed}
        onFailure={sideEffects}
        remainingSeconds={allowance?.remainingSeconds ?? 0}
        returnFocus={live.opener}
        solveLocked={solveLocked}
        solveLockedReason={live.solveLockedReason}
        tenantID={tenantID}
        threadID={live.threadID}
      />
    ) : null;

  return { composerVoice, dialog, speechControl };
}
