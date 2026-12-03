import {
  BookOpenCheck,
  CalendarCheck,
  ClipboardList,
  Compass,
  Lightbulb,
  ListChecks,
  MessageSquareHeart,
  Presentation,
  Sparkles,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import { useI18n, type TranslationKey } from "../../app/i18n";
import { dayPart, type LavieRole } from "./lavieModel";

interface Suggestion {
  icon: ReactNode;
  label: TranslationKey;
  prompt: TranslationKey;
}

const studentSuggestions: readonly Suggestion[] = [
  {
    icon: <Lightbulb aria-hidden="true" />,
    label: "lavie.chipStudentExplain",
    prompt: "lavie.chipStudentExplainPrompt",
  },
  {
    icon: <Compass aria-hidden="true" />,
    label: "lavie.chipStudentHint",
    prompt: "lavie.chipStudentHintPrompt",
  },
  {
    icon: <ListChecks aria-hidden="true" />,
    label: "lavie.chipStudentCheck",
    prompt: "lavie.chipStudentCheckPrompt",
  },
  {
    icon: <CalendarCheck aria-hidden="true" />,
    label: "lavie.chipStudentPlan",
    prompt: "lavie.chipStudentPlanPrompt",
  },
];

const teacherSuggestions: readonly Suggestion[] = [
  {
    icon: <Presentation aria-hidden="true" />,
    label: "lavie.chipTeacherOutline",
    prompt: "lavie.chipTeacherOutlinePrompt",
  },
  {
    icon: <ClipboardList aria-hidden="true" />,
    label: "lavie.chipTeacherQuiz",
    prompt: "lavie.chipTeacherQuizPrompt",
  },
  {
    icon: <BookOpenCheck aria-hidden="true" />,
    label: "lavie.chipTeacherExample",
    prompt: "lavie.chipTeacherExamplePrompt",
  },
  {
    icon: <MessageSquareHeart aria-hidden="true" />,
    label: "lavie.chipTeacherFeedback",
    prompt: "lavie.chipTeacherFeedbackPrompt",
  },
];

const greetings = {
  morning: "lavie.greetingMorning",
  afternoon: "lavie.greetingAfternoon",
  evening: "lavie.greetingEvening",
} as const satisfies Record<string, TranslationKey>;

const anonymousGreetings = {
  morning: "lavie.greetingMorningAnonymous",
  afternoon: "lavie.greetingAfternoonAnonymous",
  evening: "lavie.greetingEveningAnonymous",
} as const satisfies Record<string, TranslationKey>;

/**
 * Claude.ai-style start screen: a greeting by time of day with the user's
 * display name (rendered in the browser only), the composer in the middle and
 * four role-based starters.
 */
export function LavieWelcome({
  classPicker,
  composer,
  displayName,
  onSuggestion,
  role,
}: {
  /** LAVIE-04B: "Free chat" or one of the user's classes. */
  classPicker?: ReactNode;
  composer: ReactNode;
  displayName: string;
  onSuggestion: (prompt: string) => void;
  role: LavieRole | undefined;
}) {
  const { t } = useI18n();
  const [hour] = useState(() => new Date().getHours());
  const student = role !== "teacher" && role !== "org_admin";
  const suggestions = student ? studentSuggestions : teacherSuggestions;
  const name = displayName.trim();
  return (
    <div className="lavie-welcome">
      <div className="lavie-welcome__intro">
        <span aria-hidden="true" className="lavie-welcome__mark">
          <Sparkles />
        </span>
        <p className="lavie-welcome__greeting">
          {name
            ? t(greetings[dayPart(hour)], { name })
            : t(anonymousGreetings[dayPart(hour)])}
        </p>
        <p className="lavie-welcome__lead">
          {t(student ? "lavie.greetingStudent" : "lavie.greetingTeacher")}
        </p>
      </div>
      {classPicker}
      {composer}
      <ul
        aria-label={t("lavie.suggestionsLabel")}
        className="lavie-welcome__chips"
      >
        {suggestions.map((suggestion) => (
          <li key={suggestion.label}>
            <button
              className="lavie-chip"
              onClick={() => onSuggestion(t(suggestion.prompt))}
              type="button"
            >
              {suggestion.icon}
              <span>{t(suggestion.label)}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
