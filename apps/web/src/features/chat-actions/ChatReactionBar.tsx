import { ThumbsUp, X } from "lucide-react";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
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
/** Zalo mobile: press and hold the reaction button to pick another one. */
const LONG_PRESS_MS = 450;

function badgeEmojis(summary: ChatReactionSummary) {
  return summary.keys.slice(0, 3).map(chatReactionEmoji).join("");
}

/**
 * MSG-REACT-ZALO-02 (Zalo PC): the round button on the bubble's bottom-right
 * edge sends one more of the viewer's last reaction on every click (👍 until
 * they react) and then shows that emoji. Hovering it (or Arrow Up, or a long
 * press on touch) opens the six-reaction bar, whose ✕ takes the viewer's
 * reactions back. The badge beside it sums every tap and opens "who reacted".
 *
 * MSG-SYNC-02: without `canReact` (archived class, closed room, inactive
 * direct peer) only the badge stays, still opening "who reacted".
 */
export function ChatReactionBar({
  align,
  canReact = true,
  onClear,
  onReact,
  onShowDetails,
  summary,
}: {
  /** "end" for own (right-aligned) bubbles. */
  align: "start" | "end";
  /** viewer_access.can_react_messages; false hides the trigger and bar. */
  canReact?: boolean;
  onClear: () => void;
  onReact: (key: ChatReactionKey) => void;
  onShowDetails: (trigger: HTMLButtonElement) => void;
  summary: ChatReactionSummary;
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [pops, setPops] = useState(0);
  const trigger = useRef<HTMLButtonElement>(null);
  const picker = useRef<HTMLDivElement>(null);
  const timer = useRef<number | null>(null);
  const pressTimer = useRef<number | null>(null);
  const suppressClick = useRef(false);
  const focusPicker = useRef(false);
  const pickerID = useId();
  const hintID = useId();

  const clearTimer = () => {
    if (timer.current !== null) {
      window.clearTimeout(timer.current);
      timer.current = null;
    }
  };
  const clearPress = () => {
    if (pressTimer.current !== null) {
      window.clearTimeout(pressTimer.current);
      pressTimer.current = null;
    }
  };
  const schedule = (next: boolean, delay: number) => {
    clearTimer();
    timer.current = window.setTimeout(() => {
      timer.current = null;
      setOpen(next);
    }, delay);
  };
  useEffect(
    () => () => {
      clearTimer();
      clearPress();
    },
    [],
  );

  useEffect(() => {
    if (!open) return undefined;
    if (focusPicker.current) {
      focusPicker.current = false;
      const quick = picker.current?.querySelector<HTMLButtonElement>(
        `button[data-reaction="${summary.quick}"]`,
      );
      (quick ?? picker.current?.querySelector("button"))?.focus();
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
  }, [open, summary.quick]);

  const openPicker = () => {
    clearTimer();
    focusPicker.current = true;
    setOpen(true);
  };

  const close = (returnFocus: boolean) => {
    clearTimer();
    setOpen(false);
    if (returnFocus) trigger.current?.focus();
  };

  const send = (key: ChatReactionKey) => {
    onReact(key);
    setPops((count) => count + 1);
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

  const onTriggerPointerDown = (
    event: ReactPointerEvent<HTMLButtonElement>,
  ) => {
    // A long press that ended without a click must not eat the next tap.
    suppressClick.current = false;
    if (event.pointerType === "mouse") return;
    clearPress();
    pressTimer.current = window.setTimeout(() => {
      pressTimer.current = null;
      suppressClick.current = true;
      openPicker();
    }, LONG_PRESS_MS);
  };

  const emojis = badgeEmojis(summary);
  const quickLabel = t(chatReactionLabelKeys[summary.quick]);
  const mineByKey = new Map(
    summary.mine?.counts.map((item) => [item.key, item.count]) ?? [],
  );

  if (!canReact) {
    if (summary.total === 0) return null;
    return (
      <div
        className="conversation-reactions"
        data-align={align}
        data-has-reactions="true"
        data-readonly="true"
      >
        <button
          aria-haspopup="dialog"
          aria-label={t("chatActions.reactionSummaryOpen", {
            count: summary.total,
            emojis,
          })}
          className="conversation-reaction-summary"
          onClick={(event) => onShowDetails(event.currentTarget)}
          type="button"
        >
          <span aria-hidden="true" className="conversation-reaction-emoji">
            {emojis}
          </span>
          <span aria-hidden="true">{summary.total}</span>
        </button>
      </div>
    );
  }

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
                className="conversation-reaction-picker__option"
                data-mine={mineByKey.has(reaction.key) ? "true" : undefined}
                data-reaction={reaction.key}
                key={reaction.key}
                onClick={() => {
                  send(reaction.key);
                  close(true);
                }}
                title={label}
                type="button"
              >
                <span aria-hidden="true">{reaction.emoji}</span>
              </button>
            );
          })}
          {summary.reacted && (
            <button
              aria-label={t("chatActions.reactionRemove")}
              className="conversation-reaction-picker__remove"
              onClick={() => {
                onClear();
                close(true);
              }}
              title={t("chatActions.reactionRemove")}
              type="button"
            >
              <X aria-hidden="true" />
            </button>
          )}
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
            aria-haspopup="dialog"
            aria-label={t("chatActions.reactionSummaryOpen", {
              count: summary.total,
              emojis,
            })}
            className="conversation-reaction-summary"
            onClick={(event) => onShowDetails(event.currentTarget)}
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
          aria-describedby={hintID}
          aria-expanded={open}
          aria-keyshortcuts="ArrowUp"
          aria-label={t("chatActions.reactQuick", { reaction: quickLabel })}
          className="conversation-reaction-trigger"
          data-reacted={summary.reacted ? "true" : undefined}
          onClick={() => {
            if (suppressClick.current) {
              suppressClick.current = false;
              return;
            }
            send(summary.quick);
          }}
          onContextMenu={(event) => {
            // A long press on touch opens the bar, not the system menu.
            if (pressTimer.current !== null || suppressClick.current) {
              event.preventDefault();
            }
          }}
          onKeyDown={(event) => {
            if (event.key === "ArrowUp" && !open) {
              event.preventDefault();
              openPicker();
            } else if (event.key === "Escape" && open) {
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
          onPointerCancel={clearPress}
          onPointerDown={onTriggerPointerDown}
          onPointerLeave={clearPress}
          onPointerUp={clearPress}
          ref={trigger}
          title={quickLabel}
          type="button"
        >
          {summary.reacted ? (
            <span
              aria-hidden="true"
              className="conversation-reaction-emoji"
              data-pop={pops > 0 ? "true" : undefined}
              key={pops}
            >
              {chatReactionEmoji(summary.quick)}
            </span>
          ) : (
            // Zalo's outline thumb until the viewer has reacted.
            <ThumbsUp aria-hidden="true" />
          )}
        </button>
        <span className="visually-hidden" id={hintID}>
          {t("chatActions.reactHint")}
        </span>
      </div>
    </>
  );
}

/**
 * The reaction badge without controls, while the row is being selected
 * (Zalo keeps it visible in "Select messages").
 */
export function ChatReactionBadge({
  summary,
}: {
  summary: ChatReactionSummary;
}) {
  const { t } = useI18n();
  if (summary.total === 0) return null;
  const emojis = badgeEmojis(summary);
  return (
    <div
      className="conversation-reactions"
      data-has-reactions="true"
      data-readonly="true"
    >
      <span className="conversation-reaction-summary">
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
