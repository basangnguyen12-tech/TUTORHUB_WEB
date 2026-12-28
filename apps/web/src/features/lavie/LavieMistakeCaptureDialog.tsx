import { useQueryClient } from "@tanstack/react-query";
import { createLavieMistake, type LavieMistake } from "@tutorhub/api-client";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@tutorhub/ui";
import { NotebookPen } from "lucide-react";
import { useId, useState, type FormEvent } from "react";
import { useI18n, type TranslationKey } from "../../app/i18n";
import { invalidateLavieMistakes } from "./lavieLearningQueries";
import {
  charCount,
  isLavieSubject,
  LAVIE_MISTAKE_TEXT_LIMIT,
  LAVIE_MISTAKE_TOPIC_LIMIT,
  LAVIE_SUBJECTS,
  learningErrorKind,
  mistakeDraftFrom,
  mistakeDraftProblems,
  subjectLabels,
  type LavieLearningErrorKind,
  type LavieMistakeDraft,
  type LavieMistakeField,
} from "./lavieLearningModel";
import { lavieBaseUrl, withLavieWrite } from "./lavieQueries";
import "./lavieLearning.css";

/**
 * LAVIE-07B (lazy chunk): "📓 Ghi vào Sổ lỗi sai" — a short form, drafted
 * from the tutor turn, that the student checks and finishes. The entry is
 * linked to the reply; the server screens every field.
 */

export interface LavieMistakeCaptureDialogProps {
  tenantID: string;
  threadID: string;
  messageID: string;
  question: string;
  answer: string;
  returnFocus: HTMLElement | null;
  onClose: () => void;
  onSaved: (mistake: LavieMistake) => void;
}

const errorLabels: Record<LavieLearningErrorKind, TranslationKey> = {
  version: "lavie.learningErrorVersion",
  limit: "lavie.learningErrorVersion",
  duplicate: "lavie.mistakeErrorDuplicate",
  blocked: "lavie.learningErrorBlocked",
  invalid: "lavie.learningErrorInvalid",
  forbidden: "lavie.learningErrorForbidden",
  missing: "lavie.learningErrorMissing",
  unavailable: "lavie.learningErrorUnavailable",
  network: "lavie.learningErrorNetwork",
};

const fieldLabels: Record<LavieMistakeField, TranslationKey> = {
  topic: "lavie.mistakeTopic",
  prompt_summary: "lavie.mistakePrompt",
  mistake_summary: "lavie.mistakeSummary",
  correction_hint: "lavie.mistakeHint",
};

const fieldLimits: Record<LavieMistakeField, number> = {
  topic: LAVIE_MISTAKE_TOPIC_LIMIT,
  prompt_summary: LAVIE_MISTAKE_TEXT_LIMIT,
  mistake_summary: LAVIE_MISTAKE_TEXT_LIMIT,
  correction_hint: LAVIE_MISTAKE_TEXT_LIMIT,
};

const fields: readonly LavieMistakeField[] = [
  "topic",
  "prompt_summary",
  "mistake_summary",
  "correction_hint",
];

