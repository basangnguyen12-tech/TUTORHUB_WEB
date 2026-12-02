import type { LavieMode } from "@tutorhub/api-client";
import {
  Menu,
  MenuContent,
  MenuLabel,
  MenuRadioGroup,
  MenuRadioItem,
  MenuTrigger,
} from "@tutorhub/ui";
import {
  ArrowUp,
  Brain,
  ChevronDown,
  GraduationCap,
  Square,
  Zap,
} from "lucide-react";
import {
  useId,
  useLayoutEffect,
  type ChangeEvent,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { useI18n, type TranslationKey } from "../../app/i18n";
import {
  isComposingKey,
  LAVIE_COUNTER_FROM,
  LAVIE_TEXT_LIMIT,
  type LavieDeepAllowance,
} from "./lavieModel";

const modeIcons: Record<LavieMode, ReactNode> = {
  tutor: <GraduationCap aria-hidden="true" />,
  solve: <Zap aria-hidden="true" />,
  deep: <Brain aria-hidden="true" />,
};

const modeLabels: Record<LavieMode, TranslationKey> = {
  tutor: "lavie.modeTutor",
  solve: "lavie.modeSolve",
  deep: "lavie.modeDeep",
};

const modeDescriptions: Record<LavieMode, TranslationKey> = {
  tutor: "lavie.modeTutorDescription",
  solve: "lavie.modeSolveDescription",
  deep: "lavie.modeDeepDescription",
};

export interface LavieComposerProps {
  busy: boolean;
  deep: LavieDeepAllowance | null;
  /** Why sending is blocked right now (offline, countdown…), if it is. */
  blockedReason?: string | null;
  mode: LavieMode;
  notice?: ReactNode;
  onChange: (value: string) => void;
  onModeChange: (mode: LavieMode) => void;
  onSend: () => void;
  onStop: () => void;
  solveLocked: boolean;
  textareaRef: RefObject<HTMLTextAreaElement | null>;
  value: string;
  variant: "welcome" | "dock";
}

export function LavieComposer({
  blockedReason,
  busy,
  deep,
  mode,
  notice,
  onChange,
  onModeChange,
  onSend,
  onStop,
  solveLocked,
  textareaRef,
  value,
  variant,
}: LavieComposerProps) {
  const { language, t } = useI18n();
  const hintID = useId();
  const counterID = useId();
  const length = value.length;
  const tooLong = length > LAVIE_TEXT_LIMIT;
  const empty = value.trim().length === 0;
  const canSend = !busy && !empty && !tooLong && !blockedReason;
  const deepExhausted = deep !== null && deep.remaining === 0;
  const numbers = new Intl.NumberFormat(language === "vi" ? "vi-VN" : "en-US");

  // Grows with its content up to 40% of the viewport, then scrolls inside.
  useLayoutEffect(() => {
    const element = textareaRef.current;
    if (!element) return;
    element.style.height = "auto";
    const limit = window.innerHeight * 0.4;
    element.style.height = `${Math.min(element.scrollHeight, limit)}px`;
    element.style.overflowY = element.scrollHeight > limit ? "auto" : "hidden";
  }, [textareaRef, value]);

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== "Enter" || event.shiftKey || isComposingKey(event)) {
      return;
    }
    event.preventDefault();
    if (canSend) onSend();
  };

  const describedBy = [
    hintID,
    length >= LAVIE_COUNTER_FROM ? counterID : "",
    tooLong ? `${hintID}-long` : "",
    blockedReason ? `${hintID}-blocked` : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div className="lavie-composer" data-variant={variant}>
      {notice}
      {blockedReason && (
        <p className="lavie-composer__blocked" id={`${hintID}-blocked`}>
          {blockedReason}
        </p>
      )}
      <div
        className="lavie-composer__box"
        data-busy={busy ? "true" : undefined}
      >
        <label className="visually-hidden" htmlFor={`${hintID}-input`}>
          {t("lavie.composerLabel")}
        </label>
        <textarea
          aria-describedby={describedBy}
          aria-invalid={tooLong || undefined}
          className="lavie-composer__input"
          id={`${hintID}-input`}
          onChange={(event: ChangeEvent<HTMLTextAreaElement>) =>
            onChange(event.target.value)
          }
          onKeyDown={handleKeyDown}
          placeholder={t("lavie.composerPlaceholder")}
          ref={textareaRef}
          rows={1}
          value={value}
        />
        <div className="lavie-composer__bar">
          <Menu modal={false}>
            <MenuTrigger asChild>
              <button
                aria-label={t("lavie.modeLabel", { mode: t(modeLabels[mode]) })}
                className="lavie-composer__mode"
                data-mode={mode}
                type="button"
              >
                {modeIcons[mode]}
                <span>{t(modeLabels[mode])}</span>
                <ChevronDown
                  aria-hidden="true"
                  className="lavie-composer__chevron"
                />
              </button>
            </MenuTrigger>
            <MenuContent
              align="start"
              className="conversation-row-menu lavie-menu lavie-mode-menu"
              side="top"
            >
              <MenuLabel>{t("lavie.modeMenuTitle")}</MenuLabel>
              <MenuRadioGroup
                onValueChange={(next) => {
                  if (next === "tutor" || next === "solve" || next === "deep")
                    onModeChange(next);
                }}
                value={mode}
              >
                {(["tutor", "solve", "deep"] as const)
                  .filter((option) => option !== "solve" || !solveLocked)
                  .map((option) => (
                    <MenuRadioItem
                      disabled={option === "deep" && deepExhausted}
                      key={option}
                      value={option}
                    >
                      <span className="lavie-mode-option">
                        <span className="lavie-mode-option__title">
                          {modeIcons[option]}
                          {t(modeLabels[option])}
                        </span>
                        <span className="lavie-mode-option__description">
                          {option === "deep" && deepExhausted
                            ? t("lavie.modeDeepExhausted")
                            : t(modeDescriptions[option])}
                        </span>
                        {option === "deep" && deep && !deepExhausted && (
                          <span className="lavie-mode-option__meta">
                            {t("lavie.modeDeepRemaining", {
                              count: deep.remaining,
                              limit: deep.limit,
                            })}
                          </span>
                        )}
                      </span>
                    </MenuRadioItem>
                  ))}
              </MenuRadioGroup>
              {solveLocked && (
                <p className="lavie-mode-menu__note">
                  {t("lavie.modeSolveLocked")}
                </p>
              )}
            </MenuContent>
          </Menu>
          <span className="lavie-composer__spacer" />
          {length >= LAVIE_COUNTER_FROM && (
            <span
              className="lavie-composer__counter"
              data-over={tooLong ? "true" : undefined}
              id={counterID}
            >
              {t("lavie.characterCount", {
                count: numbers.format(length),
                limit: numbers.format(LAVIE_TEXT_LIMIT),
              })}
            </span>
          )}
          {busy ? (
            <button
              aria-label={t("lavie.stop")}
              className="lavie-composer__send lavie-composer__send--stop"
              onClick={onStop}
              type="button"
            >
              <Square aria-hidden="true" />
            </button>
          ) : (
            <button
              aria-label={t("lavie.send")}
              className="lavie-composer__send"
              disabled={!canSend}
              onClick={onSend}
              type="button"
            >
              <ArrowUp aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
      {tooLong && (
        <p className="lavie-composer__error" id={`${hintID}-long`}>
          {t("lavie.tooLong", { limit: numbers.format(LAVIE_TEXT_LIMIT) })}
        </p>
      )}
      <p className="lavie-composer__hint">{t("lavie.disclaimer")}</p>
      <span className="visually-hidden" id={hintID}>
        {t("lavie.composerHint")}
      </span>
    </div>
  );
}
