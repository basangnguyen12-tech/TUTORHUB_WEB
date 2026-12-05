import {
  APIRequestError,
  type LavieClass,
  type LavieThread,
} from "@tutorhub/api-client";
import {
  Button,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  Skeleton,
  SkeletonGroup,
} from "@tutorhub/ui";
import {
  ArrowRight,
  Brain,
  ClipboardPen,
  CornerDownLeft,
  MessageCircle,
  NotebookPen,
  Pin,
  RefreshCw,
  School,
  Search,
  X,
  type LucideIcon,
} from "lucide-react";
import {
  Fragment,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type RefObject,
  type UIEvent,
} from "react";
import { useI18n, type TranslationKey } from "../../app/i18n";
import { isComposingKey } from "./lavieModel";
import { useLavieThreads } from "./lavieQueries";
import {
  highlightParts,
  LAVIE_SEARCH_DEBOUNCE_MS,
  lavieSearchDate,
  lavieSearchSections,
  lavieSearchShortcut,
  type LavieSearchAction,
  type LavieSearchItem,
  type LavieSearchSectionID,
  type LavieSearchTab,
} from "./lavieSearchModel";

/*
 * LAVIE-SEARCH-01: the studio search panel, after the Claude and ChatGPT
 * search palettes and in the Messages dialog look (`.conversations-dialog`,
 * as in "Send contact card"): one search field on top, type filters below
 * it, grouped results with the match highlighted, and a footer of keys.
 * - The field is a combobox: ↑/↓ move through the results while focus stays
 *   in the field, Enter opens the active one, Esc clears the field and then
 *   closes the panel.
 * - Chats come from the server's title search (debounced); classes and
 *   actions are matched here, without marks ("bac hai" finds "bậc hai").
 * - The panel keeps the last term: reopened, it shows it selected, so typing
 *   replaces it (ChatGPT).
 */

const SECTION_LABEL: Record<LavieSearchSectionID, TranslationKey> = {
  actions: "lavie.searchSectionActions",
  chats: "lavie.searchSectionChats",
  classes: "lavie.searchSectionClasses",
  pinned: "lavie.groupPinned",
  recent: "lavie.groupRecent",
};

const TAB_LABEL: Record<LavieSearchTab, TranslationKey> = {
  all: "lavie.searchTabAll",
  chats: "lavie.searchTabChats",
  classes: "lavie.searchTabClasses",
};

const ACTION_ICON: Record<LavieSearchAction, LucideIcon> = {
  memory: Brain,
  "new-chat": ClipboardPen,
  notebook: NotebookPen,
};

function Highlight({ query, text }: { query: string; text: string }) {
  return highlightParts(text, query).map((part, index) =>
    part.match ? (
      <mark className="lavie-search__mark" key={index}>
        {part.text}
      </mark>
    ) : (
      <Fragment key={index}>{part.text}</Fragment>
    ),
  );
}

export interface LavieSearchDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tenantID: string;
  activeThreadID: string | undefined;
  classes: readonly LavieClass[] | undefined;
  /** Notebook entries due today, `null` while not known. */
  dueCount: number | null;
  /** The memory switch, `null` while it is not known. */
  memoryEnabled: boolean | null;
  /** Where focus returns when the panel closes without opening anything. */
  returnFocus: HTMLElement | null;
  onOpenThread: (thread: LavieThread) => void;
  onOpenClass: (classroom: LavieClass) => void;
  onAction: (action: LavieSearchAction) => void;
}