export default function LavieMistakeCaptureDialog({
  answer,
  messageID,
  onClose,
  onSaved,
  question,
  returnFocus,
  tenantID,
  threadID,
}: LavieMistakeCaptureDialogProps) {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const formID = useId();
  const [draft, setDraft] = useState<LavieMistakeDraft>(() =>
    mistakeDraftFrom(question, answer),
  );
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<LavieLearningErrorKind | null>(null);
  const problems = mistakeDraftProblems(draft);

  const set = (field: keyof LavieMistakeDraft, value: string) =>
    setDraft((current) => ({ ...current, [field]: value }));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setTouched(true);
    if (problems.length > 0) {
      document.getElementById(`${formID}-${problems[0]}`)?.focus();
      return;
    }
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const saved = await withLavieWrite((csrf) =>
        createLavieMistake(
          tenantID,
          {
            correction_hint: draft.correction_hint.trim(),
            mistake_summary: draft.mistake_summary.trim(),
            prompt_summary: draft.prompt_summary.trim(),
            source_message_id: messageID,
            source_thread_id: threadID,
            subject: draft.subject,
            topic: draft.topic.trim(),
          },
          csrf,
          { baseUrl: lavieBaseUrl() },
        ),
      );
      void invalidateLavieMistakes(queryClient, tenantID);
      onSaved(saved);
      onClose();
    } catch (caught) {
      setError(learningErrorKind(caught));
      setBusy(false);
    }
  };

  return (
    <Dialog
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
      open
    >
      <DialogContent
        className="conversations-dialog lavie-dialog lavie-learning-dialog"
        closeLabel={t("lavie.learningClose")}
        icon={<NotebookPen />}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          if (returnFocus?.isConnected) returnFocus.focus();
        }}
      >
        <DialogTitle>{t("lavie.mistakeCaptureTitle")}</DialogTitle>
        <DialogDescription>{t("lavie.mistakeCaptureHint")}</DialogDescription>
        <form
          className="lavie-learning-dialog__body lavie-learning-dialog__content"
          noValidate
          onSubmit={(event) => void submit(event)}
        >
          <div className="lavie-learning-dialog__row">
            <label
              className="lavie-policy__label"
              htmlFor={`${formID}-subject`}
            >
              {t("lavie.subjectLabel")}
            </label>
            <select
              className="th-field__control lavie-learning-dialog__select"
              id={`${formID}-subject`}
              onChange={(event) => {
                const next = event.target.value;
                if (isLavieSubject(next))
                  setDraft((current) => ({ ...current, subject: next }));
              }}
              value={draft.subject}
            >
              {LAVIE_SUBJECTS.map((value) => (
                <option key={value} value={value}>
                  {t(subjectLabels[value])}
                </option>
              ))}
            </select>
          </div>
          {fields.map((field) => {
            const id = `${formID}-${field}`;
            const length = charCount(draft[field].trim());
            const limit = fieldLimits[field];
            const invalid = touched && problems.includes(field);
            const shared = {
              "aria-describedby": `${id}-count${invalid ? ` ${id}-error` : ""}`,
              "aria-invalid": invalid || undefined,
              id,
              required: true,
              value: draft[field],
            };
            return (
              <div className="lavie-learning-dialog__field" key={field}>
                <label className="lavie-policy__label" htmlFor={id}>
                  {t(fieldLabels[field])}
                </label>
                {field === "topic" ? (
                  <input
                    {...shared}
                    className="th-field__control lavie-learning-dialog__input"
                    onChange={(event) => set(field, event.target.value)}
                    type="text"
                  />
                ) : (
                  <textarea
                    {...shared}
                    className="th-field__control lavie-learning-dialog__textarea"
                    onChange={(event) => set(field, event.target.value)}
                    placeholder={
                      field === "mistake_summary"
                        ? t("lavie.mistakeSummaryPlaceholder")
                        : undefined
                    }
                    rows={3}
                  />
                )}
                <p className="lavie-policy__hint" id={`${id}-count`}>
                  <span data-over={length > limit}>
                    {length}/{limit}
                  </span>
                </p>
                {invalid && (
                  <p className="lavie-policy__error" id={`${id}-error`}>
                    {t("lavie.mistakeFieldInvalid", {
                      field: t(fieldLabels[field]),
                      limit,
                    })}
                  </p>
                )}
              </div>
            );
          })}
          {error && (
            <p className="lavie-policy__error" role="alert">
              {t(errorLabels[error])}
            </p>
          )}
          <div className="lavie-learning-dialog__actions">
            <Button
              disabled={busy}
              onClick={onClose}
              size="sm"
              variant="secondary"
            >
              {t("lavie.cancel")}
            </Button>
            <Button loading={busy} size="sm" type="submit">
              {t("lavie.mistakeCaptureSave")}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
