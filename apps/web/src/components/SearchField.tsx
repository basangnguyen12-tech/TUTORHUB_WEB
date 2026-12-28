import { Search, X } from "lucide-react";
import type { ComponentPropsWithRef } from "react";
import { useI18n } from "../app/i18n";
import "./SearchField.css";

/**
 * SEARCH-FIELD-01: the one search bar of the app's pages (Messages, Overview,
 * Classrooms), so its look and wording cannot drift apart. The page names the
 * field and owns the text; `useSearchMode` runs `active` the way Messages does.
 */
export function SearchField({
  active,
  clearLabel,
  onClear,
  ...input
}: Omit<
  ComponentPropsWithRef<"input">,
  "autoComplete" | "className" | "placeholder" | "type"
> & {
  /** Search mode: the ink border and the ✕ that leaves it. */
  active: boolean;
  clearLabel: string;
  onClear: () => void;
}) {
  const { t } = useI18n();
  return (
    <div className="search-field" data-active={active ? "true" : undefined}>
      <Search aria-hidden="true" className="search-field__icon" />
      <input
        {...input}
        autoComplete="off"
        placeholder={t("search.placeholder")}
        type="search"
      />
      {active && (
        <button
          aria-label={clearLabel}
          className="search-field__clear"
          onClick={onClear}
          type="button"
        >
          <X aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
