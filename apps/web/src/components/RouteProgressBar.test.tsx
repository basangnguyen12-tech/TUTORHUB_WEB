import { act, cleanup, render, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "../app/i18n";
import {
  ROUTE_PROGRESS_DONE_MS,
  ROUTE_PROGRESS_SHOW_DELAY_MS,
  RouteProgressBar,
} from "./RouteProgressBar";

function withI18n(ui: ReactElement) {
  return <I18nProvider>{ui}</I18nProvider>;
}

describe("RouteProgressBar", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it("stays hidden for loads shorter than the show delay", () => {
    const view = render(withI18n(<RouteProgressBar active={false} />));
    view.rerender(withI18n(<RouteProgressBar active />));
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(ROUTE_PROGRESS_SHOW_DELAY_MS - 10);
    });
    view.rerender(withI18n(<RouteProgressBar active={false} />));

    act(() => {
      vi.advanceTimersByTime(ROUTE_PROGRESS_DONE_MS * 2);
    });
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
  });

  it("shows after the delay, then fills and leaves when loading stops", () => {
    const view = render(withI18n(<RouteProgressBar active />));

    act(() => {
      vi.advanceTimersByTime(ROUTE_PROGRESS_SHOW_DELAY_MS);
    });
    const bar = screen.getByRole("progressbar", { name: "Đang tải trang…" });
    expect(bar).toHaveClass("route-progress");
    expect(bar).not.toHaveClass("route-progress--done");

    view.rerender(withI18n(<RouteProgressBar active={false} />));
    expect(screen.getByRole("progressbar")).toHaveClass("route-progress--done");

    act(() => {
      vi.advanceTimersByTime(ROUTE_PROGRESS_DONE_MS);
    });
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
  });

  it("picks the bar back up if loading restarts while it fades", () => {
    const view = render(withI18n(<RouteProgressBar active />));
    act(() => {
      vi.advanceTimersByTime(ROUTE_PROGRESS_SHOW_DELAY_MS);
    });
    view.rerender(withI18n(<RouteProgressBar active={false} />));
    view.rerender(withI18n(<RouteProgressBar active />));

    const bar = screen.getByRole("progressbar");
    expect(bar).not.toHaveClass("route-progress--done");
    act(() => {
      vi.advanceTimersByTime(ROUTE_PROGRESS_DONE_MS * 2);
    });
    expect(screen.getByRole("progressbar")).toBeInTheDocument();
  });
});
