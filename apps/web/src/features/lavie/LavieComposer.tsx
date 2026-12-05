import type { LavieImageAspectRatio, LavieMode } from "@tutorhub/api-client";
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
  AudioLines,
  Brain,
  Check,
  ChevronDown,
  GraduationCap,
  ListChecks,
  Mic,
  Palette,
  Square,
  X,
} from "lucide-react";
import {
  useId,
  useLayoutEffect,
  useRef,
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
import { LAVIE_IMAGE_RATIOS } from "./lavieImageModel";
import {
  isComposingKey,
  LAVIE_COUNTER_FROM,
  LAVIE_TEXT_LIMIT,
  type LavieDeepAllowance,
} from "./lavieModel";

// LAVIE-UI-REDESIGN-01: one monochrome icon set (no amber bolt).
const modeIcons: Record<LavieMode, ReactNode> = {
  tutor: <GraduationCap aria-hidden="true" />,
  solve: <ListChecks aria-hidden="true" />,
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

/** LAVIE-05B: 🎤 dictation and 🎧 live voice (absent ⇒ voice is off). */
export interface LavieComposerVoice {
  /** The recording strip while dictating; it takes the toolbar's place. */
  panel: ReactNode | null;
  /** Microphone problems and dictation failures, above the box. */
  notice: ReactNode | null;
  /** Why 🎤 cannot start now (exam lock, no voice time left…). */
  dictateDisabledReason: string | null;
  /** Why 🎧 cannot start now. */
  talkDisabledReason: string | null;
  onDictate: () => void;
  onTalk: (opener: HTMLButtonElement) => void;
  /** Escape while dictating; true when it was handled (cancelled). */
  onEscape: () => boolean;
}

/** LAVIE-06B: 🎨 explicit picture generation (absent ⇒ off for the tenant). */
export interface LavieComposerImage {
  active: boolean;
  ratio: LavieImageAspectRatio;
  /** Pictures left today; null while the usage is unknown. */
  remaining: { count: number; limit: number } | null;
  /** Why 🎨 cannot be used now (exam lock, offline, none left…). */
  lockedReason: string | null;
  onToggle: (active: boolean) => void;
  onRatioChange: (ratio: LavieImageAspectRatio) => void;
}

const ratioLabels: Record<LavieImageAspectRatio, TranslationKey> = {
  "1:1": "lavie.imageRatioSquare",
  "16:9": "lavie.imageRatioLandscape",
  "9:16": "lavie.imageRatioPortrait",
};

/** The chip of an active 🎨 request: ratio radios, what is left, ✕. */
function ImageModeChip({
  image,
  lockedID,
}: {
  image: LavieComposerImage;
  lockedID: string;
}) {
  const { language, t } = useI18n();
  const radios = useRef<(HTMLButtonElement | null)[]>([]);
  const numbers = new Intl.NumberFormat(language === "vi" ? "vi-VN" : "en-US");
  const choose = (index: number) => {
    const count = LAVIE_IMAGE_RATIOS.length;
    const next = LAVIE_IMAGE_RATIOS[((index % count) + count) % count];
    if (!next) return;
    image.onRatioChange(next);
    radios.current[LAVIE_IMAGE_RATIOS.indexOf(next)]?.focus();
  };
  const current = LAVIE_IMAGE_RATIOS.indexOf(image.ratio);
  return (
    <div
      className="lavie-image-mode"
      data-locked={image.lockedReason ? "true" : undefined}
    >
      <span className="lavie-image-mode__chip">
        <Palette aria-hidden="true" className="lavie-image-mode__icon" />
        <span className="lavie-image-mode__label">
          {t("lavie.imageChip", { ratio: image.ratio })}
        </span>
        <button
          aria-label={t("lavie.imageOff")}
          className="lavie-image-mode__off"
          data-tooltip={t("lavie.imageOff")}
          onClick={() => image.onToggle(false)}
          type="button"
        >
          <X aria-hidden="true" />
        </button>
      </span>
      <span
        aria-label={t("lavie.imageRatioLabel")}
        className="lavie-image-mode__ratios"
        role="radiogroup"
      >
        {LAVIE_IMAGE_RATIOS.map((ratio, index) => (
          <button
            aria-checked={ratio === image.ratio}
            aria-label={`${ratio} · ${t(ratioLabels[ratio])}`}
            className="lavie-image-mode__ratio"
            data-ratio={ratio}
            key={ratio}
            onClick={() => image.onRatioChange(ratio)}
            onKeyDown={(event) => {
              if (event.key === "ArrowRight" || event.key === "ArrowDown") {
                event.preventDefault();
                choose(current + 1);
              } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
                event.preventDefault();
                choose(current - 1);
              } else if (event.key === "Home") {
                event.preventDefault();
                choose(0);
              } else if (event.key === "End") {
                event.preventDefault();
                choose(LAVIE_IMAGE_RATIOS.length - 1);
              }
            }}
            ref={(element) => {
              radios.current[index] = element;
            }}
            role="radio"
            tabIndex={ratio === image.ratio ? 0 : -1}
            type="button"
          >
            <span aria-hidden="true" className="lavie-image-mode__shape" />
            {ratio}
          </button>
        ))}
      </span>
      {image.remaining && (
        <span className="lavie-image-mode__remaining">
          {t("lavie.imageRemaining", {
            count: numbers.format(image.remaining.count),
            limit: numbers.format(image.remaining.limit),
          })}
        </span>
      )}
      {image.lockedReason && (
        <span className="lavie-image-mode__locked" id={lockedID}>
          {image.lockedReason}
        </span>
      )}
    </div>
  );
}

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
  /** LAVIE-05B: voice controls, only while `lavie_voice` is on. */
  voice?: LavieComposerVoice | null;
  /** LAVIE-06B: 🎨 picture generation, only while it is on. */
  image?: LavieComposerImage | null;
  /**
   * LAVIE-UI-REDESIGN-01: the context tray joined under the box (Claude's
   * "Project or folder", ChatGPT's "Choose project · Files"): the class of a
   * new chat and its documents.
   */
  context?: ReactNode;
}

