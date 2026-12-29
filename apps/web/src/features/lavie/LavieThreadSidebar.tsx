import type { LavieClass, LavieThread } from "@tutorhub/api-client";
import {
  Button,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
  Menu,
  MenuContent,
  MenuItem,
  MenuSeparator,
  MenuTrigger,
  Skeleton,
  SkeletonGroup,
  Tooltip,
  TooltipProvider,
} from "@tutorhub/ui";
import {
  ArrowLeft,
  Brain,
  ChevronDown,
  ClipboardPen,
  Lock,
  MoreHorizontal,
  NotebookPen,
  RefreshCw,
  School,
  Search,
  Trash2,
} from "lucide-react";
import {
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
  type Ref,
  type UIEvent,
} from "react";
import { Link, useNavigate } from "react-router";
import { useI18n } from "../../app/i18n";
import { LavieMark } from "../../components/LavieMark";
import { SidebarToggleIcon } from "../../components/SidebarToggleIcon";
import { useMenuAfterClose } from "../chat-actions/useMenuAfterClose";
import { LAVIE_PATH } from "./lavieAccess";
import { classLockActive } from "./lavieClassModel";
import { groupLavieThreads, LAVIE_TITLE_LIMIT } from "./lavieModel";
import { lavieSearchShortcut } from "./lavieSearchModel";
import {
  useHideLavieThread,
  useLavieThreads,
  useUpdateLavieThread,
} from "./lavieQueries";
import type { LavieAnnounce } from "./LavieMessageItem";

/*
 * LAVIE-SIDEBAR-02: the studio sidebar after modern AI studios.
 * - Every icon of the column (sidebar toggle, new chat, tools, back link)
 *   sits on one vertical axis, 18px with a 1.75 stroke like the app sidebar,
 *   and the collapsed rail (`LavieSidebarRail`) draws the same icons at the
 *   same size and position, so collapsing only hides the labels.
 * - Flat rows: new chat, search, the mistake notebook and learning memory.
 * - LAVIE-SEARCH-01: search is a row like the studio's "Search", not a field;
 *   it opens the search panel (`LavieSearchDialog`, also on Ctrl/⌘ K).
 * - Sections: Pinned, class spaces (their "Projects"), Recents; each heading
 *   folds its section (the studio's "Pinned ⌄ / Recents ⌄"), remembered here.
 */

/** UI-only flags (no user data): the sidebar sections the user folded. */
const LAVIE_SECTIONS_STORAGE_KEY = "tutorhub.lavie.sections";

type LavieSidebarSection = "pinned" | "classes" | "recent";

const FOLDABLE_SECTIONS: readonly LavieSidebarSection[] = [
  "pinned",
  "classes",
  "recent",
];

function readFoldedSections(): ReadonlySet<LavieSidebarSection> {
  try {
    const saved =
      window.localStorage.getItem(LAVIE_SECTIONS_STORAGE_KEY)?.split(",") ?? [];
    return new Set(
      FOLDABLE_SECTIONS.filter((section) => saved.includes(section)),
    );
  } catch {
    return new Set();
  }
}

function writeFoldedSections(sections: ReadonlySet<LavieSidebarSection>) {
  try {
    if (sections.size > 0)
      window.localStorage.setItem(
        LAVIE_SECTIONS_STORAGE_KEY,
        [...sections].join(","),
      );
    else window.localStorage.removeItem(LAVIE_SECTIONS_STORAGE_KEY);
  } catch {
    // Storage can be unavailable; every section simply opens next time.
  }
}

