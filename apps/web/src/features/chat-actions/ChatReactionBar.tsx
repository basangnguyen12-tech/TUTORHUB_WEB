import { ThumbsUp } from "lucide-react";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { useI18n } from "../../app/i18n";
import {
  CHAT_REACTIONS,
  chatReactionEmoji,
  chatReactionLabelKeys,
  type ChatReactionKey,
  type ChatReactionSummary,
} from "./chatReactions";
import "./chatActions.css";

const OPEN_DELAY_MS = 250;
const CLOSE_DELAY_MS = 300;

/**
 * MSG-ACTIONS-ZALO-01 (Zalo ref cc684e97 / c2ba7152): a round 👍 button on the
 * bubble's bottom-right edge opens a floating bar of six reactions on hover,
 * click or Enter; the badge beside it sums the reactions and toggles the
 * viewer's own one. The picker sits next to the reactions box so it can be
 * anchored to the bubble edge (`align`).
 */
export function ChatReactionBar({
  align,
  onReact,
  summary,
}: {
  /** "end" for own (right-aligned) bubbles. */
  align: "start" | "end";
  onReact: (key: ChatReactionKey) => void;
  summary: ChatReactionSummary;
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const picker = useRef<HTMLDivElement>(null);
  const timer = useRef<number | null>(null);
  const focusPicker = useRef(false);
  const pickerID = useId();

  const clearTimer = () => {
    if (timer.current !== null) {
      window.clearTimeout(timer.current);
      timer.current = null;
    }
  };
  const schedule = (next: boolean, delay: number) => {
    clearTimer();
    timer.current = window.setTimeout(() => {
      timer.current = null;
      setOpen(next);
    }, delay);
  };
  useEffect(() => clearTimer, []);

  useEffect(() => {
    if (!open) return undefined;
    if (focusPicker.current) {
      focusPicker.current = false;
      const buttons = picker.current?.querySelectorAll("button");
      const selected = picker.current?.querySelector<HTMLButtonElement>(
        'button[aria-pressed="true"]',
      );
      (selected ?? buttons?.[0])?.focus();
    }
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (
        target instanceof Node &&
        !picker.current?.contains(target) &&
        !trigger.current?.contains(target)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  const close = (returnFocus: boolean) => {
    clearTimer();
    setOpen(false);
    if (returnFocus) trigger.current?.focus();
  };

  const choose = (key: ChatReactionKey) => {
    onReact(key);
    close(true);
  };

  const onPickerKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      close(true);
      return;
    }
    const buttons = [
      ...(picker.current?.querySelectorAll<HTMLButtonElement>("button") ?? []),
    ];
    const index = buttons.findIndex(
      (button) => button === document.activeElement,
    );
    let next = -1;
    if (event.key === "ArrowRight") next = (index + 1) % buttons.length;
    if (event.key === "ArrowLeft") {
      next = (index - 1 + buttons.length) % buttons.length;
    }
    if (event.key === "Home") next = 0;
    if (event.key === "End") next = buttons.length - 1;
    if (next >= 0) {
      event.preventDefault();
      buttons[next]?.focus();
    }
  };

  const emojis = summary.keys.slice(0, 3).map(chatReactionEmoji).join("");
  const quickKey = summary.mine ?? summary.keys[0] ?? "like";

  return (
    <>
      {open && (
        <div
          aria-label={t("chatActions.reactionPicker")}
          className="conversation-reaction-picker"
          data-align={align}
          id={pickerID}
          onKeyDown={onPickerKeyDown}
          onMouseEnter={clearTimer}
          onMouseLeave={() => schedule(false, CLOSE_DELAY_MS)}
          ref={picker}
          role="group"
        >
          {CHAT_REACTIONS.map((reaction) => {
            const label = t(chatReactionLabelKeys[reaction.key]);
            return (
              <button
                aria-label={label}
                aria-pressed={summary.mine === reaction.key}
                className="conversation-reaction-picker__option"
                key={reaction.key}
                onClick={() => choose(reaction.key)}
                title={label}
                type="button"
              >
                <span aria-hidden="true">{reaction.emoji}</span>
              </button>
            );
          })}
        </div>
      )}
      <div
        className="conversation-reactions"
        data-align={align}
        data-has-reactions={summary.total > 0 ? "true" : undefined}
        data-open={open ? "true" : undefined}
      >
        {summary.total > 0 && (
          <button
            aria-label={
              summary.mine
                ? t("chatActions.reactionSummaryMine", {
                    count: summary.total,
                    emojis,
                  })
                : t("chatActions.reactionSummaryAdd", {
                    count: summary.total,
                    emojis,
                    reaction: t(chatReactionLabelKeys[quickKey]),
                  })
            }
            className="conversation-reaction-summary"
            data-reacted={summary.mine ? "true" : undefined}
            onClick={() => onReact(quickKey)}
            type="button"
          >
            <span aria-hidden="true" className="conversation-reaction-emoji">
              {emojis}
            </span>
            <span aria-hidden="true">{summary.total}</span>
          </button>
        )}
        <button
          aria-controls={open ? pickerID : undefined}
          aria-expanded={open}
          aria-label={t("chatActions.react")}
          className="conversation-reaction-trigger"
          data-reacted={summary.mine ? "true" : undefined}
          onClick={() => {
            clearTimer();
            if (open) {
              setOpen(false);
            } else {
              focusPicker.current = true;
              setOpen(true);
            }
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape" && open) {
              event.preventDefault();
              event.stopPropagation();
              close(false);
            }
          }}
          onMouseEnter={() => {
            if (!open) schedule(true, OPEN_DELAY_MS);
            else clearTimer();
          }}
          onMouseLeave={() => schedule(false, CLOSE_DELAY_MS)}
          ref={trigger}
          type="button"
        >
          {/* Zalo keeps the outline thumb; the badge shows what was sent. */}
          <ThumbsUp aria-hidden="true" />
        </button>
      </div>
    </>
  );
}

/**
 * The reaction badge without controls, while the row is being edited or
 * selected (Zalo keeps it visible in "Select messages").
 */
export function ChatReactionBadge({
  summary,
}: {
  summary: ChatReactionSummary;
}) {
  const { t } = useI18n();
  if (summary.total === 0) return null;
  const emojis = summary.keys.slice(0, 3).map(chatReactionEmoji).join("");
  return (
    <div
      className="conversation-reactions"
      data-has-reactions="true"
      data-readonly="true"
    >
      <span
        className="conversation-reaction-summary"
        data-reacted={summary.mine ? "true" : undefined}
      >
        <span aria-hidden="true" className="conversation-reaction-emoji">
          {emojis}
        </span>
        <span aria-hidden="true">{summary.total}</span>
        <span className="visually-hidden">
          {t("chatActions.reactionCount", {
            count: summary.total,
            emojis,
          })}
        </span>
      </span>
    </div>
  );
}