export function LavieSearchDialog({
  open,
  onOpenChange,
  returnFocus,
  ...panel
}: LavieSearchDialogProps) {
  const { t } = useI18n();
  const [query, setQuery] = useState("");
  const input = useRef<HTMLInputElement>(null);
  // Something was opened: the workspace moves focus, not the dialog.
  const picked = useRef(false);

  const pick = (run: () => void) => {
    picked.current = true;
    onOpenChange(false);
    run();
  };

  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent
        className="conversations-dialog lavie-dialog lavie-search"
        hideClose
        onCloseAutoFocus={(event) => {
          if (picked.current) {
            picked.current = false;
            event.preventDefault();
          } else if (returnFocus?.isConnected) {
            event.preventDefault();
            returnFocus.focus();
          }
        }}
        onEscapeKeyDown={(event) => {
          // Esc ends an IME composition first, then clears, then closes.
          if (event.isComposing) event.preventDefault();
          else if (query) {
            event.preventDefault();
            setQuery("");
          }
        }}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          input.current?.focus();
          input.current?.select();
        }}
      >
        <DialogTitle className="visually-hidden">
          {t("lavie.searchTitle")}
        </DialogTitle>
        <DialogDescription className="visually-hidden">
          {t("lavie.searchDescription")}
        </DialogDescription>
        <LavieSearchPanel
          {...panel}
          input={input}
          onPick={pick}
          query={query}
          setQuery={setQuery}
        />
      </DialogContent>
    </Dialog>
  );
}

type PanelProps = Omit<
  LavieSearchDialogProps,
  "open" | "onOpenChange" | "returnFocus"
> & {
  input: RefObject<HTMLInputElement | null>;
  query: string;
  setQuery: (query: string) => void;
  onPick: (run: () => void) => void;
};

