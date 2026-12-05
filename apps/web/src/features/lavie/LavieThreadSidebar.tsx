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
} from "@tutorhub/ui";
import {
  ArrowLeft,
  BookMarked,
  Brain,
  ChevronDown,
  Lock,
  MoreHorizontal,
  Pin,
  RefreshCw,
  School,
  Search,
  SquarePen,
  X,
} from "lucide-react";
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type Ref,
  type UIEvent,
} from "react";
import { Link, useNavigate } from "react-router";
import { useI18n, type TranslationKey } from "../../app/i18n";
import { LavieMark } from "../../components/LavieMark";
import { SidebarToggleIcon } from "../../components/SidebarToggleIcon";
import { useMenuAfterClose } from "../chat-actions/useMenuAfterClose";
import { LAVIE_PATH } from "./lavieAccess";
import { classLockActive } from "./lavieClassModel";
import {
  groupLavieThreads,
  LAVIE_TITLE_LIMIT,
  type LavieThreadGroup,
} from "./lavieModel";
import {
  useHideLavieThread,
  useLavieThreads,
  useUpdateLavieThread,
} from "./lavieQueries";
import type { LavieAnnounce } from "./LavieMessageItem";

const SEARCH_DEBOUNCE_MS = 300;

const groupLabels: Record<LavieThreadGroup, TranslationKey> = {
  pinned: "lavie.groupPinned",
  today: "lavie.groupToday",
  week: "lavie.groupWeek",
  older: "lavie.groupOlder",
};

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

/** LAVIE-07B: the learning memory and the mistake notebook buttons. */
export interface LavieSidebarLearning {
  /** The memory switch, `null` while it is not known. */
  memoryEnabled: boolean | null;
  /** Notebook entries due today, `null` while not known. */
  dueCount: number | null;
  onOpenMemory: (opener: HTMLElement) => void;
  onOpenNotebook: (opener: HTMLElement) => void;
}

export function LavieLearningButtons({
  learning,
}: {
  learning: LavieSidebarLearning;
}) {
  const { t } = useI18n();
  const due = learning.dueCount ?? 0;
  const memoryState =
    learning.memoryEnabled === null
      ? undefined
      : learning.memoryEnabled
        ? "on"
        : "off";
  return (
    <div className="lavie-history__tools">
      <button
        aria-haspopup="dialog"
        className="lavie-history__tool"
        onClick={(event) => learning.onOpenNotebook(event.currentTarget)}
        type="button"
      >
        <BookMarked aria-hidden="true" className="lavie-history__tool-icon" />
        <span className="lavie-history__tool-label">
          {t("lavie.notebookButton")}
        </span>
        {due > 0 && (
          <span className="lavie-history__tool-badge">
            <span aria-hidden="true">{due > 99 ? "99+" : due}</span>
            <span className="visually-hidden">
              {` ${t("lavie.notebookDueBadge", { count: due })}`}
            </span>
          </span>
        )}
      </button>
      <button
        aria-haspopup="dialog"
        className="lavie-history__tool"
        data-state={memoryState}
        onClick={(event) => learning.onOpenMemory(event.currentTarget)}
        type="button"
      >
        <Brain aria-hidden="true" className="lavie-history__tool-icon" />
        <span className="lavie-history__tool-label">
          {t("lavie.memoryButton")}
        </span>
        {learning.memoryEnabled !== null && (
          <span className="lavie-history__tool-state" data-state={memoryState}>
            <span className="visually-hidden"> </span>
            {learning.memoryEnabled
              ? t("lavie.memoryOn")
              : t("lavie.memoryOff")}
          </span>
        )}
      </button>
    </div>
  );
}

/** How many class spaces show before "Show more classes". */
const CLASS_SPACES_SHOWN = 5;

/**
 * LAVIE-UI-REDESIGN-01: the user's classes, like Projects in Claude and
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

function LavieClassSpaces({ classes }: { classes: LavieSidebarClasses }) {
  const { t } = useI18n();
  const headingID = useId();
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
    <section
      aria-labelledby={headingID}
      className="lavie-history__group lavie-history__spaces"
    >
      <h3 className="lavie-history__heading" id={headingID}>
        {t("lavie.classSpacesHeading")}
      </h3>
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
    </section>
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
   * The column's own collapse button (Claude/ChatGPT: at the top of the
   * sidebar). Absent in the phone drawer, which has its own close button.
   */
  collapse?: {
    controlsID: string;
    onCollapse: () => void;
  };
  /** The collapse button, so the workspace can move focus onto it. */
  collapseRef?: Ref<HTMLButtonElement>;
}

