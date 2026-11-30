import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "../app/i18n";
import { LoadingScreen } from "./RouteStates";

describe("LoadingScreen", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it("shows the brand loader with a polite status label", () => {
    render(
      <I18nProvider>
        <LoadingScreen />
      </I18nProvider>,
    );

    expect(screen.getByRole("main")).toHaveAttribute("aria-busy", "true");
    expect(screen.getByRole("status")).toHaveTextContent(
      "Đang mở không gian học tập…",
    );
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("offers a reload once loading runs long", () => {
    render(
      <I18nProvider>
        <LoadingScreen />
      </I18nProvider>,
    );

    act(() => {
      vi.advanceTimersByTime(8_000);
    });

    expect(screen.getByRole("status")).toHaveTextContent(
      "Kết nối đang chậm hơn bình thường.",
    );
    expect(screen.getByRole("button", { name: "Thử lại" })).toBeInTheDocument();
  });
});