function RenameField({
  onCancel,
  onSave,
  thread,
}: {
  onCancel: () => void;
  onSave: (title: string) => void;
  thread: LavieThread;
}) {
  const { t } = useI18n();
  const inputID = useId();
  const [value, setValue] = useState(thread.title);
  const done = useRef(false);
  const finish = (save: boolean) => {
    if (done.current) return;
    done.current = true;
    const title = value.trim();
    if (save && title && title !== thread.title) onSave(title);
    else onCancel();
  };
  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing || event.keyCode === 229) return;
    if (event.key === "Enter") {
      event.preventDefault();
      finish(true);
    } else if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      finish(false);
    }
  };
  return (
    <div className="lavie-thread__rename">
      <label className="visually-hidden" htmlFor={inputID}>
        {t("lavie.renameLabel")}
      </label>
      <input
        aria-describedby={`${inputID}-hint`}
        autoFocus
        id={inputID}
        maxLength={LAVIE_TITLE_LIMIT}
        onBlur={() => finish(true)}
        onChange={(event) => setValue(event.target.value)}
        onFocus={(event) => event.currentTarget.select()}
        onKeyDown={handleKeyDown}
        value={value}
      />
      <span className="visually-hidden" id={`${inputID}-hint`}>
        {t("lavie.renameHint")}
      </span>
    </div>
  );
}

/** A sidebar section; with `onToggle` its heading folds it. */
function SidebarSection({
  children,
  className,
  folded = false,
  label,
  onToggle,
}: {
  children: ReactNode;
  className?: string;
  folded?: boolean;
  label: string;
  onToggle?: () => void;
}) {
  const headingID = useId();
  const bodyID = useId();
  return (
    <section
      aria-labelledby={headingID}
      className={
        className ? `lavie-history__group ${className}` : "lavie-history__group"
      }
    >
      <h3 className="lavie-history__heading" id={headingID}>
        {onToggle ? (
          <button
            aria-controls={bodyID}
            aria-expanded={!folded}
            className="lavie-history__fold"
            onClick={onToggle}
            type="button"
          >
            <span>{label}</span>
            <ChevronDown
              aria-hidden="true"
              className="lavie-history__fold-icon"
            />
          </button>
        ) : (
          label
        )}
      </h3>
      <div hidden={folded} id={bodyID}>
        {children}
      </div>
    </section>
  );
}

/** LAVIE-07B: the learning memory and the mistake notebook buttons. */
export interface LavieSidebarLearning {
  /** The memory switch, `null` while it is not known. */
  memoryEnabled: boolean | null;
  /** Notebook entries due today, `null` while not known. */
  dueCount: number | null;
  onOpenMemory: (opener: HTMLElement) => void;
  onOpenNotebook: (opener: HTMLElement) => void;
}

function memoryStateOf(learning: LavieSidebarLearning) {
  if (learning.memoryEnabled === null) return undefined;
  return learning.memoryEnabled ? "on" : "off";
}

function LavieLearningButtons({
  learning,
}: {
  learning: LavieSidebarLearning;
}) {
  const { t } = useI18n();
  const due = learning.dueCount ?? 0;
  const memoryState = memoryStateOf(learning);
  return (
    <div className="lavie-nav">
      <button
        aria-haspopup="dialog"
        className="lavie-nav__item"
        onClick={(event) => learning.onOpenNotebook(event.currentTarget)}
        type="button"
      >
        <NotebookPen aria-hidden="true" className="lavie-nav__icon" />
        <span className="lavie-nav__label">{t("lavie.notebookButton")}</span>
        {due > 0 && (
          <span className="lavie-nav__badge">
            <span aria-hidden="true">{due > 99 ? "99+" : due}</span>
            <span className="visually-hidden">
              {` ${t("lavie.notebookDueBadge", { count: due })}`}
            </span>
          </span>
        )}
      </button>
      <button
        aria-haspopup="dialog"
        className="lavie-nav__item"
        data-state={memoryState}
        onClick={(event) => learning.onOpenMemory(event.currentTarget)}
        type="button"
      >
        <Brain aria-hidden="true" className="lavie-nav__icon" />
        <span className="lavie-nav__label">{t("lavie.memoryButton")}</span>
        {memoryState && (
          <span className="lavie-nav__state" data-state={memoryState}>
            <span className="visually-hidden"> </span>
            {memoryState === "on" ? t("lavie.memoryOn") : t("lavie.memoryOff")}
          </span>
        )}
      </button>
    </div>
  );
}

/** How many class spaces show before "Show more classes". */
const CLASS_SPACES_SHOWN = 5;

/**
 * LAVIE-UI-REDESIGN-01: the user's classes, like workspace folders in modern AI studios and
 * ChatGPT. One click opens a new conversation in that class
 * (`?class=<id>`, the same link the class page uses).
 */
