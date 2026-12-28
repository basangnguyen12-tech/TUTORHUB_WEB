import { APIRequestError, type PollEmbedInput } from "@tutorhub/api-client";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@tutorhub/ui";
import { BarChart3, Plus, Settings, X } from "lucide-react";
import { useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useI18n, type TranslationKey } from "../../app/i18n";
import {
  buildChatPollEmbed,
  CHAT_POLL_DEADLINE_MAX_MS,
  CHAT_POLL_DEADLINE_PRESETS,
  CHAT_POLL_MAX_OPTIONS,
  CHAT_POLL_MIN_OPTIONS,
  CHAT_POLL_OPTION_MAX,
  CHAT_POLL_QUESTION_MAX,
  chatPollDeadlineProblem,
  parseDateTimeLocalValue,
  toDateTimeLocalValue,
  validateChatPollDraft,
  type ChatPollDeadlinePreset,
} from "./chatPoll";
import "./chatActions.css";

type DeadlineChoice = ChatPollDeadlinePreset | "custom";

const presetLabels: Record<ChatPollDeadlinePreset, TranslationKey> = {
  "15m": "chatActions.pollDeadline15m",
  "1h": "chatActions.pollDeadline1h",
  "1d": "chatActions.pollDeadline1d",
  "7d": "chatActions.pollDeadline7d",
};

const deadlineProblemKeys = {
  invalid: "chatActions.pollDeadlineInvalid",
  "too-late": "chatActions.pollDeadlineTooLate",
  "too-soon": "chatActions.pollDeadlineTooSoon",
} as const satisfies Record<string, TranslationKey>;

/** MSG-SYNC-03: what a failed create says; the form always stays filled. */
function chatPollCreateErrorKey(error: unknown): TranslationKey | null {
  if (!(error instanceof APIRequestError)) return null;
  switch (error.problem?.code) {
    case "conversation_pin_limit_reached":
      return "chatActions.pollPinLimit";
    case "pin_forbidden":
      return "chatActions.pollPinForbidden";
    case "poll_forbidden":
      return "chatActions.pollCreateForbidden";
    default:
      return null;
  }
}

/**
 * MSG-SYNC-05B (D6 follow-up): what "Recreate poll" fills in — the question,
 * the options and the settings of an existing poll. The deadline and "pin
 * to top" always start off, so the creator picks them again on purpose.
 */
export interface ChatPollInitialDraft {
  readonly allowMemberOptions?: boolean;
  readonly allowMultiple: boolean;
  readonly hideResultsUntilVoted?: boolean;
  readonly hideVoters?: boolean;
  readonly options: readonly string[];
  readonly question: string;
}

/** The option rows of a draft: at most ten, never fewer than two. */
function draftOptions(draft: ChatPollInitialDraft | undefined): string[] {
  const options = (draft?.options ?? []).slice(0, CHAT_POLL_MAX_OPTIONS);
  while (options.length < CHAT_POLL_MIN_OPTIONS) options.push("");
  return options;
}

/**
 * MSG-ACTIONS-ZALO-01 (Zalo ref bd99ad5b) + MSG-SYNC-03 (ADR-0048 v2 D2–D8):
 * Create poll — a question with a 0/200 counter, two to ten options, and the
 * Zalo "⚙️ Thiết lập" block: multiple answers (on), hide voters (off, so
 * voters are public by default), hide results until voting, members may add
 * options (off), a deadline, and "pin to top" for members who may pin.
 * MSG-SYNC-05B: with `initialDraft` it recreates an existing poll as a new
 * one with zero votes.
 */