export function LavieComposer({
  attach = null,
  attachments,
  blockedReason,
  blockedByNotice = false,
  busy,
  context = null,
  filesBusy = false,
  hasSources = false,
  deep,
  image = null,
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
  voice = null,
}: LavieComposerProps) {
  const { language, t } = useI18n();
  const hintID = useId();
  const counterID = useId();
  const length = value.length;
  const tooLong = length > LAVIE_TEXT_LIMIT;
  const empty = value.trim().length === 0;
  const [explainAttach, setExplainAttach] = useState(false);
  const [voiceExplain, setVoiceExplain] = useState<"dictate" | "talk" | null>(
    null,
  );
  const [imageExplain, setImageExplain] = useState(false);
  const imageActive = image?.active === true;
  const voiceReason =
    voiceExplain === "dictate"
      ? (voice?.dictateDisabledReason ?? null)
      : voiceExplain === "talk"
        ? (voice?.talkDisabledReason ?? null)
        : null;
  const canSend =
    !busy &&
    // LAVIE-06B: a picture needs a description, and 🎨 must be usable.
    (imageActive ? !empty && !image?.lockedReason : !empty || hasSources) &&
    !tooLong &&
    !blockedReason &&
    !blockedByNotice &&
    !filesBusy &&
    // LAVIE-05B: the question waits for the dictation to finish.
    !voice?.panel;
  const deepExhausted = deep !== null && deep.remaining === 0;
  const numbers = new Intl.NumberFormat(language === "vi" ? "vi-VN" : "en-US");

  // Grows with its content up to 40% of the viewport, then scrolls inside.
  useLayoutEffect(() => {
    const element = textareaRef.current;
    if (!element) return;
    if (!value) {
      element.style.height = "";
      element.style.overflowY = "hidden";
      return;
    }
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
    imageActive ? `${hintID}-image` : "",
    imageActive && image?.lockedReason ? `${hintID}-image-locked` : "",
    imageActive && empty ? `${hintID}-image-text` : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div
      className="lavie-composer"
      data-context={context ? "true" : undefined}
      data-variant={variant}
      onKeyDown={(event) => {
        if (event.key === "Escape" && voice?.onEscape()) event.preventDefault();
      }}
    >
      {notice}
      {voice?.notice}
      {voiceReason && (
        <p className="lavie-composer__blocked" role="status">
          {voiceReason}
        </p>
      )}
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
      {image?.lockedReason && imageExplain && !imageActive && (
        <p className="lavie-composer__blocked" role="status">
          {image.lockedReason}
        </p>
      )}
      <div
        className="lavie-composer__box"
        data-busy={busy ? "true" : undefined}
      >
        {attachments}
        {image && imageActive && (
          <ImageModeChip image={image} lockedID={`${hintID}-image-locked`} />
        )}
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
          placeholder={
            imageActive
              ? t("lavie.imagePlaceholder")
              : t("lavie.composerPlaceholder")
          }
          ref={textareaRef}
          rows={1}
          value={value}
        />
        {voice?.panel ? (
          <div className="lavie-composer__bar" data-recording="true">
            {voice.panel}
          </div>
        ) : (
          <div className="lavie-composer__bar">
            {/* LAVIE-UI-REDESIGN-01 (ChatGPT/Claude order): `+` and the
              tools on the left, mode, voice and send on the right; the DOM
              order is the visual (and Tab) order. */}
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
            {image && (
              <button
                aria-describedby={
                  !imageActive && image.lockedReason
                    ? `${hintID}-image-reason`
                    : undefined
                }
                aria-disabled={
                  !imageActive && image.lockedReason ? true : undefined
                }
                aria-label={t("lavie.imageToggleLabel")}
                aria-pressed={imageActive}
                className="lavie-composer__image"
                data-tooltip={image.lockedReason ?? t("lavie.imageToggleLabel")}
                onClick={() => {
                  // Turning 🎨 off is always allowed; on only when usable.
                  if (!imageActive && image.lockedReason) {
                    setImageExplain(true);
                    return;
                  }
                  setImageExplain(false);
                  image.onToggle(!imageActive);
                }}
                type="button"
              >
                <Palette aria-hidden="true" />
                <span>{t("lavie.imageToggle")}</span>
              </button>
            )}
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
            <Menu modal={false}>
              <MenuTrigger asChild>
                <button
                  aria-label={t("lavie.modeLabel", {
                    mode: t(modeLabels[mode]),
                  })}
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
                align="end"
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
                        <Check
                          aria-hidden="true"
                          className="lavie-menu__check"
                        />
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
            {voice && (
              <>
                <button
                  aria-describedby={
                    voice.dictateDisabledReason
                      ? `${hintID}-dictate-reason`
                      : undefined
                  }
                  aria-disabled={voice.dictateDisabledReason ? true : undefined}
                  aria-label={t("lavie.dictate")}
                  className="lavie-composer__voice"
                  data-tooltip={t("lavie.dictate")}
                  onClick={() => {
                    if (voice.dictateDisabledReason) setVoiceExplain("dictate");
                    else {
                      setVoiceExplain(null);
                      voice.onDictate();
                    }
                  }}
                  type="button"
                >
                  <Mic aria-hidden="true" />
                </button>
                <button
                  aria-describedby={
                    voice.talkDisabledReason
                      ? `${hintID}-talk-reason`
                      : undefined
                  }
                  aria-disabled={voice.talkDisabledReason ? true : undefined}
                  aria-haspopup="dialog"
                  aria-label={t("lavie.talk")}
                  className="lavie-composer__voice lavie-composer__voice--talk"
                  data-tooltip={t("lavie.talk")}
                  onClick={(event) => {
                    if (voice.talkDisabledReason) setVoiceExplain("talk");
                    else {
                      setVoiceExplain(null);
                      voice.onTalk(event.currentTarget);
                    }
                  }}
                  type="button"
                >
                  <AudioLines aria-hidden="true" />
                </button>
              </>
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
        )}
      </div>
      {context && <div className="lavie-composer__context">{context}</div>}
      {tooLong && (
        <p className="lavie-composer__error" id={`${hintID}-long`}>
          {t("lavie.tooLong", { limit: numbers.format(LAVIE_TEXT_LIMIT) })}
        </p>
      )}
      {/* The welcome screen shows the disclosure at the pane's bottom edge. */}
      {variant === "dock" && (
        <p className="lavie-composer__hint">{t("lavie.disclaimer")}</p>
      )}
      <span className="visually-hidden" id={hintID}>
        {t("lavie.composerHint")}
      </span>
      {filesBusy && (
        <span className="visually-hidden" id={`${hintID}-files`}>
          {t("lavie.filesBusy")}
        </span>
      )}
      {voice?.dictateDisabledReason && (
        <span className="visually-hidden" id={`${hintID}-dictate-reason`}>
          {voice.dictateDisabledReason}
        </span>
      )}
      {voice?.talkDisabledReason && (
        <span className="visually-hidden" id={`${hintID}-talk-reason`}>
          {voice.talkDisabledReason}
        </span>
      )}
      {image?.lockedReason && (
        <span className="visually-hidden" id={`${hintID}-image-reason`}>
          {image.lockedReason}
        </span>
      )}
      {imageActive && (
        <span className="visually-hidden" id={`${hintID}-image`}>
          {t("lavie.imageChip", { ratio: image?.ratio ?? "" })}
        </span>
      )}
      {imageActive && empty && (
        <span className="visually-hidden" id={`${hintID}-image-text`}>
          {t("lavie.imageNeedsText")}
        </span>
      )}
    </div>
  );
}