export interface LavieSidebarClasses {
  items: readonly LavieClass[] | undefined;
  loading: boolean;
  failed: boolean;
  retry: () => void;
  /** The class of the new chat on screen (`?class=`), if any. */
  selectedID: string | null;
  /** The class of the open conversation, if any. */
  threadClassID: string | null;
  onSelect: () => void;
}

function LavieClassSpaces({
  classes,
  folded,
  onToggle,
}: {
  classes: LavieSidebarClasses;
  folded: boolean;
  onToggle: () => void;
}) {
  const { t } = useI18n();
  const listID = useId();
  const [expanded, setExpanded] = useState(false);
  const [now] = useState(() => Date.now());
  const items = classes.items ?? [];
  const failed = classes.failed && !classes.items;
  // Only a workspace member with classes sees the section.
  if (!classes.loading && !failed && items.length === 0) return null;
  const selectedIndex = items.findIndex(
    (item) =>
      item.class_id === classes.selectedID ||
      item.class_id === classes.threadClassID,
  );
  // The selected class stays visible even when it is past the first few.
  const shown = expanded
    ? items
    : items.filter(
        (_, index) => index < CLASS_SPACES_SHOWN || index === selectedIndex,
      );
  return (
    <SidebarSection
      className="lavie-history__spaces"
      folded={folded}
      label={t("lavie.classSpacesHeading")}
      onToggle={onToggle}
    >
      {classes.loading && (
        <SkeletonGroup label={t("lavie.classesLoading")}>
          <Skeleton height={28} />
          <Skeleton height={28} width="80%" />
        </SkeletonGroup>
      )}
      {failed && (
        <div className="lavie-history__state">
          <p>{t("lavie.classesError")}</p>
          <Button
            leadingIcon={<RefreshCw />}
            onClick={classes.retry}
            size="sm"
            variant="secondary"
          >
            {t("state.retry")}
          </Button>
        </div>
      )}
      {shown.length > 0 && (
        <ul className="lavie-history__list" id={listID}>
          {shown.map((classroom) => {
            const selected = classroom.class_id === classes.selectedID;
            const inThread = classroom.class_id === classes.threadClassID;
            const locked = classLockActive(classroom, now);
            return (
              <li
                className="lavie-space"
                data-active={
                  selected ? "true" : inThread ? "thread" : undefined
                }
                key={classroom.class_id}
              >
                <Link
                  aria-current={selected ? "page" : undefined}
                  className="lavie-space__link"
                  onClick={classes.onSelect}
                  title={t("lavie.classSpaceHint", {
                    class: classroom.class_title,
                  })}
                  to={`${LAVIE_PATH}?class=${encodeURIComponent(classroom.class_id)}`}
                >
                  <School aria-hidden="true" className="lavie-space__icon" />
                  <span className="lavie-space__title">
                    {classroom.class_title}
                  </span>
                  {locked && (
                    <span className="lavie-space__lock">
                      <Lock aria-hidden="true" />
                      <span className="visually-hidden">
                        {classroom.policy.exam_lock_mode === "locked"
                          ? t("lavie.classLockLocked")
                          : t("lavie.classLockHints")}
                      </span>
                    </span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      {items.length > CLASS_SPACES_SHOWN && (
        <button
          aria-controls={listID}
          aria-expanded={expanded}
          className="lavie-history__toggle"
          onClick={() => setExpanded((open) => !open)}
          type="button"
        >
          <ChevronDown aria-hidden="true" />
          {expanded ? t("lavie.classSpacesLess") : t("lavie.classSpacesMore")}
        </button>
      )}
    </SidebarSection>
  );
}

export interface LavieSidebarRailProps {
  /** The history column's id (the rail stands in for it). */
  controlsID: string;
  expandRef?: Ref<HTMLButtonElement>;
  learning?: LavieSidebarLearning;
  onExpand: () => void;
  onNewChat: () => void;
  /** Opens the search panel; focus returns to `opener` when it closes. */
  onSearch: (opener: HTMLElement) => void;
}

/**
 * LAVIE-SIDEBAR-02: the collapsed sidebar (AI studio icon rail). It
 * reuses the column's classes and vertical rhythm, so the sidebar toggle,
 * new chat and the other icons keep their size and position when the
 * labels are hidden. Each icon names itself in a tooltip.
 */
export function LavieSidebarRail({
  controlsID,
  expandRef,
  learning,
  onExpand,
  onNewChat,
  onSearch,
}: LavieSidebarRailProps) {
  const { t } = useI18n();
  const due = learning?.dueCount ?? 0;
  const memoryState = learning ? memoryStateOf(learning) : undefined;
  const notebookLabel =
    due > 0
      ? `${t("lavie.notebookButton")} · ${t("lavie.notebookDueBadge", { count: due })}`
      : t("lavie.notebookButton");
  const memoryLabel = memoryState
    ? `${t("lavie.memoryButton")} · ${
        memoryState === "on" ? t("lavie.memoryOn") : t("lavie.memoryOff")
      }`
    : t("lavie.memoryButton");
  return (
    // Own provider: the workspace must not depend on an outer one.
    <TooltipProvider delayDuration={350}>
      <nav
        aria-label={t("lavie.historyTitle")}
        className="lavie-history lavie-rail"
      >
        <div className="lavie-history__top">
          <div className="lavie-history__brand" data-toggle="true">
            <Tooltip content={t("lavie.historyExpand")} side="right">
              <button
                aria-controls={controlsID}
                aria-expanded="false"
                aria-label={t("lavie.historyExpand")}
                className="lavie-history__collapse"
                onClick={onExpand}
                ref={expandRef}
                type="button"
              >
                <SidebarToggleIcon side="right" />
              </button>
            </Tooltip>
          </div>
          <div className="lavie-nav">
            <Tooltip content={t("lavie.newChat")} side="right">
              <button
                aria-label={t("lavie.newChat")}
                className="lavie-nav__item"
                onClick={onNewChat}
                type="button"
              >
                <ClipboardPen aria-hidden="true" className="lavie-nav__icon" />
              </button>
            </Tooltip>
            <Tooltip
              content={`${t("lavie.searchButton")} (${lavieSearchShortcut().join(" ")})`}
              side="right"
            >
              <button
                aria-haspopup="dialog"
                aria-keyshortcuts="Control+K Meta+K"
                aria-label={t("lavie.searchButton")}
                className="lavie-nav__item"
                onClick={(event) => onSearch(event.currentTarget)}
                type="button"
              >
                <Search aria-hidden="true" className="lavie-nav__icon" />
              </button>
            </Tooltip>
          </div>
          {learning && (
            <div className="lavie-nav">
              <Tooltip content={notebookLabel} side="right">
                <button
                  aria-haspopup="dialog"
                  aria-label={notebookLabel}
                  className="lavie-nav__item"
                  onClick={(event) =>
                    learning.onOpenNotebook(event.currentTarget)
                  }
                  type="button"
                >
                  <NotebookPen aria-hidden="true" className="lavie-nav__icon" />
                  {due > 0 && (
                    <span aria-hidden="true" className="lavie-rail__badge">
                      {due > 9 ? "9+" : due}
                    </span>
                  )}
                </button>
              </Tooltip>
              <Tooltip content={memoryLabel} side="right">
                <button
                  aria-haspopup="dialog"
                  aria-label={memoryLabel}
                  className="lavie-nav__item"
                  data-state={memoryState}
                  onClick={(event) =>
                    learning.onOpenMemory(event.currentTarget)
                  }
                  type="button"
                >
                  <Brain aria-hidden="true" className="lavie-nav__icon" />
                </button>
              </Tooltip>
            </div>
          )}
        </div>
        <div className="lavie-history__footer">
          <Tooltip content={t("lavie.backToMessages")} side="right">
            <Link
              aria-label={t("lavie.backToMessages")}
              className="lavie-history__back"
              to="/app/messages"
            >
              <ArrowLeft aria-hidden="true" className="lavie-nav__icon" />
            </Link>
          </Tooltip>
        </div>
      </nav>
    </TooltipProvider>
  );
}

export interface LavieThreadSidebarProps {
  activeThreadID: string | undefined;
  announce: LavieAnnounce;
  onNavigate: () => void;
  onNewChat: () => void;
  tenantID: string;
  learning?: LavieSidebarLearning;
  /** LAVIE-UI-REDESIGN-01: the class spaces (absent: not shown). */
  classes?: LavieSidebarClasses;
  /**
   * The column's own collapse button (Layout: at the top left, where the
   * rail keeps it). Absent in the phone drawer, which has a close button.
   */
  collapse?: {
    controlsID: string;
    onCollapse: () => void;
  };
  /** The collapse button, so the workspace can move focus onto it. */
  collapseRef?: Ref<HTMLButtonElement>;
  /** Opens the search panel; focus returns to `opener` when it closes. */
  onSearch: (opener: HTMLElement) => void;
}

export function LavieThreadSidebar({
  activeThreadID,
  announce,
  classes,
  collapse,
  collapseRef,
  onNavigate,
  onNewChat,
  onSearch,
  tenantID,
  learning,
}: LavieThreadSidebarProps) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [folded, setFolded] = useState(readFoldedSections);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<LavieThread | null>(null);
  const deleted = useRef<string | null>(null);
  const root = useRef<HTMLElement>(null);
  const newChatButton = useRef<HTMLButtonElement>(null);
  const rowMenu = useMenuAfterClose();
  const shortcut = useMemo(() => lavieSearchShortcut(), []);
  const threads = useLavieThreads(tenantID, "");
  const update = useUpdateLavieThread(tenantID);
  const hide = useHideLavieThread(tenantID);

  const items = useMemo(() => {
    const byID = new Map<string, LavieThread>();
    for (const page of threads.data?.pages ?? []) {
      for (const item of page.items) byID.set(item.id, item);
    }
    return [...byID.values()];
  }, [threads.data?.pages]);
  const { pinned, recent } = useMemo(() => {
    const grouped: Record<"pinned" | "recent", LavieThread[]> = {
      pinned: [],
      recent: [],
    };
    for (const { group, threads: rows } of groupLavieThreads(items))
      grouped[group] = rows;
    return grouped;
  }, [items]);

  const toggleSection = (section: LavieSidebarSection) =>
    setFolded((current) => {
      const next = new Set(current);
      if (next.has(section)) next.delete(section);
      else next.add(section);
      writeFoldedSections(next);
      return next;
    });

  const focusRow = (threadID: string) =>
    window.requestAnimationFrame(() => {
      // Thread IDs are server UUIDs, safe inside an attribute selector.
      const link = [
        ...(root.current?.querySelectorAll<HTMLElement>("[data-thread-link]") ??
          []),
      ].find((element) => element.dataset.threadLink === threadID);
      (link ?? newChatButton.current)?.focus();
    });

  const saveTitle = (thread: LavieThread, title: string) => {
    setRenaming(null);
    focusRow(thread.id);
    update.mutate(
      { patch: { title }, thread },
      {
        onError: () => announce(t("lavie.actionFailed")),
        onSuccess: (saved) =>
          announce(t("lavie.renamed", { title: saved.title })),
      },
    );
  };

  const togglePin = (thread: LavieThread) => {
    const isPinned = thread.pinned_at !== null;
    update.mutate(
      { patch: { pinned: !isPinned }, thread },
      {
        onError: () => announce(t("lavie.actionFailed")),
        onSuccess: (saved) =>
          announce(
            t(isPinned ? "lavie.unpinned" : "lavie.pinned", {
              title: saved.title,
            }),
          ),
      },
    );
  };

  const confirmDelete = () => {
    const target = deleteTarget;
    if (!target) return;
    hide.mutate(
      { threadID: target.id },
      {
        onError: () => announce(t("lavie.actionFailed")),
        onSuccess: () => {
          announce(t("lavie.deleted"));
          if (activeThreadID === target.id)
            navigate(LAVIE_PATH, { replace: true });
        },
      },
    );
    deleted.current = target.id;
    setDeleteTarget(null);
  };

  const recentFolded = folded.has("recent");

  const handleScroll = (event: UIEvent<HTMLDivElement>) => {
    const element = event.currentTarget;
    if (
      !recentFolded &&
      threads.hasNextPage &&
      !threads.isFetchingNextPage &&
      element.scrollHeight - element.scrollTop - element.clientHeight < 120
    )
      void threads.fetchNextPage();
  };

  const renderRow = (thread: LavieThread) => {
    const active = thread.id === activeThreadID;
    const title = thread.title.trim() || t("lavie.untitled");
    return (
      <li
        className="lavie-thread"
        data-active={active ? "true" : undefined}
        key={thread.id}
      >
        {renaming === thread.id ? (
          <RenameField
            onCancel={() => {
              setRenaming(null);
              focusRow(thread.id);
            }}
            onSave={(next) => saveTitle(thread, next)}
            thread={thread}
          />
        ) : (
          <Link
            aria-current={active ? "page" : undefined}
            className="lavie-thread__link"
            data-thread-link={thread.id}
            onClick={onNavigate}
            to={`${LAVIE_PATH}/${thread.id}`}
          >
            <span className="lavie-thread__title">{title}</span>
            {thread.class_id && (thread.class_code || thread.class_title) && (
              <span
                className="lavie-thread__class"
                title={t("lavie.threadClass", {
                  class: thread.class_title ?? thread.class_code ?? "",
                })}
              >
                <span className="visually-hidden">
                  {t("lavie.threadClass", {
                    class: thread.class_title ?? thread.class_code ?? "",
                  })}
                </span>
                <span aria-hidden="true">
                  {thread.class_code || thread.class_title}
                </span>
              </span>
            )}
          </Link>
        )}
        <Menu>
          <MenuTrigger asChild>
            <button
              aria-label={t("lavie.threadActions", { title })}
              className="lavie-thread__more"
              type="button"
            >
              <MoreHorizontal aria-hidden="true" />
            </button>
          </MenuTrigger>
          <MenuContent
            align="start"
            className="conversation-row-menu lavie-menu"
            onCloseAutoFocus={rowMenu.onCloseAutoFocus}
          >
            <MenuItem onSelect={() => togglePin(thread)}>
              {t(thread.pinned_at ? "lavie.unpin" : "lavie.pin")}
            </MenuItem>
            <MenuItem
              onSelect={() =>
                rowMenu.schedule(() => {
                  setRenaming(thread.id);
                  return true;
                })
              }
            >
              {t("lavie.rename")}
            </MenuItem>
            <MenuSeparator />
            <MenuItem
              onSelect={() =>
                rowMenu.schedule(() => {
                  window.setTimeout(() => setDeleteTarget(thread), 0);
                  return false;
                })
              }
              tone="danger"
            >
              {t("lavie.delete")}
            </MenuItem>
          </MenuContent>
        </Menu>
      </li>
    );
  };

  return (
    <nav
      aria-label={t("lavie.historyTitle")}
      className="lavie-history"
      ref={root}
    >
      <div className="lavie-history__top">
        <div
          className="lavie-history__brand"
          data-toggle={collapse ? "true" : undefined}
        >
          {collapse && (
            <button
              aria-controls={collapse.controlsID}
              aria-expanded="true"
              aria-label={t("lavie.historyCollapse")}
              className="lavie-history__collapse"
              title={t("lavie.historyCollapse")}
              onClick={collapse.onCollapse}
              ref={collapseRef}
              type="button"
            >
              <SidebarToggleIcon side="left" />
            </button>
          )}
          <span aria-hidden="true" className="lavie-history__mark">
            <LavieMark />
          </span>
          <span className="lavie-history__name">{t("lavie.studioName")}</span>
        </div>
        <div className="lavie-nav">
          <button
            className="lavie-nav__item"
            onClick={onNewChat}
            ref={newChatButton}
            type="button"
          >
            <ClipboardPen aria-hidden="true" className="lavie-nav__icon" />
            <span className="lavie-nav__label">{t("lavie.newChat")}</span>
          </button>
          <button
            aria-haspopup="dialog"
            aria-keyshortcuts="Control+K Meta+K"
            className="lavie-nav__item"
            onClick={(event) => onSearch(event.currentTarget)}
            type="button"
          >
            <Search aria-hidden="true" className="lavie-nav__icon" />
            <span className="lavie-nav__label">{t("lavie.searchButton")}</span>
            <span aria-hidden="true" className="lavie-nav__shortcut">
              {shortcut.map((key) => (
                <kbd key={key}>{key}</kbd>
              ))}
            </span>
          </button>
        </div>
        {learning && <LavieLearningButtons learning={learning} />}
      </div>
      <div
        className="lavie-history__scroll scroll-autohide"
        onScroll={handleScroll}
      >
        {pinned.length > 0 && (
          <SidebarSection
            folded={folded.has("pinned")}
            label={t("lavie.groupPinned")}
            onToggle={() => toggleSection("pinned")}
          >
            <ul className="lavie-history__list">{pinned.map(renderRow)}</ul>
          </SidebarSection>
        )}
        {classes && (
          <LavieClassSpaces
            classes={classes}
            folded={folded.has("classes")}
            onToggle={() => toggleSection("classes")}
          />
        )}
        {threads.isPending && (
          <SkeletonGroup label={t("lavie.historyLoading")}>
            <Skeleton height={30} />
            <Skeleton height={30} />
            <Skeleton height={30} width="70%" />
          </SkeletonGroup>
        )}
        {threads.isError && !threads.data && (
          <div className="lavie-history__state">
            <p>{t("lavie.historyError")}</p>
            <Button
              leadingIcon={<RefreshCw />}
              onClick={() => void threads.refetch()}
              size="sm"
              variant="secondary"
            >
              {t("state.retry")}
            </Button>
          </div>
        )}
        {threads.data && items.length === 0 && (
          <p className="lavie-history__state">{t("lavie.historyEmpty")}</p>
        )}
        {recent.length > 0 && (
          <SidebarSection
            folded={recentFolded}
            label={t("lavie.groupRecent")}
            onToggle={() => toggleSection("recent")}
          >
            <ul className="lavie-history__list">{recent.map(renderRow)}</ul>
          </SidebarSection>
        )}
        {!recentFolded && threads.isFetchNextPageError && (
          <div className="lavie-history__state">
            <p>{t("lavie.historyError")}</p>
            <Button
              onClick={() => void threads.fetchNextPage()}
              size="sm"
              variant="secondary"
            >
              {t("state.retry")}
            </Button>
          </div>
        )}
        {!recentFolded && threads.hasNextPage && (
          <div className="lavie-history__more">
            <Button
              leadingIcon={<ChevronDown />}
              loading={threads.isFetchingNextPage}
              loadingLabel={t("lavie.loadingMore")}
              onClick={() => void threads.fetchNextPage()}
              size="sm"
              variant="quiet"
            >
              {t("lavie.loadMore")}
            </Button>
          </div>
        )}
      </div>
      <div className="lavie-history__footer">
        <Link className="lavie-history__back" to="/app/messages">
          <ArrowLeft aria-hidden="true" className="lavie-nav__icon" />
          <span>{t("lavie.backToMessages")}</span>
        </Link>
      </div>

      <Dialog
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        open={deleteTarget !== null}
      >
        <DialogContent
          className="conversations-dialog conversations-dialog--delete"
          closeLabel={t("lavie.cancel")}
          icon={<Trash2 />}
          onCloseAutoFocus={(event) => {
            if (!deleted.current) return;
            deleted.current = null;
            event.preventDefault();
            newChatButton.current?.focus();
          }}
        >
          <DialogTitle>{t("lavie.deleteTitle")}</DialogTitle>
          <DialogDescription>
            {t("lavie.deleteDescription", {
              title: deleteTarget?.title.trim() || t("lavie.untitled"),
            })}
          </DialogDescription>
          <DialogFooter className="conversations-dialog__footer">
            <DialogClose asChild>
              <Button variant="secondary">{t("lavie.cancel")}</Button>
            </DialogClose>
            <Button onClick={confirmDelete} variant="danger">
              {t("lavie.deleteConfirm")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </nav>
  );
}