export function LavieThreadSidebar({
  activeThreadID,
  announce,
  classes,
  collapse,
  collapseRef,
  onNavigate,
  onNewChat,
  tenantID,
  learning,
}: LavieThreadSidebarProps) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const baseID = useId();
  const [query, setQuery] = useState("");
  const [searchTerm, setSearchTerm] = useState("");
  const [now] = useState(() => Date.now());
  const [renaming, setRenaming] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<LavieThread | null>(null);
  const deleted = useRef<string | null>(null);
  const root = useRef<HTMLElement>(null);
  const newChatButton = useRef<HTMLButtonElement>(null);
  const rowMenu = useMenuAfterClose();
  const threads = useLavieThreads(tenantID, searchTerm);
  const update = useUpdateLavieThread(tenantID);
  const hide = useHideLavieThread(tenantID);

  useEffect(() => {
    const timer = window.setTimeout(
      () => setSearchTerm(query.trim()),
      SEARCH_DEBOUNCE_MS,
    );
    return () => window.clearTimeout(timer);
  }, [query]);

  const items = useMemo(() => {
    const byID = new Map<string, LavieThread>();
    for (const page of threads.data?.pages ?? []) {
      for (const item of page.items) byID.set(item.id, item);
    }
    return [...byID.values()];
  }, [threads.data?.pages]);
  const groups = useMemo(() => groupLavieThreads(items, now), [items, now]);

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
    const pinned = thread.pinned_at !== null;
    update.mutate(
      { patch: { pinned: !pinned }, thread },
      {
        onError: () => announce(t("lavie.actionFailed")),
        onSuccess: (saved) =>
          announce(
            t(pinned ? "lavie.unpinned" : "lavie.pinned", {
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

  const handleSearchKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== "Escape") return;
    event.stopPropagation();
    if (query) {
      event.preventDefault();
      setQuery("");
    } else {
      event.currentTarget.blur();
    }
  };

  const handleScroll = (event: UIEvent<HTMLDivElement>) => {
    const element = event.currentTarget;
    if (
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
            {thread.pinned_at && (
              <Pin aria-hidden="true" className="lavie-thread__pin" />
            )}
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

  const searching = searchTerm.length > 0;
  return (
    <nav
      aria-label={t("lavie.historyTitle")}
      className="lavie-history"
      ref={root}
    >
      <div className="lavie-history__top">
        <div className="lavie-history__brand">
          <span aria-hidden="true" className="lavie-history__mark">
            <LavieMark />
          </span>
          <span className="lavie-history__name">{t("lavie.studioName")}</span>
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
        </div>
        <button
          className="lavie-history__new"
          onClick={onNewChat}
          ref={newChatButton}
          type="button"
        >
          <SquarePen aria-hidden="true" />
          <span>{t("lavie.newChat")}</span>
        </button>
        <div className="lavie-history__search">
          <Search aria-hidden="true" />
          <input
            aria-label={t("lavie.searchLabel")}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={handleSearchKeyDown}
            placeholder={t("lavie.searchPlaceholder")}
            type="search"
            value={query}
          />
          {query && (
            <button
              aria-label={t("lavie.searchClear")}
              className="lavie-history__clear"
              onClick={() => setQuery("")}
              type="button"
            >
              <X aria-hidden="true" />
            </button>
          )}
        </div>
        {learning && <LavieLearningButtons learning={learning} />}
      </div>
      <div
        className="lavie-history__scroll scroll-autohide"
        onScroll={handleScroll}
      >
        {classes && <LavieClassSpaces classes={classes} />}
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
          <p className="lavie-history__state">
            {searching ? t("lavie.historyNoMatch") : t("lavie.historyEmpty")}
          </p>
        )}
        {groups.map(({ group, threads: rows }) => (
          <section
            aria-labelledby={`${baseID}-${group}`}
            className="lavie-history__group"
            key={group}
          >
            <h3 className="lavie-history__heading" id={`${baseID}-${group}`}>
              {t(groupLabels[group])}
            </h3>
            <ul className="lavie-history__list">{rows.map(renderRow)}</ul>
          </section>
        ))}
        {threads.isFetchNextPageError && (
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
        {threads.hasNextPage && (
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
          <ArrowLeft aria-hidden="true" />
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
