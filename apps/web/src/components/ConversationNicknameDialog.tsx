import type { Conversation } from "@tutorhub/api-client";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@tutorhub/ui";
import { Pencil, X } from "lucide-react";
import { useId, useRef, useState, type FormEvent } from "react";
import {
  NICKNAME_MAX_LENGTH,
  nicknameChange,
  nicknameErrorKey,
  nicknameLength,
} from "../app/conversationNickname";
import { useI18n } from "../app/i18n";
import { ConversationAvatar } from "./ConversationAvatar";

/**
 * MSG-NICKNAME-01: "Đặt biệt danh" — the same dialog shell as the composer
 * card dialogs (contact card, instant class). The field starts with the
 * current nickname, or the member's own name, selected; saving a blank value
 * or the member's own name removes the nickname. The server validates again.
 */
export function ConversationNicknameDialog({
  conversation,
  onClose,
  onSave,
}: {
  conversation: Conversation;
  onClose: () => void;
  /** Resolves once saved; rejects with the API error. */
  onSave: (nickname: string | null) => Promise<void>;
}) {
  const { t } = useI18n();
  const [value, setValue] = useState(
    () => conversation.viewer_nickname ?? conversation.title,
  );
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement | null>(null);
  const inputID = useId();
  const hintID = useId();
  const errorID = useId();
  const length = nicknameLength(value);
  const tooLong = length > NICKNAME_MAX_LENGTH;

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending) return;
    if (tooLong) {
      input.current?.focus();
      return;
    }
    const change = nicknameChange(value, conversation);
    if (change === undefined) {
      onClose();
      return;
    }
    setPending(true);
    setError(null);
    try {
      await onSave(change);
    } catch (reason) {
      setError(t(nicknameErrorKey(reason)));
      setPending(false);
    }
  };

  const describedBy = [hintID, tooLong || error ? errorID : null]
    .filter(Boolean)
    .join(" ");

  return (
    <Dialog
      onOpenChange={(open) => {
        if (!open && !pending) onClose();
      }}
      open
    >
      <DialogContent
        className="conversations-dialog composer-card-dialog conversation-nickname-dialog"
        closeLabel={t("conversationInfo.nicknameClose")}
        icon={<Pencil />}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          input.current?.focus();
          input.current?.select();
        }}
      >
        <DialogTitle>{t("conversationInfo.nicknameDialogTitle")}</DialogTitle>
        <DialogDescription>
          {t("conversationInfo.nicknameDialogDescription")}
        </DialogDescription>
        <form
          className="composer-card-dialog__form"
          noValidate
          onSubmit={submit}
        >
          <div className="conversation-nickname-dialog__person">
            <ConversationAvatar conversation={conversation} />
            <span className="conversation-nickname-dialog__person-text">
              <strong>{conversation.title}</strong>
              <span>{t("conversationInfo.nicknameOriginalLabel")}</span>
            </span>
          </div>
          <label className="composer-card-dialog__label" htmlFor={inputID}>
            {t("conversationInfo.nicknameLabel")}
          </label>
          <div className="composer-card-dialog__field">
            <input
              aria-describedby={describedBy}
              aria-invalid={tooLong || undefined}
              autoComplete="off"
              disabled={pending}
              id={inputID}
              onChange={(event) => {
                setValue(event.target.value);
                setError(null);
              }}
              placeholder={t("conversationInfo.nicknamePlaceholder")}
              ref={input}
              type="text"
              value={value}
            />
            {value && !pending && (
              <button
                aria-label={t("conversationInfo.nicknameClear")}
                className="conversation-composer__chip-close"
                onClick={() => {
                  setValue("");
                  setError(null);
                  input.current?.focus();
                }}
                type="button"
              >
                <X aria-hidden="true" />
              </button>
            )}
          </div>
          <div className="conversation-nickname-dialog__meta">
            <span id={hintID}>{t("conversationInfo.nicknameHint")}</span>
            <span
              aria-hidden="true"
              className="conversation-nickname-dialog__count"
              data-over={tooLong || undefined}
            >
              {t("conversationInfo.nicknameCount", {
                count: length,
                max: NICKNAME_MAX_LENGTH,
              })}
            </span>
          </div>
          {(tooLong || error) && (
            <p
              className="conversations-page__form-error"
              id={errorID}
              role="alert"
            >
              {tooLong
                ? t("conversationInfo.nicknameTooLong", {
                    max: NICKNAME_MAX_LENGTH,
                  })
                : error}
            </p>
          )}
          <DialogFooter>
            <Button disabled={pending} onClick={onClose} variant="secondary">
              {t("conversationInfo.nicknameCancel")}
            </Button>
            <Button
              loading={pending}
              loadingLabel={t("conversationInfo.nicknameSaving")}
              type="submit"
            >
              {t("conversationInfo.nicknameSave")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
