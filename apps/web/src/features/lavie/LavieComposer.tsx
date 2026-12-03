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
  useState,
  type ChangeEvent,
  type ClipboardEvent,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { useI18n, type TranslationKey } from "../../app/i18n";
import {
  LavieAttachButton,
  type LavieAttachControl,
} from "./LavieAttachmentChips";
import { pastedFiles } from "./lavieAttachmentTray";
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
  /** LAVIE-02B: `+`, paste and drop of files; absent ⇒ text only. */
  attach?: LavieAttachControl | null;
  /** Chips of the files and quote going with the next question. */
  attachments?: ReactNode;
  /** Files are still being read or uploaded: sending waits. */
  filesBusy?: boolean;
  /** A ready file or a quote: the question may have no text. */
  hasSources?: boolean;
  busy: boolean;
  deep: LavieDeepAllowance | null;
  /** Why sending is blocked right now (offline, busy elsewhere…), if it is. */
  blockedReason?: string | null;
  /**
   * LAVIE-03B (02B follow-up): sending waits on what `notice` already says
   * (the 429 countdown). The field points at that notice instead of
   * repeating it in a second line.
   */
  blockedByNotice?: boolean;
  /** ID of the element in `notice` that explains the wait. */
  noticeID?: string;
  mode: LavieMode;
  notice?: ReactNode;
  onChange: (value: string) => void;
  onModeChange: (mode: LavieMode) => void;
  onSend: () => void;
  onStop: () => void;
  solveLocked: boolean;
  /** LAVIE-04B: why "Full solution" is unavailable (class, exam…). */
  solveLockedReason?: string | null;
  /** LAVIE-04B: extra composer tools (class documents) after `+`. */
  tools?: ReactNode;
  textareaRef: RefObject<HTMLTextAreaElement | null>;
  value: string;
  variant: "welcome" | "dock";
}

export function LavieComposer({
  attach = null,
  attachments,
  blockedReason,
  blockedByNotice = false,
  busy,
  filesBusy = false,
  hasSources = false,
  deep,
  mode,
  notice,
  noticeID,
  onChange,
  onModeChange,
  onSend,
  onStop,
  solveLocked,
  solveLockedReason = null,
  textareaRef,
  tools,
  value,
  variant,
}: LavieComposerProps) {
  const { language, t } = useI18n();
  const hintID = useId();
  const counterID = useId();
  const length = value.length;
  const tooLong = length > LAVIE_TEXT_LIMIT;
  const empty = value.trim().length === 0;
  const [explainAttach, setExplainAttach] = useState(false);
  const canSend =
    !busy &&
    (!empty || hasSources) &&
    !tooLong &&
    !blockedReason &&
    !blockedByNotice &&
    !filesBusy;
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

  // A picture pasted on its own becomes an attachment.
  const handlePaste = (event: ClipboardEvent<HTMLTextAreaElement>) => {
    if (!attach) return;
    const files = pastedFiles(event.clipboardData);
    if (files.length === 0) return;
    event.preventDefault();
    if (attach.disabledReason) setExplainAttach(true);
    else attach.onFiles(files);
  };

  const describedBy = [
    hintID,
    length >= LAVIE_COUNTER_FROM ? counterID : "",
    tooLong ? `${hintID}-long` : "",
    blockedReason ? `${hintID}-blocked` : "",
    blockedByNotice && noticeID ? noticeID : "",
    filesBusy ? `${hintID}-files` : "",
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
      {attach?.disabledReason && explainAttach && (
        <p className="lavie-composer__blocked" role="status">
          {attach.disabledReason}
        </p>
      )}
      <div
        className="lavie-composer__box"
        data-busy={busy ? "true" : undefined}
      >
        {attachments}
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
          onPaste={handlePaste}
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
                  {solveLockedReason ?? t("lavie.modeSolveLocked")}
                </p>
              )}
            </MenuContent>
          </Menu>
          {/* After the mode menu: Tab from the message keeps reaching the
              mode first (LAVIE-01), and the visual order matches. */}
          {attach && (
            <LavieAttachButton
              disabledReason={attach.disabledReason}
              onExplain={() => {
                setExplainAttach(true);
                attach.onExplain?.();
              }}
              onFiles={attach.onFiles}
            />
          )}
          {tools}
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
      {filesBusy && (
        <span className="visually-hidden" id={`${hintID}-files`}>
          {t("lavie.filesBusy")}
        </span>
      )}
    </div>
  );
}
