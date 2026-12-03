/**
 * LAVIE-03B: the `quiz` artifact, rendered natively (no iframe). The server
 * already accepted the JSON (`artifact_quiz.go`); this parser is just as
 * strict, so a version the server marked invalid never reaches the form.
 */
export type LavieQuizKind =
  "single_choice" | "multiple_choice" | "short_answer";

export interface LavieQuizOption {
  readonly id: string;
  readonly text: string;
}

export interface LavieQuizQuestion {
  readonly id: string;
  readonly kind: LavieQuizKind;
  readonly prompt: string;
  readonly explanation: string;
  readonly options: readonly LavieQuizOption[];
  /** Option IDs (choice questions). */
  readonly correct: readonly string[];
  /** Accepted texts (short answers). */
  readonly accepted: readonly string[];
}

export interface LavieQuiz {
  readonly title: string;
  readonly description: string;
  readonly questions: readonly LavieQuizQuestion[];
}

/** Selected option IDs, or the typed text of a short answer. */
export type LavieQuizAnswer = readonly string[] | string;

export const LAVIE_QUIZ_MAX_QUESTIONS = 30;

type JsonObject = Record<string, unknown>;

function isObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function onlyKeys(value: JsonObject, allowed: readonly string[]) {
  return Object.keys(value).every((key) => allowed.includes(key));
}

function filled(value: unknown): value is string {
  return (
    typeof value === "string" && value.trim() !== "" && !value.includes("\0")
  );
}

function optionalText(value: unknown): string | null {
  if (value === undefined) return "";
  return typeof value === "string" && !value.includes("\0") ? value : null;
}

function stringList(value: unknown): string[] | null {
  return Array.isArray(value) && value.every(filled) ? value : null;
}

function parseOption(value: unknown): LavieQuizOption | null {
  if (!isObject(value) || !onlyKeys(value, ["id", "text"])) return null;
  return filled(value.id) && filled(value.text)
    ? { id: value.id, text: value.text }
    : null;
}

function parseQuestion(value: unknown): LavieQuizQuestion | null {
  if (
    !isObject(value) ||
    !onlyKeys(value, [
      "id",
      "kind",
      "prompt",
      "options",
      "correct_option_ids",
      "accepted_answers",
      "explanation",
    ])
  )
    return null;
  const explanation = optionalText(value.explanation);
  if (!filled(value.id) || !filled(value.prompt) || explanation === null)
    return null;
  const base = { id: value.id, prompt: value.prompt, explanation };
  if (value.kind === "short_answer") {
    const accepted = stringList(value.accepted_answers);
    if (
      value.options !== undefined ||
      value.correct_option_ids !== undefined ||
      !accepted?.length
    )
      return null;
    return {
      ...base,
      kind: "short_answer",
      options: [],
      correct: [],
      accepted,
    };
  }
  if (value.kind !== "single_choice" && value.kind !== "multiple_choice")
    return null;
  if (value.accepted_answers !== undefined || !Array.isArray(value.options))
    return null;
  const options = value.options.map(parseOption);
  const correct = stringList(value.correct_option_ids);
  if (
    options.length < 2 ||
    options.length > 8 ||
    !correct?.length ||
    (value.kind === "single_choice" && correct.length !== 1)
  )
    return null;
  const ids = new Set<string>();
  const kept: LavieQuizOption[] = [];
  for (const option of options) {
    if (!option || ids.has(option.id)) return null;
    ids.add(option.id);
    kept.push(option);
  }
  const unique = new Set(correct);
  if (unique.size !== correct.length || correct.some((id) => !ids.has(id)))
    return null;
  return { ...base, kind: value.kind, options: kept, correct, accepted: [] };
}

/** The quiz, or `null` when the source does not follow the schema. */
export function parseLavieQuiz(source: string): LavieQuiz | null {
  let value: unknown;
  try {
    value = JSON.parse(source);
  } catch {
    return null;
  }
  if (
    !isObject(value) ||
    !onlyKeys(value, ["title", "description", "questions"])
  )
    return null;
  const description = optionalText(value.description);
  if (!filled(value.title) || description === null) return null;
  if (
    !Array.isArray(value.questions) ||
    value.questions.length < 1 ||
    value.questions.length > LAVIE_QUIZ_MAX_QUESTIONS
  )
    return null;
  const questions: LavieQuizQuestion[] = [];
  const seen = new Set<string>();
  for (const raw of value.questions) {
    const question = parseQuestion(raw);
    if (!question || seen.has(question.id)) return null;
    seen.add(question.id);
    questions.push(question);
  }
  return { title: value.title, description, questions };
}

/** Short answers compare after NFC, trimming and ignoring case. */
export function normalizeQuizText(text: string) {
  return text.normalize("NFC").trim().toLocaleLowerCase();
}

export function isQuizAnswerCorrect(
  question: LavieQuizQuestion,
  answer: LavieQuizAnswer | undefined,
): boolean {
  if (question.kind === "short_answer") {
    if (typeof answer !== "string") return false;
    const given = normalizeQuizText(answer);
    return (
      given !== "" &&
      question.accepted.some(
        (accepted) => normalizeQuizText(accepted) === given,
      )
    );
  }
  if (!Array.isArray(answer)) return false;
  const chosen = new Set(answer);
  return (
    chosen.size === question.correct.length &&
    question.correct.every((id) => chosen.has(id))
  );
}

export interface LavieQuizScore {
  readonly correct: number;
  readonly total: number;
  readonly results: Readonly<Record<string, boolean>>;
}

export function scoreLavieQuiz(
  quiz: LavieQuiz,
  answers: Readonly<Record<string, LavieQuizAnswer>>,
): LavieQuizScore {
  const results: Record<string, boolean> = {};
  let correct = 0;
  for (const question of quiz.questions) {
    const ok = isQuizAnswerCorrect(question, answers[question.id]);
    results[question.id] = ok;
    if (ok) correct += 1;
  }
  return { correct, total: quiz.questions.length, results };
}

/** The right answer(s) as text, for explanations and exports. */
export function quizAnswerText(question: LavieQuizQuestion) {
  if (question.kind === "short_answer") return question.accepted.join(" / ");
  return question.options
    .filter((option) => question.correct.includes(option.id))
    .map((option) => option.text)
    .join(", ");
}
