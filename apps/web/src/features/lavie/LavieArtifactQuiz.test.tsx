import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "../../app/i18n";
import { LavieArtifactQuiz } from "./LavieArtifactQuiz";
import { parseLavieQuiz } from "./lavieQuiz";

const quiz = parseLavieQuiz(
  JSON.stringify({
    title: "Ôn tập phương trình",
    questions: [
      {
        id: "q1",
        kind: "single_choice",
        prompt: "Nghiệm dương của x² = 4?",
        options: [
          { id: "a", text: "1" },
          { id: "b", text: "2" },
        ],
        correct_option_ids: ["b"],
        explanation: "√4 = 2.",
      },
      {
        id: "q2",
        kind: "multiple_choice",
        prompt: "Nghiệm của x² = 9?",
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
        prompt: "Kí hiệu Δ gọi là gì?",
        accepted_answers: ["biệt thức"],
      },
    ],
  }),
)!;

afterEach(cleanup);

describe("LavieArtifactQuiz", () => {
  it("checks answers, shows the score and explanations, then resets", () => {
    const announce = vi.fn();
    render(
      <I18nProvider initialLanguage="vi">
        <LavieArtifactQuiz announce={announce} quiz={quiz} />
      </I18nProvider>,
    );
    const form = screen.getByRole("form", { name: "Ôn tập phương trình" });
    const first = within(form).getByRole("group", {
      name: "1. Nghiệm dương của x² = 4?",
    });
    const second = within(form).getByRole("group", {
      name: "2. Nghiệm của x² = 9?",
    });
    const third = within(form).getByRole("group", {
      name: "3. Kí hiệu Δ gọi là gì?",
    });
    fireEvent.click(within(first).getByRole("radio", { name: "2" }));
    fireEvent.click(within(second).getByRole("checkbox", { name: "-3" }));
    fireEvent.change(
      within(third).getByRole("textbox", { name: "Câu trả lời của bạn" }),
      { target: { value: "  BIỆT THỨC " } },
    );
    fireEvent.click(screen.getByRole("button", { name: "Kiểm tra đáp án" }));

    expect(screen.getByText("Đúng 2/3")).toBeInTheDocument();
    expect(announce).toHaveBeenCalledWith("Đúng 2/3");
    expect(first).toHaveAttribute("data-result", "correct");
    expect(within(first).getByText("√4 = 2.")).toBeInTheDocument();
    expect(second).toHaveAttribute("data-result", "wrong");
    expect(second).toHaveTextContent("Chưa đúng. Đáp án: -3, 3");
    expect(third).toHaveAttribute("data-result", "correct");
    // Answers stay locked until "Làm lại".
    expect(first).toBeDisabled();

    fireEvent.click(screen.getByRole("button", { name: "Làm lại" }));
    expect(first).not.toBeDisabled();
    expect(first).not.toHaveAttribute("data-result");
    expect(within(first).getByRole("radio", { name: "2" })).not.toBeChecked();
    expect(screen.queryByText("Đúng 2/3")).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Kiểm tra đáp án" }),
    ).toBeInTheDocument();
  });
});
