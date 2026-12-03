import type { LavieMessage } from "@tutorhub/api-client";
import {
  Menu,
  MenuContent,
  MenuLabel,
  MenuRadioGroup,
  MenuRadioItem,
  MenuTrigger,
} from "@tutorhub/ui";
import { LoaderCircle, Square, Volume2, X } from "lucide-react";
import { useSyncExternalStore } from "react";
import { useI18n, type TranslationKey } from "../../app/i18n";
import {
  LAVIE_SPEEDS,
  lavieSpeech,
  type LavieSpeechProblem,
  type LavieSpeed,
} from "./lavieSpeechPlayer";
import { useLavieSpeechControl } from "./lavieVoiceContext";

const problemKeys: Record<LavieSpeechProblem["kind"], TranslationKey> = {
  blocked: "lavie.speakBlocked",
  failed: "lavie.speakFailed",
  quota: "lavie.speakQuota",
  tts_unavailable: "lavie.speakUnavailable",
};

function speedLabel(speed: LavieSpeed, language: "vi" | "en") {
  return `${new Intl.NumberFormat(language === "vi" ? "vi-VN" : "en-US").format(speed)}×`;
}

/**
 * LAVIE-05B: 🔊 on a settled answer (complete or interrupted) — reads it
 * aloud, ↔ "Dừng đọc" while reading, with the reading speed beside it.
 * Only shown while `lavie_voice` is on (the chat provides the control).
 */
export function LavieSpeakButton({ message }: { message: LavieMessage }) {
  const { language, t } = useI18n();
  const control = useLavieSpeechControl();
  const player = lavieSpeech();
  const snapshot = useSyncExternalStore(
    player.subscribe,
    player.getSnapshot,
    player.getSnapshot,
  );
  if (
    !control ||
    (message.status !== "complete" && message.status !== "interrupted") ||
    !message.content.trim()
  )
    return null;
  const mine = snapshot.messageID === message.id;
  const active = mine && snapshot.status !== "idle";
  const loading = mine && snapshot.status === "loading";
  const problem =
    snapshot.problem?.messageID === message.id
      ? snapshot.problem.problem
      : null;
  const label = active ? t("lavie.speakStop") : t("lavie.speak");

  const toggle = () => {
    if (active) {
      player.stop();
      return;
    }
    void player.play({
      content: message.content,
      locale: control.locale,
      messageID: message.id,
      synthesize: control.synthesize(message.id),
    });
  };

  return (
    <>
      <button
        aria-label={label}
        aria-pressed={active}
        className="lavie-action lavie-speak"
        data-state={loading ? "loading" : active ? "playing" : undefined}
        data-tooltip={label}
        onClick={toggle}
        type="button"
      >
        {loading ? (
          <LoaderCircle aria-hidden="true" className="lavie-speak__spinner" />
        ) : active ? (
          <Square aria-hidden="true" className="lavie-speak__stop" />
        ) : (
          <Volume2 aria-hidden="true" />
        )}
      </button>
      {active && (
        <Menu modal={false}>
          <MenuTrigger asChild>
            <button
              aria-label={t("lavie.speakSpeed", {
                speed: speedLabel(snapshot.speed, language),
              })}
              className="lavie-pill lavie-speak__speed"
              type="button"
            >
              {speedLabel(snapshot.speed, language)}
            </button>
          </MenuTrigger>
          <MenuContent
            align="start"
            className="conversation-row-menu lavie-menu"
            side="top"
          >
            <MenuLabel>{t("lavie.speakSpeedTitle")}</MenuLabel>
            <MenuRadioGroup
              onValueChange={(value) => {
                const speed = LAVIE_SPEEDS.find(
                  (option) => String(option) === value,
                );
                if (speed !== undefined) player.setSpeed(speed);
              }}
              value={String(snapshot.speed)}
            >
              {LAVIE_SPEEDS.map((speed) => (
                <MenuRadioItem key={speed} value={String(speed)}>
                  {speedLabel(speed, language)}
                </MenuRadioItem>
              ))}
            </MenuRadioGroup>
          </MenuContent>
        </Menu>
      )}
      {problem && (
        <span className="lavie-speak__note" role="status">
          <span>
            {problem.kind === "blocked" && problem.message
              ? problem.message
              : t(problemKeys[problem.kind])}
          </span>
          <button
            aria-label={t("lavie.dismiss")}
            className="lavie-file__action"
            onClick={() => player.dismiss(message.id)}
            type="button"
          >
            <X aria-hidden="true" />
          </button>
        </span>
      )}
    </>
  );
}
