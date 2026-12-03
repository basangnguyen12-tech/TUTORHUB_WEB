import { describe, expect, it } from "vitest";
import {
  isQuizAnswerCorrect,
  LAVIE_QUIZ_MAX_QUESTIONS,
  normalizeQuizText,
  parseLavieQuiz,
  quizAnswerText,
  scoreLavieQuiz,
} from "./lavieQuiz";

const quizSource = {
  title: "Phương trình bậc hai",
  description: "Ôn tập nhanh",
  questions: [
    {
      id: "q1",
      kind: "single_choice",
      prompt: "Nghiệm dương của x² = 4?",
      options: [
        { id: "a", text: "1" },
        { id: "b", text: "2" },
        { id: "c", text: "4" },
      ],
      correct_option_ids: ["b"],
      explanation: "√4 = 2.",
    },
    {
      id: "q2",
      kind: "multiple_choice",
      prompt: "Số nào là nghiệm của x² = 9?",
      options: [
        { id: "a", text: "-3" },
        { id: "b", text: "0" },
        { id: "c", text: "3" },
      ],
      correct_option_ids: ["a", "c"],
    },
    {
      id: "q3",
      kind: "short_answer",
      prompt: "Tên của Δ trong công thức nghiệm?",
      accepted_answers: ["Biệt thức", "delta"],
      explanation: "Δ = b² − 4ac.",
    },
  ],
};

const source = (value: unknown = quizSource) => JSON.stringify(value);

describe("parseLavieQuiz", () => {
  it("reads the three question kinds", () => {
    const quiz = parseLavieQuiz(source());
    expect(quiz?.title).toBe("Phương trình bậc hai");
    expect(quiz?.questions.map((question) => question.kind)).toEqual([
      "single_choice",
      "multiple_choice",
      "short_answer",
    ]);
    expect(quiz?.questions[1]?.explanation).toBe("");
    expect(quiz?.questions[2]?.accepted).toEqual(["Biệt thức", "delta"]);
  });

  it("is as strict as the server validator", () => {
    const question = quizSource.questions[0]!;
    const broken: unknown[] = [
      "{not json",
      [],
      { ...quizSource, extra: true },
      { ...quizSource, title: " " },
      { ...quizSource, questions: [] },
      {
        ...quizSource,
        questions: Array.from(
          { length: LAVIE_QUIZ_MAX_QUESTIONS + 1 },
          (_, index) => ({ ...question, id: `q${index}` }),
        ),
      },
      // Duplicate question IDs.
      { ...quizSource, questions: [question, question] },
      // Single choice with two correct options.
      {
        ...quizSource,
        questions: [{ ...question, correct_option_ids: ["a", "b"] }],
      },
      // A correct ID that is not an option.
      {
        ...quizSource,
        questions: [{ ...question, correct_option_ids: ["z"] }],
      },
      // One option only.
      {
        ...quizSource,
        questions: [{ ...question, options: [{ id: "a", text: "1" }] }],
      },
      // Duplicate option IDs.
      {
        ...quizSource,
        questions: [
          {
            ...question,
            options: [
              { id: "a", text: "1" },
              { id: "a", text: "2" },
            ],
            correct_option_ids: ["a"],
          },
        ],
      },
      // Short answers carry no options and need accepted answers.
      {
        ...quizSource,
        questions: [{ ...quizSource.questions[2], options: [] }],
      },
      {
        ...quizSource,
        questions: [{ ...quizSource.questions[2], accepted_answers: [] }],
      },
      // Unknown key and unknown kind.
      { ...quizSource, questions: [{ ...question, hint: "x" }] },
      { ...quizSource, questions: [{ ...question, kind: "matching" }] },
    ];
    for (const value of broken) {
      expect(
        parseLavieQuiz(typeof value === "string" ? value : source(value)),
        JSON.stringify(value).slice(0, 80),
      ).toBeNull();
    }
  });
});

describe("grading", () => {
  const quiz = parseLavieQuiz(source())!;
  const [single, multiple, short] = quiz.questions as [
    (typeof quiz.questions)[number],
    (typeof quiz.questions)[number],
    (typeof quiz.questions)[number],
  ];

  it("needs exactly the correct options", () => {
    expect(isQuizAnswerCorrect(single, ["b"])).toBe(true);
    expect(isQuizAnswerCorrect(single, ["a"])).toBe(false);
    expect(isQuizAnswerCorrect(single, undefined)).toBe(false);
    expect(isQuizAnswerCorrect(multiple, ["c", "a"])).toBe(true);
    expect(isQuizAnswerCorrect(multiple, ["a"])).toBe(false);
    expect(isQuizAnswerCorrect(multiple, ["a", "b", "c"])).toBe(false);
  });

  it("compares short answers after NFC, trimming and ignoring case", () => {
    // "Biệt thức" typed with combining marks (NFD) and extra spaces.
    const typed = `  ${"BIỆT THỨC".normalize("NFD")}  `;
    expect(normalizeQuizText(typed)).toBe("biệt thức");
    expect(isQuizAnswerCorrect(short, typed)).toBe(true);
    expect(isQuizAnswerCorrect(short, "Delta")).toBe(true);
    expect(isQuizAnswerCorrect(short, "   ")).toBe(false);
    expect(isQuizAnswerCorrect(short, ["delta"])).toBe(false);
  });

  it("scores the whole quiz and names the right answers", () => {
    const score = scoreLavieQuiz(quiz, {
      q1: ["b"],
      q2: ["a"],
      q3: "delta",
    });
    expect(score).toEqual({
      correct: 2,
      total: 3,
      results: { q1: true, q2: false, q3: true },
    });
    expect(quizAnswerText(multiple)).toBe("-3, 3");
    expect(quizAnswerText(short)).toBe("Biệt thức / delta");
  });
});
