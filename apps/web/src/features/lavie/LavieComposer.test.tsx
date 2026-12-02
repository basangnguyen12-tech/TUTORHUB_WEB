import type { LavieMode } from "@tutorhub/api-client";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createRef } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "../../app/i18n";
import { LavieComposer, type LavieComposerProps } from "./LavieComposer";

function renderComposer(overrides: Partial<LavieComposerProps> = {}) {
  const props: LavieComposerProps = {
    busy: false,
    deep: { limit: 5, remaining: 3 },
    mode: "tutor",
    onChange: vi.fn(),
    onModeChange: vi.fn(),
    onSend: vi.fn(),
    onStop: vi.fn(),
    solveLocked: false,
    textareaRef: createRef<HTMLTextAreaElement>(),
    value: "Giải phương trình x^2 = 4",
    variant: "dock",
    ...overrides,
  };
  render(
    <I18nProvider initialLanguage="vi">
      <LavieComposer {...props} />
    </I18nProvider>,
  );
  return props;
}

function input() {
  return screen.getByRole("textbox", { name: "Nhắn cho Lavie" });
}

describe("LavieComposer", () => {
  afterEach(cleanup);

  it("sends on Enter and keeps Shift+Enter for a new line", () => {
    const props = renderComposer();
    fireEvent.keyDown(input(), { key: "Enter", shiftKey: true });
    expect(props.onSend).not.toHaveBeenCalled();
    fireEvent.keyDown(input(), { key: "Enter" });
    expect(props.onSend).toHaveBeenCalledTimes(1);
  });

  it("never sends while a Vietnamese IME is composing", () => {
    const props = renderComposer();
    fireEvent.keyDown(input(), { key: "Enter", isComposing: true });
    fireEvent.keyDown(input(), { key: "Enter", keyCode: 229 });
    expect(props.onSend).not.toHaveBeenCalled();
  });

  it("does not send an empty message", () => {
    const props = renderComposer({ value: "   " });
    fireEvent.keyDown(input(), { key: "Enter" });
    expect(props.onSend).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Gửi" })).toBeDisabled();
  });

  it("counts characters near the limit and blocks text over 16,000", () => {
    renderComposer({ value: "a".repeat(14_000) });
    expect(screen.getByText("14.000/16.000 ký tự")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Gửi" })).toBeEnabled();
    cleanup();
    const props = renderComposer({ value: "a".repeat(16_001) });
    expect(screen.getByRole("button", { name: "Gửi" })).toBeDisabled();
    expect(input()).toHaveAttribute("aria-invalid", "true");
    expect(
      screen.getByText(/Câu hỏi dài hơn 16\.000 ký tự/),
    ).toBeInTheDocument();
    fireEvent.keyDown(input(), { key: "Enter" });
    expect(props.onSend).not.toHaveBeenCalled();
  });

  it("turns Send into Stop while Lavie answers", () => {
    const props = renderComposer({ busy: true });
    expect(screen.queryByRole("button", { name: "Gửi" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Dừng" }));
    expect(props.onStop).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(input(), { key: "Enter" });
    expect(props.onSend).not.toHaveBeenCalled();
  });

  it("blocks sending with the reason shown (offline, cooldown)", () => {
    const props = renderComposer({ blockedReason: "Bạn đang ngoại tuyến." });
    expect(screen.getByText("Bạn đang ngoại tuyến.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Gửi" })).toBeDisabled();
    fireEvent.keyDown(input(), { key: "Enter" });
    expect(props.onSend).not.toHaveBeenCalled();
  });

  it("offers all three modes with the deep allowance", () => {
    const onModeChange = vi.fn<(mode: LavieMode) => void>();
    renderComposer({ onModeChange });
    fireEvent.keyDown(screen.getByRole("button", { name: "Chế độ: Gia sư" }), {
      key: "Enter",
    });
    expect(screen.getByRole("menuitemradio", { name: /Gia sư/ })).toBeVisible();
    expect(
      screen.getByRole("menuitemradio", { name: /Giải chi tiết/ }),
    ).toBeVisible();
    const deep = screen.getByRole("menuitemradio", { name: /Suy luận sâu/ });
    expect(deep).toHaveTextContent("Còn 3/5 lượt hôm nay");
    fireEvent.click(deep);
    expect(onModeChange).toHaveBeenCalledWith("deep");
  });

  it("hides Full solution for students when the workspace locks it", () => {
    renderComposer({ solveLocked: true });
    fireEvent.keyDown(screen.getByRole("button", { name: "Chế độ: Gia sư" }), {
      key: "Enter",
    });
    expect(
      screen.queryByRole("menuitemradio", { name: /Giải chi tiết/ }),
    ).toBeNull();
    expect(
      screen.getByText("Tổ chức đã tắt lời giải đầy đủ cho học sinh."),
    ).toBeInTheDocument();
  });

  it("disables Deep when no runs are left today", () => {
    renderComposer({ deep: { limit: 5, remaining: 0 } });
    fireEvent.keyDown(screen.getByRole("button", { name: "Chế độ: Gia sư" }), {
      key: "Enter",
    });
    const deep = screen.getByRole("menuitemradio", { name: /Suy luận sâu/ });
    expect(deep).toHaveAttribute("aria-disabled", "true");
    expect(deep).toHaveTextContent("Đã hết lượt hôm nay");
  });
});
