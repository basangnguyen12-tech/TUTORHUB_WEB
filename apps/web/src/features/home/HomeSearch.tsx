import type { AuthorizedSearchResult } from "@tutorhub/api-client";
import { CalendarDays, FileText, Search, X } from "lucide-react";
import { useEffect, useId, useRef, useState, type ComponentType } from "react";
import { Link } from "react-router";
import { isHomeSearchReady, useHomeSearch } from "../../app/homeDashboard";
import { useI18n, type TranslationKey } from "../../app/i18n";
import { MessagesIcon } from "../../components/SidebarNavIcons";
import type { HomeFormatters } from "./homeFormat";
import { RetryButton, SkeletonRows } from "./HomeParts";

const SEARCH_DEBOUNCE_MS = 200;

export function HomeSearch({
  formatters,
  tenantID,
  userID,
}: {
  formatters: HomeFormatters;
  tenantID: string | undefined;
  userID: string | undefined;
}) {
  const { t } = useI18n();
  const inputID = useId();
  const hintID = useId();
  const searchRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [searchText, setSearchText] = useState("");
  const [settledTerm, setSettledTerm] = useState("");
  const [dismissed, setDismissed] = useState(false);
  const term = searchText.trim();

  // The request waits for a short pause in typing.
  useEffect(() => {
    const timer = window.setTimeout(
      () => setSettledTerm(term),
      SEARCH_DEBOUNCE_MS,
    );
    return () => window.clearTimeout(timer);
  }, [term]);

  const searchQuery = useHomeSearch({ query: settledTerm, tenantID, userID });
  const open = isHomeSearchReady(term) && !dismissed;

  // The results float over the page, so moving on puts them away.
  useEffect(() => {
    if (!open) return undefined;
    const dismiss = (event: Event) => {
      if (
        event.target instanceof Node &&
        !searchRef.current?.contains(event.target)
      ) {
        setDismissed(true);
      }
    };
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismiss);
    };
  }, [open]);

  const clear = () => {
    setSearchText("");
    setDismissed(false);
    inputRef.current?.focus();
  };

  return (
    <div
      aria-label={t("home.search.title")}
      className="home-search"
      onKeyDown={(event) => {
        if (
          event.key !== "Escape" ||
          event.nativeEvent.isComposing ||
          searchText === ""
        ) {
          return;
        }
        event.preventDefault();
        clear();
      }}
      ref={searchRef}
      role="search"
    >
      <div className="home-search__field">
        <Search aria-hidden="true" />
        <label className="sr-only" htmlFor={inputID}>
          {t("home.search.label")}
        </label>
        <input
          aria-describedby={hintID}
          autoComplete="off"
          id={inputID}
          maxLength={100}
          onChange={(event) => {
            setSearchText(event.target.value);
            setDismissed(false);
          }}
          onFocus={() => setDismissed(false)}
          placeholder={t("home.search.placeholder")}
          ref={inputRef}
          type="search"
          value={searchText}
        />
        <span className="sr-only" id={hintID}>
          {t("home.search.description")}
        </span>
        {searchText && (
          <button
            aria-label={t("home.search.clear")}
            className="home-search__clear"
            onClick={clear}
            type="button"
          >
            <X aria-hidden="true" />
          </button>
        )}
      </div>
      <SearchResults
        busy={
          settledTerm !== term ||
          searchQuery.isPending ||
          (searchQuery.isError && searchQuery.isFetching)
        }
        error={settledTerm === term && searchQuery.isError}
        formatters={formatters}
        items={searchQuery.data?.items}
        onRetry={() => void searchQuery.refetch()}
        open={open}
        term={term}
      />
    </div>
  );
}

const searchKinds: Readonly<
  Record<
    AuthorizedSearchResult["kind"],
    {
      icon: ComponentType<{ "aria-hidden"?: "true" }>;
      labelKey: TranslationKey;
    }
  >
> = {
  conversation: {
    icon: MessagesIcon,
    labelKey: "home.search.kindConversation",
  },
  file: { icon: FileText, labelKey: "home.search.kindFile" },
  session: { icon: CalendarDays, labelKey: "home.search.kindSession" },
};

function SearchResults({
  busy,
  error,
  formatters,
  items,
  onRetry,
  open,
  term,
}: {
  busy: boolean;
  error: boolean;
  formatters: HomeFormatters;
  items: readonly AuthorizedSearchResult[] | undefined;
  onRetry: () => void;
  open: boolean;
  term: string;
}) {
  const { t } = useI18n();
  const empty = !busy && !error && items?.length === 0;
  const status =
    !open || (error && !busy)
      ? ""
      : busy
        ? t("home.search.loading")
        : empty
          ? t("home.search.empty", { query: term })
          : t("home.search.count", { count: items?.length ?? 0 });

  // The status line stays mounted so its changes are announced.
  return (
    <div
      className={
        !open
          ? "sr-only"
          : empty
            ? "home-results home-results--empty"
            : "home-results"
      }
    >
      <p className="home-results__status" role="status">
        {status}
      </p>
      {open && error && !busy && (
        <div className="home-results__error" role="alert">
          <span>{t("home.search.error")}</span>
          <RetryButton label={t("home.search.title")} onRetry={onRetry} />
        </div>
      )}
      {open && empty && (
        <p className="home-results__hint">{t("home.search.emptyHint")}</p>
      )}
      {open && busy && !items?.length && <SkeletonRows rows={3} />}
      {open && !error && Boolean(items?.length) && (
        <ul
          aria-busy={busy}
          aria-label={t("home.search.results")}
          className="home-results__list"
        >
          {items?.map((item) => {
            const { icon: Icon, labelKey } = searchKinds[item.kind];
            return (
              <li
                className="home-row home-result"
                key={`${item.kind}-${item.id}`}
              >
                <span className="home-result__icon">
                  <Icon aria-hidden="true" />
                </span>
                <div className="home-result__body">
                  <Link to={searchResultLink(item)}>{item.title}</Link>
                  <span className="home-result__meta">
                    <span>{searchContext(item, t)}</span>
                    <time dateTime={item.occurred_at}>
                      {formatters.moment.format(Date.parse(item.occurred_at))}
                    </time>
                  </span>
                </div>
                <span className="home-result__kind" data-kind={item.kind}>
                  {t(labelKey)}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function searchResultLink(item: AuthorizedSearchResult) {
  if (item.kind === "conversation") return `/app/messages/${item.id}`;
  if (item.kind === "file" && item.class_id) {
    return `/app/classrooms/${item.class_id}#class-files-title`;
  }
  return "/app/calendar";
}

function searchContext(
  item: AuthorizedSearchResult,
  t: ReturnType<typeof useI18n>["t"],
) {
  if (item.kind !== "conversation") return item.context;
  return item.context === "direct"
    ? t("home.search.directConversation")
    : t("home.search.classConversation");
}
