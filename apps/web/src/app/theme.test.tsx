import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  THEME_STORAGE_KEY,
  ThemeProvider,
  useApplyShellTheme,
  useTheme,
} from "./theme";

function ThemeProbe() {
  const { isDark, setTheme, theme, toggleTheme } = useTheme();
  return (
    <>
      <output>{`${theme}:${isDark ? "dark" : "light"}`}</output>
      <button onClick={toggleTheme} type="button">
        toggle
      </button>
      <button onClick={() => setTheme("light")} type="button">
        light
      </button>
    </>
  );
}

function ShellProbe() {
  useApplyShellTheme();
  return null;
}

beforeEach(() => {
  window.localStorage.clear();
  delete document.documentElement.dataset.theme;
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.localStorage.clear();
  delete document.documentElement.dataset.theme;
});

describe("ThemeProvider", () => {
  it("starts light and never writes the default", () => {
    render(
      <ThemeProvider>
        <ThemeProbe />
      </ThemeProvider>,
    );

    expect(screen.getByRole("status")).toHaveTextContent("light:light");
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBeNull();
  });

  it("reads, toggles and clears the stored preference", () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, "dark");
    render(
      <ThemeProvider>
        <ThemeProbe />
      </ThemeProvider>,
    );

    expect(screen.getByRole("status")).toHaveTextContent("dark:dark");
    fireEvent.click(screen.getByRole("button", { name: "toggle" }));
    expect(screen.getByRole("status")).toHaveTextContent("light:light");
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "toggle" }));
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("dark");
    fireEvent.click(screen.getByRole("button", { name: "light" }));
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBeNull();
  });

  it("ignores unknown stored values", () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, "sepia");
    render(
      <ThemeProvider>
        <ThemeProbe />
      </ThemeProvider>,
    );

    expect(screen.getByRole("status")).toHaveTextContent("light:light");
  });

  it("follows a change made in another tab", () => {
    render(
      <ThemeProvider>
        <ThemeProbe />
      </ThemeProvider>,
    );

    act(() => {
      window.dispatchEvent(
        new StorageEvent("storage", {
          key: THEME_STORAGE_KEY,
          newValue: "dark",
        }),
      );
    });
    expect(screen.getByRole("status")).toHaveTextContent("dark:dark");

    act(() => {
      window.dispatchEvent(
        new StorageEvent("storage", { key: "unrelated", newValue: "x" }),
      );
    });
    expect(screen.getByRole("status")).toHaveTextContent("dark:dark");

    // `clear()` in another tab reports a null key.
    act(() => {
      window.dispatchEvent(new StorageEvent("storage", { key: null }));
    });
    expect(screen.getByRole("status")).toHaveTextContent("light:light");
  });

  it("keeps working when storage is blocked", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    render(
      <ThemeProvider>
        <ThemeProbe />
      </ThemeProvider>,
    );

    expect(screen.getByRole("status")).toHaveTextContent("light:light");
    fireEvent.click(screen.getByRole("button", { name: "toggle" }));
    expect(screen.getByRole("status")).toHaveTextContent("dark:dark");
  });

  it("accepts an initial theme for harnesses", () => {
    render(
      <ThemeProvider initialTheme="dark">
        <ThemeProbe />
      </ThemeProvider>,
    );

    expect(screen.getByRole("status")).toHaveTextContent("dark:dark");
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBeNull();
  });
});

describe("useTheme outside the provider", () => {
  it("renders light with inert controls", () => {
    render(<ThemeProbe />);

    expect(screen.getByRole("status")).toHaveTextContent("light:light");
    fireEvent.click(screen.getByRole("button", { name: "toggle" }));
    expect(screen.getByRole("status")).toHaveTextContent("light:light");
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBeNull();
  });
});

describe("useApplyShellTheme", () => {
  it("marks <html> dark only while mounted", () => {
    const { unmount } = render(
      <ThemeProvider initialTheme="dark">
        <ShellProbe />
        <ThemeProbe />
      </ThemeProvider>,
    );

    expect(document.documentElement.dataset.theme).toBe("dark");
    fireEvent.click(screen.getByRole("button", { name: "toggle" }));
    expect(document.documentElement.dataset.theme).toBeUndefined();
    fireEvent.click(screen.getByRole("button", { name: "toggle" }));
    expect(document.documentElement.dataset.theme).toBe("dark");

    unmount();
    expect(document.documentElement.dataset.theme).toBeUndefined();
  });

  it("never marks <html> dark for a light theme", () => {
    render(
      <ThemeProvider>
        <ShellProbe />
      </ThemeProvider>,
    );

    expect(document.documentElement.dataset.theme).toBeUndefined();
  });
});
