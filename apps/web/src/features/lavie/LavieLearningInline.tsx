import type { LavieMessage, LavieSkillExecution } from "@tutorhub/api-client";
import {
  CalendarDays,
  NotebookPen,
  Pin,
  School,
  type LucideIcon,
} from "lucide-react";
import { useI18n } from "../../app/i18n";
import { useLavieLearning } from "./lavieLearningContext";
import { skillViews, type LavieSkillIcon } from "./lavieLearningModel";

/**
 * LAVIE-07B: what an answer shows inline for FR-LAVIE-10 — which read-only
 * skills Lavie used, the notebook entries taken from a tutor turn, the
 * "save to notebook" action and the follow-up chips. LAVIE-UI-REDESIGN-01:
 * monochrome lucide icons replace the 📅 / 🏫 / 📌 / 📓 emoji; the text
 * labels stay, so screen readers read the same names.
 */

const skillIcons: Record<LavieSkillIcon, LucideIcon> = {
  schedule: CalendarDays,
  classes: School,
  board: Pin,
};

export function LavieSkillBadges({
  executions,
}: {
  executions: readonly LavieSkillExecution[] | undefined;
}) {
  const { t } = useI18n();
  const views = skillViews(executions);
  if (views.length === 0) return null;
  return (
    <ul aria-label={t("lavie.skillsLabel")} className="lavie-skills">
      {views.map((view, index) => {
        const Icon = skillIcons[view.icon];
        return (
          <li
            className="lavie-skills__item"
            data-status={view.status}
            key={`${view.label}-${index}`}
          >
            <Icon aria-hidden="true" className="lavie-skills__icon" />
            {t(view.label)}
            <span className="lavie-skills__count">
              {" · "}
              {view.status === "completed"
                ? t("lavie.skillCount", { count: view.count })
                : view.status === "denied"
                  ? t("lavie.skillDenied")
                  : t("lavie.skillFailed")}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

export function LavieLearningFooter({
  busy,
  message,
}: {
  busy: boolean;
  message: LavieMessage;
}) {
  const { t } = useI18n();
  const control = useLavieLearning();
  if (!control || message.status !== "complete") return null;
  const captured = message.captured_mistakes ?? [];
  const saved = control.saved.get(message.id);
  const entries = saved ? [...captured, saved] : captured;
  const canCapture = message.mode === "tutor" && entries.length === 0;
  const suggestions =
    control.followUpMessageID === message.id &&
    !busy &&
    control.lockedReason === null
      ? (message.follow_up_suggestions ?? []).slice(0, 3)
      : [];
  if (entries.length === 0 && !canCapture && suggestions.length === 0)
    return null;
  return (
    <div className="lavie-learning">
      {entries.map((entry) => (
        <button
          className="lavie-learning__saved"
          data-mistake-id={entry.id}
          key={entry.id}
          onClick={(event) =>
            control.openNotebook(entry.id, event.currentTarget)
          }
          type="button"
        >
          <NotebookPen aria-hidden="true" className="lavie-learning__icon" />
          {t("lavie.mistakeSavedStrip", { topic: entry.topic })}
        </button>
      ))}
      {canCapture && (
        <button
          aria-haspopup="dialog"
          className="lavie-pill lavie-learning__capture"
          onClick={(event) =>
            control.captureMistake(message.id, event.currentTarget)
          }
          type="button"
        >
          <NotebookPen aria-hidden="true" />
          {t("lavie.mistakeCapture")}
        </button>
      )}
      {suggestions.length > 0 && (
        <ul
          aria-label={t("lavie.followUpLabel")}
          className="lavie-learning__chips"
        >
          {suggestions.map((suggestion, index) => (
            <li key={`${index}-${suggestion}`}>
              <button
                className="lavie-pill lavie-learning__chip"
                onClick={() => control.followUp(suggestion)}
                type="button"
              >
                {suggestion}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
