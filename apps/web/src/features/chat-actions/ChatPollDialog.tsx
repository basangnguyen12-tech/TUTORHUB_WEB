import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@tutorhub/ui";
import { Plus, X } from "lucide-react";
import { useId, useRef, useState, type FormEvent } from "react";
import { useI18n } from "../../app/i18n";
import {
  CHAT_POLL_MAX_OPTIONS,
  CHAT_POLL_MIN_OPTIONS,
  CHAT_POLL_OPTION_MAX,
  CHAT_POLL_QUESTION_MAX,
  validateChatPollDraft,
  type ChatPoll,
} from "./chatPoll";
import "./chatActions.css";

/**
 * MSG-ACTIONS-ZALO-01 (Zalo ref bd99ad5b): Create poll — a question with a
 * 0/200 counter, two to ten options, and two compact switches. "Create poll"
 * is enabled once the question and two distinct options are filled in.
 */
export function ChatPollDialog({
  describeError,
  onClose,
  onCreate,
  returnFocus,
}: {
  describeError: (error: unknown) => string;
  onClose: () => void;
  onCreate: (poll: ChatPoll, options: { pin: boolean }) => Promise<void>;
  /** Where focus goes when the dialog closes (it has no Radix trigger). */
  returnFocus?: () => void;
}) {
  const { t } = useI18n();
  const [question, setQuestion] = useState("");
  const [options, setOptions] = useState<string[]>(["", ""]);
  const [multiple, setMultiple] = useState(true);
  const [pin, setPin] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const optionInputs = useRef<(HTMLInputElement | null)[]>([]);
  const baseID = useId();
  const questionID = `${baseID}-question`;
  const counterID = `${baseID}-counter`;
  const hintID = `${baseID}-hint`;
  const result = validateChatPollDraft({ multiple, options, question });
  // A disabled "Create poll" explains itself only when the reason is not
  // visible at a glance: two options that read the same.
  const showOptionsHint = !result.ok && result.problem === "options-duplicate";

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

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending || !result.ok) return;
    setPending(true);
    setError(null);
    try {
      await onCreate(result.poll, { pin });
    } catch (reason) {
      setError(describeError(reason));
      setPending(false);
    }
  };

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
        onCloseAutoFocus={(event) => {
          if (returnFocus) {
            event.preventDefault();
            returnFocus();
          }
        }}
      >
        <DialogTitle>{t("chatActions.pollCreate")}</DialogTitle>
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
            <legend className="visually-hidden">
              {t("chatActions.pollSettings")}
            </legend>
            <label className="chat-poll-switch">
              <input
                checked={multiple}
                disabled={pending}
                onChange={(event) => setMultiple(event.target.checked)}
                role="switch"
                type="checkbox"
              />
              <span aria-hidden="true" className="chat-poll-switch__track" />
              <span>{t("chatActions.pollMultiple")}</span>
            </label>
            <label className="chat-poll-switch">
              <input
                checked={pin}
                disabled={pending}
                onChange={(event) => setPin(event.target.checked)}
                role="switch"
                type="checkbox"
              />
              <span aria-hidden="true" className="chat-poll-switch__track" />
              <span>{t("chatActions.pollPinToTop")}</span>
            </label>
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
              disabled={!result.ok}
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