function LavieSearchPanel({
  activeThreadID,
  classes,
  dueCount,
  input,
  memoryEnabled,
  onAction,
  onOpenClass,
  onOpenThread,
  onPick,
  query,
  setQuery,
  tenantID,
}: PanelProps) {
  const { language, t } = useI18n();
  const baseID = useId();
  const listboxID = `${baseID}-listbox`;
  const resultsID = `${baseID}-results`;
  const optionID = (index: number) => `${baseID}-option-${index}`;
  const tabID = (tab: LavieSearchTab) => `${baseID}-tab-${tab}`;
  const [tab, setTab] = useState<LavieSearchTab>("all");
  const [term, setTerm] = useState(() => query.trim());
  const [active, setActive] = useState(0);
  const [now] = useState(() => new Date());
  const shortcut = useMemo(() => lavieSearchShortcut(), []);
  const results = useRef<HTMLDivElement>(null);
  const threads = useLavieThreads(tenantID, term, { keepPrevious: true });

  useEffect(() => {
    const next = query.trim();
    if (next === term) return undefined;
    const timer = window.setTimeout(() => {
      setTerm(next);
      setActive(0);
    }, LAVIE_SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [query, term]);

  const threadItems = useMemo(() => {
    const byID = new Map<string, LavieThread>();
    for (const page of threads.data?.pages ?? []) {
      for (const item of page.items) byID.set(item.id, item);
    }
    return [...byID.values()];
  }, [threads.data?.pages]);
  const classItems = useMemo(() => classes ?? [], [classes]);
  const actions = useMemo(
    () => [
      { action: "new-chat" as const, label: t("lavie.newChat") },
      { action: "notebook" as const, label: t("lavie.notebookButton") },
      { action: "memory" as const, label: t("lavie.memoryButton") },
    ],
    [t],
  );
  const sections = useMemo(
    () =>
      lavieSearchSections({
        actions,
        classes: classItems,
        moreThreads: Boolean(threads.hasNextPage),
        tab,
        term,
        threads: threadItems,
      }),
    [actions, classItems, tab, term, threadItems, threads.hasNextPage],
  );
  const options = useMemo(
    () => sections.flatMap((section) => section.items),
    [sections],
  );
  // The index of each section's first row in `options`.
  const sectionStarts = useMemo(
    () =>
      sections.reduce<number[]>(
        (starts, section, index) => [
          ...starts,
          index === 0
            ? 0
            : (starts[index - 1] ?? 0) +
              (sections[index - 1]?.items.length ?? 0),
        ],
        [],
      ),
    [sections],
  );
  const activeIndex = Math.min(active, options.length - 1);
  const tabs: LavieSearchTab[] =
    classItems.length > 0 ? ["all", "chats", "classes"] : ["all", "chats"];

  const showsChats = tab !== "classes";
  const busy = threads.isFetching && threads.isPlaceholderData;
  const threadsFailed = threads.isError && !threads.data;
  const forbidden =
    threadsFailed &&
    threads.error instanceof APIRequestError &&
    (threads.error.status === 401 || threads.error.status === 403);
  const resultCount = options.filter((item) => item.kind !== "more").length;
  const waiting = query.trim() !== term || busy || threads.isPending;
  const noMatch =
    term.length > 0 &&
    !waiting &&
    resultCount === 0 &&
    !(showsChats && threadsFailed);
  const noHistory =
    tab === "chats" &&
    !term &&
    Boolean(threads.data) &&
    threadItems.length === 0;

  const selectTab = (next: LavieSearchTab) => {
    setTab(next);
    setActive(0);
    results.current?.scrollTo?.({ top: 0 });
  };

  const fetchMore = () => {
    if (tab === "chats" && threads.hasNextPage && !threads.isFetchingNextPage)
      void threads.fetchNextPage();
  };

  const moveTo = (index: number) => {
    setActive(index);
    if (index >= options.length - 3) fetchMore();
    window.requestAnimationFrame(() =>
      document
        .getElementById(optionID(index))
        ?.scrollIntoView?.({ block: "nearest" }),
    );
  };

  const choose = (item: LavieSearchItem) => {
    if (item.kind === "more") {
      selectTab("chats");
      input.current?.focus();
    } else if (item.kind === "thread") onPick(() => onOpenThread(item.thread));
    else if (item.kind === "class") onPick(() => onOpenClass(item.classroom));
    else onPick(() => onAction(item.action));
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (isComposingKey(event)) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (options.length === 0) return;
      const step = event.key === "ArrowDown" ? 1 : -1;
      moveTo((activeIndex + step + options.length) % options.length);
    } else if (event.key === "Enter") {
      const item = options[activeIndex];
      if (!item) return;
      event.preventDefault();
      choose(item);
    }
  };

  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const index = tabs.indexOf(tab);
    const next =
      event.key === "ArrowRight"
        ? tabs[(index + 1) % tabs.length]
        : event.key === "ArrowLeft"
          ? tabs[(index - 1 + tabs.length) % tabs.length]
          : event.key === "Home"
            ? tabs[0]
            : event.key === "End"
              ? tabs[tabs.length - 1]
              : undefined;
    if (!next) return;
    event.preventDefault();
    selectTab(next);
    document.getElementById(tabID(next))?.focus();
  };

  const handleScroll = (event: UIEvent<HTMLDivElement>) => {
    const element = event.currentTarget;
    if (element.scrollHeight - element.scrollTop - element.clientHeight < 120)
      fetchMore();
  };

  const renderMeta = (item: LavieSearchItem) => {
    if (item.kind === "thread") {
      const { thread } = item;
      const classLabel = thread.class_code || thread.class_title;
      return (
        <>
          {thread.pinned_at && (
            <span className="lavie-search__pin">
              <Pin aria-hidden="true" />
              <span className="visually-hidden">{t("lavie.groupPinned")}</span>
            </span>
          )}
          {thread.id === activeThreadID && (
            <span className="lavie-search__badge">
              {t("lavie.searchCurrent")}
            </span>
          )}
          {thread.class_id && classLabel && (
            <span className="lavie-search__chip">
              <span className="visually-hidden">
                {t("lavie.threadClass", {
                  class: thread.class_title ?? thread.class_code ?? "",
                })}
              </span>
              <span aria-hidden="true">{classLabel}</span>
            </span>
          )}
          <span className="lavie-search__date">
            {lavieSearchDate(
              thread.last_message_at,
              now,
              language,
              t("conversations.yesterday"),
            )}
          </span>
        </>
      );
    }
    if (item.kind === "class")
      return (
        <span className="lavie-search__chip">{item.classroom.class_code}</span>
      );
    if (item.kind === "action" && item.action === "notebook" && dueCount)
      return (
        <span className="lavie-search__count">
          <span aria-hidden="true">{dueCount > 99 ? "99+" : dueCount}</span>
          <span className="visually-hidden">
            {t("lavie.notebookDueBadge", { count: dueCount })}
          </span>
        </span>
      );
    if (
      item.kind === "action" &&
      item.action === "memory" &&
      memoryEnabled !== null
    )
      return (
        <span
          className="lavie-search__switch"
          data-state={memoryEnabled ? "on" : "off"}
        >
          {memoryEnabled ? t("lavie.memoryOn") : t("lavie.memoryOff")}
        </span>
      );
    return null;
  };

  const renderOption = (item: LavieSearchItem, index: number) => {
    const isActive = index === activeIndex;
    let Icon: LucideIcon = MessageCircle;
    let title: string;
    let highlight = true;
    if (item.kind === "thread") {
      title = item.thread.title.trim() || t("lavie.untitled");
    } else if (item.kind === "class") {
      Icon = School;
      title = item.classroom.class_title;
    } else if (item.kind === "action") {
      Icon = ACTION_ICON[item.action];
      title = item.label;
    } else {
      Icon = ArrowRight;
      title = term
        ? t("lavie.searchSeeAllResults")
        : t("lavie.searchSeeAllChats");
      highlight = false;
    }
    return (
      <li
        aria-selected={isActive}
        className="lavie-search__option"
        data-active={isActive ? "true" : undefined}
        data-kind={item.kind}
        id={optionID(index)}
        key={item.key}
        onClick={() => choose(item)}
        // Focus stays in the field; the pointer only moves the highlight.
        onMouseDown={(event) => event.preventDefault()}
        onMouseMove={() => {
          if (!isActive) setActive(index);
        }}
        role="option"
      >
        <span aria-hidden="true" className="lavie-search__icon">
          <Icon />
        </span>
        <span className="lavie-search__title">
          {highlight ? <Highlight query={term} text={title} /> : title}
        </span>
        <span className="lavie-search__meta">{renderMeta(item)}</span>
        <span aria-hidden="true" className="lavie-search__enter">
          <CornerDownLeft />
        </span>
      </li>
    );
  };

  const status = term
    ? waiting
      ? t("lavie.searchSearching")
      : noMatch
        ? t("lavie.searchNoMatch", { query: term })
        : t("lavie.searchResults", { count: resultCount })
    : "";

  return (
    <div className="lavie-search__panel">
      <div className="lavie-search__header">
        <div className="lavie-search__field">
          <Search aria-hidden="true" className="lavie-search__field-icon" />
          <input
            aria-activedescendant={
              options.length > 0 ? optionID(activeIndex) : undefined
            }
            aria-autocomplete="list"
            aria-controls={options.length > 0 ? listboxID : undefined}
            aria-expanded={options.length > 0}
            aria-label={t("lavie.searchLabel")}
            autoComplete="off"
            className="lavie-search__input"
            enterKeyHint="search"
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={t("lavie.searchPlaceholder")}
            ref={input}
            role="combobox"
            spellCheck={false}
            type="text"
            value={query}
          />
          {query && (
            <button
              aria-label={t("lavie.searchClear")}
              className="lavie-search__clear"
              onClick={() => {
                setQuery("");
                input.current?.focus();
              }}
              type="button"
            >
              {t("lavie.searchClearShort")}
            </button>
          )}
        </div>
        <DialogClose asChild>
          <button
            aria-label={t("lavie.searchClose")}
            className="lavie-search__close"
            type="button"
          >
            <X aria-hidden="true" />
          </button>
        </DialogClose>
      </div>
      <div
        aria-label={t("lavie.searchFilters")}
        className="lavie-search__tabs"
        role="tablist"
      >
        {tabs.map((id) => (
          <button
            aria-controls={resultsID}
            aria-selected={tab === id}
            className="lavie-search__tab"
            id={tabID(id)}
            key={id}
            onClick={(event) => {
              selectTab(id);
              // A pointer click hands the keys back to the field.
              if (event.detail > 0) input.current?.focus();
            }}
            onKeyDown={handleTabKeyDown}
            role="tab"
            tabIndex={tab === id ? 0 : -1}
            type="button"
          >
            {t(TAB_LABEL[id])}
          </button>
        ))}
      </div>
      <div
        aria-busy={waiting || undefined}
        aria-labelledby={tabID(tab)}
        className="lavie-search__results scroll-autohide"
        data-busy={busy ? "true" : undefined}
        id={resultsID}
        onScroll={handleScroll}
        ref={results}
        role="tabpanel"
        // The rows are not focusable (focus stays in the field), so the
        // panel itself takes a tab stop and scrolls with the keyboard.
        tabIndex={0}
      >
        {showsChats && threads.isPending && (
          <div className="lavie-search__state">
            <SkeletonGroup
              label={
                term ? t("lavie.searchSearching") : t("lavie.historyLoading")
              }
            >
              <Skeleton height={36} />
              <Skeleton height={36} />
              <Skeleton height={36} width="70%" />
            </SkeletonGroup>
          </div>
        )}
        {showsChats && threadsFailed && (
          <div className="lavie-search__state lavie-search__state--error">
            <p>
              {forbidden
                ? t("lavie.searchChatsForbidden")
                : t("lavie.searchChatsError")}
            </p>
            {!forbidden && (
              <Button
                leadingIcon={<RefreshCw />}
                onClick={() => void threads.refetch()}
                size="sm"
                variant="secondary"
              >
                {t("state.retry")}
              </Button>
            )}
          </div>
        )}
        {noHistory && (
          <p className="lavie-search__state">{t("lavie.historyEmpty")}</p>
        )}
        {options.length > 0 && (
          <div
            aria-label={t("lavie.searchTitle")}
            className="lavie-search__list"
            id={listboxID}
            role="listbox"
          >
            {sections.map((section, sectionIndex) => {
              const headingID = `${baseID}-section-${section.id}`;
              const start = sectionStarts[sectionIndex] ?? 0;
              return (
                <ul
                  aria-labelledby={headingID}
                  className="lavie-search__group"
                  key={section.id}
                  role="group"
                >
                  <li
                    className="lavie-search__heading"
                    id={headingID}
                    role="presentation"
                  >
                    {t(SECTION_LABEL[section.id])}
                  </li>
                  {section.items.map((item, index) =>
                    renderOption(item, start + index),
                  )}
                </ul>
              );
            })}
          </div>
        )}
        {noMatch && (
          <div className="lavie-search__empty">
            <Search aria-hidden="true" />
            <p className="lavie-search__empty-title">
              {t("lavie.searchNoMatch", { query: term })}
            </p>
            <p className="lavie-search__empty-hint">
              {t("lavie.searchNoMatchHint")}
            </p>
          </div>
        )}
        {tab === "chats" && threads.isFetchNextPageError && (
          <div className="lavie-search__state lavie-search__state--error">
            <p>{t("lavie.searchChatsError")}</p>
            <Button
              onClick={() => void threads.fetchNextPage()}
              size="sm"
              variant="secondary"
            >
              {t("state.retry")}
            </Button>
          </div>
        )}
        {tab === "chats" && threads.isFetchingNextPage && (
          <div className="lavie-search__state">
            <SkeletonGroup label={t("lavie.loadingMore")}>
              <Skeleton height={36} />
            </SkeletonGroup>
          </div>
        )}
      </div>
      <p className="visually-hidden" role="status">
        {status}
      </p>
      <div aria-hidden="true" className="lavie-search__footer">
        <span className="lavie-search__hint">
          <kbd>↑</kbd>
          <kbd>↓</kbd>
          {t("lavie.searchHintMove")}
        </span>
        <span className="lavie-search__hint">
          <kbd>↵</kbd>
          {t("lavie.searchHintOpen")}
        </span>
        <span className="lavie-search__hint">
          <kbd>Esc</kbd>
          {t("lavie.searchHintClose")}
        </span>
        <span className="lavie-search__hint lavie-search__hint--end">
          {shortcut.map((key) => (
            <kbd key={key}>{key}</kbd>
          ))}
        </span>
      </div>
    </div>
  );
}
