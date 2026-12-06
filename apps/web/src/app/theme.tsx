/* eslint-disable react-refresh/only-export-components -- This context module intentionally exports its hooks and storage key. */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from "react";

/**
 * NAV-SIDEBAR-SAAS-04 (ADR-0052 D1): app-shell light/dark theme.
 *
 * The preference is a UI-only device flag (no user or tenant data). The
 * default ("light") is never written: choosing it removes the key, like the
 * language and sidebar flags.
 */
export const THEME_STORAGE_KEY = "tutorhub.theme";

export type ThemePreference = "light" | "dark";

export interface ThemeContextValue {
  theme: ThemePreference;
  isDark: boolean;
  setTheme: (theme: ThemePreference) => void;
  toggleTheme: () => void;
}

function readStoredTheme(): ThemePreference {
  try {
    return window.localStorage.getItem(THEME_STORAGE_KEY) === "dark"
      ? "dark"
      : "light";
  } catch {
    return "light";
  }
}

function writeStoredTheme(theme: ThemePreference) {
  try {
    if (theme === "dark") {
      window.localStorage.setItem(THEME_STORAGE_KEY, "dark");
    } else {
      window.localStorage.removeItem(THEME_STORAGE_KEY);
    }
  } catch {
    // Storage can be unavailable (private mode, blocked site data).
  }
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

/**
 * Outside `ThemeProvider` (isolated component tests and harnesses) the shell
 * renders light and the theme controls are inert, so components that read
 * the theme never require the provider.
 */
const fallbackTheme: ThemeContextValue = {
  theme: "light",
  isDark: false,
  setTheme: () => undefined,
  toggleTheme: () => undefined,
};

export function ThemeProvider({
  children,
  initialTheme,
}: PropsWithChildren<{ initialTheme?: ThemePreference }>) {
  const [theme, setThemeState] = useState<ThemePreference>(
    () => initialTheme ?? readStoredTheme(),
  );

  const setTheme = useCallback((next: ThemePreference) => {
    writeStoredTheme(next);
    setThemeState(next);
  }, []);

  // Another tab changing the flag keeps every open tab in step.
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === THEME_STORAGE_KEY) {
        setThemeState(event.newValue === "dark" ? "dark" : "light");
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const value = useMemo<ThemeContextValue>(
    () => ({
      theme,
      isDark: theme === "dark",
      setTheme,
      toggleTheme: () => setTheme(theme === "dark" ? "light" : "dark"),
    }),
    [setTheme, theme],
  );

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext) ?? fallbackTheme;
}

/**
 * Puts `data-theme="dark"` on `<html>` only while the calling component (the
 * app shell) is mounted, so pages and portalled Radix layers (dialogs, menus,
 * tooltips, selects, toasts) follow the theme, while public auth routes stay
 * light and the classroom/media studios keep their own dark scope.
 */
export function useApplyShellTheme() {
  const { theme } = useTheme();

  useEffect(() => {
    const root = document.documentElement;
    if (theme === "dark") {
      root.dataset.theme = "dark";
    } else if (root.dataset.theme === "dark") {
      delete root.dataset.theme;
    }
    return () => {
      if (root.dataset.theme === "dark") delete root.dataset.theme;
    };
  }, [theme]);
}