export function ChatPollDialog({
  canPin,
  describeError,
  initialDraft,
  onClose,
  onCreate,
  returnFocus,
}: {
  /** viewer_access.can_pin_messages: shows "Pin to the top of the chat". */
  canPin: boolean;
  describeError: (error: unknown) => string;
  /** MSG-SYNC-05B: "Recreate poll" pre-fills the form from this draft. */
  initialDraft?: ChatPollInitialDraft;
  onClose: () => void;
  onCreate: (embed: PollEmbedInput) => Promise<void>;
  /** Where focus goes when the dialog closes (it has no Radix trigger). */
  returnFocus?: () => void;
}) {
  const { t } = useI18n();
  const [question, setQuestion] = useState(initialDraft?.question ?? "");
  const [options, setOptions] = useState<string[]>(() =>
    draftOptions(initialDraft),
  );
  const [multiple, setMultiple] = useState(initialDraft?.allowMultiple ?? true);
  const [hideVoters, setHideVoters] = useState(
    initialDraft?.hideVoters ?? false,
  );
  const [hideResults, setHideResults] = useState(
    initialDraft?.hideResultsUntilVoted ?? false,
  );
  const [memberOptions, setMemberOptions] = useState(
    initialDraft?.allowMemberOptions ?? false,
  );
  const [deadlineOn, setDeadlineOn] = useState(false);
  const [deadlineChoice, setDeadlineChoice] = useState<DeadlineChoice>("1d");
  const [customDeadline, setCustomDeadline] = useState("");
  const [pin, setPin] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The clock the custom-deadline bounds and hint are drawn against; the
  // submit re-checks against the time it is pressed.
  const [openedAt] = useState(() => Date.now());
  // A retry of the same draft re-sends the same deadline, so the server's
  // idempotent replay recognizes it.
  const frozenDeadline = useRef<{ choice: string; closesAt: string } | null>(
    null,
  );
  const optionInputs = useRef<(HTMLInputElement | null)[]>([]);
  const baseID = useId();
  const questionID = `${baseID}-question`;
  const counterID = `${baseID}-counter`;
  const hintID = `${baseID}-hint`;
  const settingsID = `${baseID}-settings`;
  const anonymousNoteID = `${baseID}-anonymous-note`;
  const deadlineID = `${baseID}-deadline`;
  const customID = `${baseID}-custom`;
  const customHintID = `${baseID}-custom-hint`;
  const result = validateChatPollDraft({ multiple, options, question });
  // A disabled "Create poll" explains itself only when the reason is not
  // visible at a glance: two options that read the same.
  const showOptionsHint = !result.ok && result.problem === "options-duplicate";
  const customProblem =
    deadlineOn && deadlineChoice === "custom"
      ? chatPollDeadlineProblem(
          parseDateTimeLocalValue(customDeadline),
          openedAt,
        )
      : null;
  const ready = result.ok && customProblem === null;

  const setOption = (index: number, value: string) => {
    setOptions((current) =>
      current.map((item, position) => (position === index ? value : item)),
    );
    setError(null);
  };

  const addOption = () => {
    if (options.length >= CHAT_POLL_MAX_OPTIONS) return;
    const index = options.length;
    setOptions((current) => [...current, ""]);
    window.requestAnimationFrame(() => optionInputs.current[index]?.focus());
  };

  const removeOption = (index: number) => {
    setOptions((current) =>
      current.filter((_, position) => position !== index),
    );
    window.requestAnimationFrame(() =>
      optionInputs.current[Math.max(0, index - 1)]?.focus(),
    );
  };

  /** The ISO deadline to send, or a problem that keeps the form open. */
  const resolveDeadline = (
    now: number,
  ): { closesAt?: string; problem?: string } => {
    if (!deadlineOn) return {};
    const choiceKey =
      deadlineChoice === "custom" ? `custom:${customDeadline}` : deadlineChoice;
    const frozen = frozenDeadline.current;
    if (
      frozen?.choice === choiceKey &&
      chatPollDeadlineProblem(Date.parse(frozen.closesAt), now) === null
    ) {
      return { closesAt: frozen.closesAt };
    }
    let target: number;
    if (deadlineChoice === "custom") {
      target = parseDateTimeLocalValue(customDeadline);
      const problem = chatPollDeadlineProblem(target, now);
      if (problem) return { problem: t(deadlineProblemKeys[problem]) };
    } else {
      const preset = CHAT_POLL_DEADLINE_PRESETS.find(
        (item) => item.id === deadlineChoice,
      );
      target = now + (preset?.ms ?? 0);
    }
    const closesAt = new Date(target).toISOString();
    frozenDeadline.current = { choice: choiceKey, closesAt };
    return { closesAt };
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending || !result.ok) return;
    const deadline = resolveDeadline(Date.now());
    if (deadline.problem) {
      setError(deadline.problem);
      return;
    }
    setPending(true);
    setError(null);
    try {
      await onCreate(
        buildChatPollEmbed(result.poll, {
          allowMemberOptions: memberOptions,
          allowMultiple: multiple,
          closesAt: deadline.closesAt,
          hideResultsUntilVoted: hideResults,
          hideVoters,
          pinOnCreate: canPin && pin,
        }),
      );
    } catch (reason) {
      const key = chatPollCreateErrorKey(reason);
      setError(key ? t(key) : describeError(reason));
      setPending(false);
    }
  };

  const toggle = (
    label: string,
    checked: boolean,
    onChange: (checked: boolean) => void,
    extra?: { describedBy?: string; controls?: string; note?: ReactNode },
  ) => (
    <div className="chat-poll-setting">
      <label className="chat-poll-switch">
        <input
          aria-controls={extra?.controls}
          aria-describedby={extra?.describedBy}
          checked={checked}
          disabled={pending}
          onChange={(event) => {
            onChange(event.target.checked);
            setError(null);
          }}
          role="switch"
          type="checkbox"
        />
        <span aria-hidden="true" className="chat-poll-switch__track" />
        <span>{label}</span>
      </label>
      {extra?.note}
    </div>
  );

  return (
    <Dialog
      onOpenChange={(open) => {
        if (!open && !pending) onClose();
      }}
      open
    >
      <DialogContent
        className="conversations-dialog chat-poll-dialog"
        closeLabel={t("conversations.screenshotClose")}
        icon={<BarChart3 />}
        onCloseAutoFocus={(event) => {
          if (returnFocus) {
            event.preventDefault();
            returnFocus();
          }
        }}
      >
        <DialogTitle>
          {t(
            initialDraft
              ? "chatActions.pollRecreateTitle"
              : "chatActions.pollCreate",
          )}
        </DialogTitle>
        <DialogDescription className="visually-hidden">
          {t("chatActions.pollDialogDescription")}
        </DialogDescription>
        <form className="chat-poll-dialog__form" noValidate onSubmit={submit}>
          <label className="chat-poll-dialog__label" htmlFor={questionID}>
            {t("chatActions.pollQuestion")}
          </label>
          <div className="chat-poll-dialog__question">
            <textarea
              aria-describedby={counterID}
              autoFocus
              className="th-field__control"
              disabled={pending}
              id={questionID}
              maxLength={CHAT_POLL_QUESTION_MAX}
              onChange={(event) => {
                setQuestion(event.target.value);
                setError(null);
              }}
              placeholder={t("chatActions.pollQuestionPlaceholder")}
              rows={3}
              value={question}
            />
            <span
              aria-label={t("chatActions.pollCounter", {
                count: [...question].length,
                max: CHAT_POLL_QUESTION_MAX,
              })}
              className="chat-poll-dialog__counter"
              id={counterID}
              role="note"
            >
              {[...question].length}/{CHAT_POLL_QUESTION_MAX}
            </span>
          </div>
          <fieldset className="chat-poll-dialog__options">
            <legend className="chat-poll-dialog__label">
              {t("chatActions.pollOptions")}
            </legend>
            {options.map((option, index) => {
              const label = t("chatActions.pollOption", { index: index + 1 });
              return (
                <div className="chat-poll-dialog__option" key={index}>
                  <input
                    aria-describedby={showOptionsHint ? hintID : undefined}
                    aria-label={label}
                    className="th-field__control"
                    disabled={pending}
                    maxLength={CHAT_POLL_OPTION_MAX}
                    onChange={(event) => setOption(index, event.target.value)}
                    placeholder={label}
                    ref={(element) => {
                      optionInputs.current[index] = element;
                    }}
                    type="text"
                    value={option}
                  />
                  {index >= CHAT_POLL_MIN_OPTIONS && (
                    <button
                      aria-label={t("chatActions.pollRemoveOption", {
                        index: index + 1,
                      })}
                      className="chat-poll-dialog__remove"
                      disabled={pending}
                      onClick={() => removeOption(index)}
                      type="button"
                    >
                      <X aria-hidden="true" />
                    </button>
                  )}
                </div>
              );
            })}
            {options.length < CHAT_POLL_MAX_OPTIONS && (
              <button
                className="chat-poll-dialog__add"
                disabled={pending}
                onClick={addOption}
                type="button"
              >
                <Plus aria-hidden="true" />
                {t("chatActions.pollAddOption")}
              </button>
            )}
            {showOptionsHint && (
              <p className="chat-poll-dialog__hint" id={hintID}>
                {t("chatActions.pollOptionsRequired")}
              </p>
            )}
          </fieldset>
          <fieldset className="chat-poll-dialog__settings">
            <legend className="chat-poll-dialog__legend" id={settingsID}>
              <Settings aria-hidden="true" />
              {t("chatActions.pollSettings")}
            </legend>
            {toggle(t("chatActions.pollMultiple"), multiple, setMultiple)}
            {toggle(
              t("chatActions.pollHideVoters"),
              hideVoters,
              setHideVoters,
              {
                describedBy: hideVoters ? anonymousNoteID : undefined,
                note: hideVoters ? (
                  <p className="chat-poll-setting__note" id={anonymousNoteID}>
                    {t("chatActions.pollHideVotersNote")}
                  </p>
                ) : null,
              },
            )}
            {toggle(
              t("chatActions.pollHideResults"),
              hideResults,
              setHideResults,
            )}
            {toggle(
              t("chatActions.pollAllowMemberOptions"),
              memberOptions,
              setMemberOptions,
            )}
            {toggle(t("chatActions.pollDeadline"), deadlineOn, setDeadlineOn, {
              controls: deadlineOn ? deadlineID : undefined,
              note: deadlineOn ? (
                <fieldset className="chat-poll-deadline" id={deadlineID}>
                  <legend className="visually-hidden">
                    {t("chatActions.pollDeadlineChoices")}
                  </legend>
                  <div className="chat-poll-deadline__choices">
                    {[
                      ...CHAT_POLL_DEADLINE_PRESETS.map((item) => item.id),
                      "custom" as const,
                    ].map((choice) => (
                      <label
                        className="chat-poll-deadline__choice"
                        key={choice}
                      >
                        <input
                          checked={deadlineChoice === choice}
                          disabled={pending}
                          name={`${baseID}-deadline-choice`}
                          onChange={() => {
                            setDeadlineChoice(choice);
                            setError(null);
                          }}
                          type="radio"
                          value={choice}
                        />
                        <span>
                          {t(
                            choice === "custom"
                              ? "chatActions.pollDeadlineCustom"
                              : presetLabels[choice],
                          )}
                        </span>
                      </label>
                    ))}
                  </div>
                  {deadlineChoice === "custom" && (
                    <div className="chat-poll-deadline__custom">
                      <label htmlFor={customID}>
                        {t("chatActions.pollDeadlineCustomLabel")}
                      </label>
                      <input
                        aria-describedby={customHintID}
                        aria-invalid={
                          customDeadline !== "" && customProblem !== null
                            ? true
                            : undefined
                        }
                        className="th-field__control"
                        disabled={pending}
                        id={customID}
                        max={toDateTimeLocalValue(
                          openedAt + CHAT_POLL_DEADLINE_MAX_MS,
                        )}
                        min={toDateTimeLocalValue(openedAt + 6 * 60 * 1000)}
                        onChange={(event) => {
                          setCustomDeadline(event.target.value);
                          setError(null);
                        }}
                        type="datetime-local"
                        value={customDeadline}
                      />
                      <p
                        className="chat-poll-setting__note"
                        data-tone={
                          customDeadline !== "" && customProblem
                            ? "danger"
                            : undefined
                        }
                        id={customHintID}
                      >
                        {customDeadline !== "" && customProblem
                          ? t(deadlineProblemKeys[customProblem])
                          : t("chatActions.pollDeadlineRange")}
                      </p>
                    </div>
                  )}
                </fieldset>
              ) : null,
            })}
            {canPin && toggle(t("chatActions.pollPinToTop"), pin, setPin)}
          </fieldset>
          {error && (
            <p className="conversations-page__form-error" role="alert">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button disabled={pending} onClick={onClose} variant="secondary">
              {t("chatActions.pollCancel")}
            </Button>
            <Button
              disabled={!ready}
              loading={pending}
              loadingLabel={t("chatActions.pollSubmitting")}
              type="submit"
            >
              {t("chatActions.pollCreate")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
