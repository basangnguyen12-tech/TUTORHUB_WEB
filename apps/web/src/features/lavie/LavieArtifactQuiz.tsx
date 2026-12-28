import { Check, RotateCcw, X } from "lucide-react";
import { useId, useState, type FormEvent } from "react";
import { useI18n } from "../../app/i18n";
import {
  quizAnswerText,
  scoreLavieQuiz,
  type LavieQuiz,
  type LavieQuizAnswer,
  type LavieQuizQuestion,
  type LavieQuizScore,
} from "./lavieQuiz";

/**
 * LAVIE-03B: a quiz artifact as a native form (no iframe, no HTML from the
 * model): radio buttons, check boxes or a text field per question, then
 * "Kiểm tra đáp án" shows the score, the right answers and explanations.
 */
export function LavieArtifactQuiz({
  announce,
  quiz,
}: {
  announce: (text: string) => void;
  quiz: LavieQuiz;
}) {
  const { t } = useI18n();
  const formID = useId();
  const [answers, setAnswers] = useState<Record<string, LavieQuizAnswer>>({});
  const [score, setScore] = useState<LavieQuizScore | null>(null);

  const setAnswer = (id: string, answer: LavieQuizAnswer) =>
    setAnswers((current) => ({ ...current, [id]: answer }));

  const check = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const next = scoreLavieQuiz(quiz, answers);
    setScore(next);
    announce(
      t("lavie.quizScore", { correct: next.correct, total: next.total }),
    );
  };
  const reset = () => {
    setAnswers({});
    setScore(null);
  };

  return (
    <form
      aria-labelledby={`${formID}-title`}
      className="lavie-quiz"
      onSubmit={check}
    >
      <h3 className="lavie-quiz__title" id={`${formID}-title`}>
        {quiz.title}
      </h3>
      {quiz.description.trim() && (
        <p className="lavie-quiz__description">{quiz.description}</p>
      )}
      <ol className="lavie-quiz__questions">
        {quiz.questions.map((question, index) => (
          <li key={question.id}>
            <QuizQuestion
              answer={answers[question.id]}
              index={index}
              locked={score !== null}
              name={`${formID}-${index}`}
              onAnswer={(answer) => setAnswer(question.id, answer)}
              question={question}
              result={score ? (score.results[question.id] ?? false) : null}
            />
          </li>
        ))}
      </ol>
      <div className="lavie-quiz__actions">
        {score === null ? (
          <button className="lavie-pill lavie-pill--primary" type="submit">
            <Check aria-hidden="true" />
            {t("lavie.quizCheck")}
          </button>
        ) : (
          <button className="lavie-pill" onClick={reset} type="button">
            <RotateCcw aria-hidden="true" />
            {t("lavie.quizReset")}
          </button>
        )}
        <p aria-live="polite" className="lavie-quiz__score">
          {score
            ? t("lavie.quizScore", {
                correct: score.correct,
                total: score.total,
              })
            : ""}
        </p>
      </div>
    </form>
  );
}

function QuizQuestion({
  answer,
  index,
  locked,
  name,
  onAnswer,
  question,
  result,
}: {
  answer: LavieQuizAnswer | undefined;
  index: number;
  locked: boolean;
  name: string;
  onAnswer: (answer: LavieQuizAnswer) => void;
  question: LavieQuizQuestion;
  result: boolean | null;
}) {
  const { t } = useI18n();
  const chosen = Array.isArray(answer) ? answer : [];
  const toggle = (id: string, on: boolean) => {
    if (question.kind === "single_choice") onAnswer([id]);
    else
      onAnswer(
        on
          ? [...chosen.filter((item) => item !== id), id]
          : chosen.filter((item) => item !== id),
      );
  };
  return (
    <fieldset
      className="lavie-quiz__question"
      data-result={result === null ? undefined : result ? "correct" : "wrong"}
      disabled={locked}
    >
      <legend className="lavie-quiz__prompt">
        <span className="lavie-quiz__number">{index + 1}.</span>{" "}
        {question.prompt}
      </legend>
      {question.kind === "multiple_choice" && (
        <p className="lavie-quiz__hint">{t("lavie.quizMultipleHint")}</p>
      )}
      {question.kind === "short_answer" ? (
        <label className="lavie-quiz__short">
          <span className="visually-hidden">{t("lavie.quizYourAnswer")}</span>
          <input
            autoComplete="off"
            className="th-field__control"
            onChange={(event) => onAnswer(event.target.value)}
            placeholder={t("lavie.quizYourAnswer")}
            type="text"
            value={typeof answer === "string" ? answer : ""}
          />
        </label>
      ) : (
        <div className="lavie-quiz__options">
          {question.options.map((option) => (
            <label className="lavie-quiz__option" key={option.id}>
              <input
                checked={chosen.includes(option.id)}
                name={name}
                onChange={(event) => toggle(option.id, event.target.checked)}
                type={question.kind === "single_choice" ? "radio" : "checkbox"}
                value={option.id}
              />
              <span>{option.text}</span>
            </label>
          ))}
        </div>
      )}
      {result !== null && (
        <div className="lavie-quiz__feedback">
          <p className="lavie-quiz__verdict">
            {result ? <Check aria-hidden="true" /> : <X aria-hidden="true" />}
            {result ? t("lavie.quizCorrect") : t("lavie.quizWrong")}
            {!result && (
              <span>
                {" "}
                {t("lavie.quizAnswer", { answer: quizAnswerText(question) })}
              </span>
            )}
          </p>
          {question.explanation.trim() && (
            <p className="lavie-quiz__explanation">{question.explanation}</p>
          )}
        </div>
      )}
    </fieldset>
  );
}
