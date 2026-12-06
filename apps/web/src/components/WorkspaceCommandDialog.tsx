import type { AuthorizedSearchResult } from "@tutorhub/api-client";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@tutorhub/ui";
import {
  Bell,
  Building2,
  CalendarDays,
  CircleHelp,
  CornerDownLeft,
  FileText,
  History,
  MessagesSquare,
  Moon,
  PanelLeft,
  Search,
  Settings,
  Sun,
  Video,
  type LucideIcon,
} from "lucide-react";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type ComponentType,
  type KeyboardEvent,
  type RefObject,
} from "react";
import { useNavigate } from "react-router";
import { isHomeSearchReady, useHomeSearch } from "../app/homeDashboard";
import { useI18n, type TranslationKey } from "../app/i18n";
import { LAVIE_NAVIGATION_ITEM, type NavigationItem } from "../app/routes";
import { LavieMark } from "./LavieMark";
import { ClassroomIcon, HomeSmileIcon, MessagesIcon } from "./SidebarNavIcons";

/**
 * NAV-SIDEBAR-SAAS-04 (ADR-0052 D2): the workspace command menu behind the
 * sidebar search bar and Ctrl/⌘ K. Pages and shell actions filter on the
 * client (case- and Vietnamese-diacritic-insensitive); content comes from the
 * tenant-authorized search (`useHomeSearch`) only for an active, visible
 * workspace and 2+ characters. Loaded lazily by the shell.
 */

type EntryIcon = ComponentType<{
  "aria-hidden"?: "true";
  className?: string;
  strokeWidth?: number;
}>;

interface CommandEntry {
  id: string;
  label: string;
  /** Secondary text: the parent area or the result's context. */
  hint?: string;
  icon: EntryIcon;
  /** Extra words that match (the parent area, kind). */
  keywords?: string;
  run: () => void;
}

interface CommandGroup {
  id: string;
  label: string;
  entries: readonly CommandEntry[];
}

/** Case- and Vietnamese-diacritic-insensitive search key. */
function searchKey(value: string) {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[Đđ]/g, "d")
    .toLowerCase();
}

function matches(entry: CommandEntry, tokens: readonly string[]) {
  if (tokens.length === 0) return true;
  const haystack = searchKey(
    `${entry.label} ${entry.hint ?? ""} ${entry.keywords ?? ""}`,
  );
  return tokens.every((token) => haystack.includes(token));
}

function searchResultPath(item: AuthorizedSearchResult) {
  if (item.kind === "conversation") return `/app/messages/${item.id}`;
  if (item.kind === "file" && item.class_id) {
    return `/app/classrooms/${item.class_id}#class-files-title`;
  }
  return "/app/calendar";
}

const resultIcons: Readonly<
  Record<AuthorizedSearchResult["kind"], LucideIcon>
> = {
  conversation: MessagesSquare,
  file: FileText,
  session: Video,
};

const navigationIcons: Readonly<Record<string, EntryIcon>> = {
  "/app/home": HomeSmileIcon,
  "/app/classrooms": ClassroomIcon,
  "/app/messages": MessagesIcon,
  "/app/messages/lavie": LavieMark,
  "/app/calendar": CalendarDays,
  "/app/workspace": Building2,
  "/app/settings": Settings,
};

const SEARCH_DEBOUNCE_MS = 250;

export interface WorkspaceCommandDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The sidebar's permitted items (`getVisibleNavigationItems`). */
  items: readonly NavigationItem[];
  lavieEnabled: boolean;
  notificationsEnabled: boolean;
  canViewAudit: boolean;
  /** Active, visible workspace to search; absent turns content search off. */
  searchTenantID: string | undefined;
  searchUserID: string | undefined;
  isDark: boolean;
  onToggleTheme: () => void;
  /** Desktop only: the drawer has no collapsed state. */
  canCollapseSidebar: boolean;
  sidebarCollapsed: boolean;
  onToggleSidebar: () => void;
  onOpenHelp: () => void;
  /** Closes the mobile drawer when a page is opened. */
  onNavigate: () => void;
  /**
   * The control that opened the menu (the search bar, or whatever had focus
   * for Ctrl/⌘ K). There is no DialogTrigger, so focus is returned by hand.
   */
  returnFocusRef: RefObject<HTMLElement | null>;
}

/** What closing the menu leads to; decides where focus goes. */
type PendingAction = "help" | "navigate" | null;

export default function WorkspaceCommandDialog({
  open,
  onOpenChange,
  returnFocusRef,
  ...panelProps
}: WorkspaceCommandDialogProps) {
  const { t } = useI18n();
  const pendingAction = useRef<PendingAction>(null);

  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent
        className="workspace-command"
        hideClose
        onCloseAutoFocus={(event) => {
          const pending = pendingAction.current;
          pendingAction.current = null;
          event.preventDefault();
          if (pending === "help") {
            // Help replaces this dialog and returns focus to the opener.
            panelProps.onOpenHelp();
            return;
          }
          if (pending === "navigate") {
            // A new page opened: start from its main content.
            document.getElementById("main-content")?.focus({
              preventScroll: true,
            });
            return;
          }
          const opener = returnFocusRef.current;
          if (opener?.isConnected) opener.focus();
        }}
      >
        <DialogTitle className="visually-hidden">
          {t("command.title")}
        </DialogTitle>
        <DialogDescription className="visually-hidden">
          {t("command.description")}
        </DialogDescription>
        <CommandPanel
          {...panelProps}
          onClose={(action) => {
            pendingAction.current = action;
            onOpenChange(false);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

type CommandPanelProps = Omit<
  WorkspaceCommandDialogProps,
  "open" | "onOpenChange" | "returnFocusRef"
> & {
  onClose: (action: PendingAction) => void;
};

/** Mounted with the dialog content, so every opening starts fresh. */
function CommandPanel({
  items,
  lavieEnabled,
  notificationsEnabled,
  canViewAudit,
  searchTenantID,
  searchUserID,
  isDark,
  onToggleTheme,
  canCollapseSidebar,
  sidebarCollapsed,
  onToggleSidebar,
  onNavigate,
  onClose,
}: CommandPanelProps) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const listID = useId();
  const statusID = useId();
  const optionPrefix = useId();
  const [query, setQuery] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const canSearch = Boolean(searchTenantID && searchUserID);
  const trimmed = query.trim();
  const workspaceReady = canSearch && isHomeSearchReady(trimmed);

  // Content search waits for a short pause in typing.
  useEffect(() => {
    const timer = window.setTimeout(
      () => setSearchQuery(trimmed),
      SEARCH_DEBOUNCE_MS,
    );
    return () => window.clearTimeout(timer);
  }, [trimmed]);

  const search = useHomeSearch({
    query: canSearch ? searchQuery : "",
    tenantID: canSearch ? searchTenantID : undefined,
    userID: canSearch ? searchUserID : undefined,
  });
  const searchSettled = searchQuery === trimmed;

  const openPath = (to: string) => {
    onClose("navigate");
    onNavigate();
    navigate(to);
  };

  function buildGroups(): CommandGroup[] {
    const navigationEntries: CommandEntry[] = [];
    const navLabel = (key: TranslationKey) => t(key);
    for (const item of items) {
      const icon = navigationIcons[item.to] ?? Search;
      if (item.to === "/app/classrooms") {
        const parent = navLabel(item.labelKey);
        const views = [
          ["all", "shell.classesFilter.all", "/app/classrooms"],
          [
            "active",
            "shell.classesFilter.active",
            "/app/classrooms?filter=active",
          ],
          [
            "archived",
            "shell.classesFilter.archived",
            "/app/classrooms?filter=archived",
          ],
        ] as const;
        for (const [id, labelKey, to] of views) {
          navigationEntries.push({
            id: `nav-classrooms-${id}`,
            label: t(labelKey),
            hint: parent,
            icon,
            keywords: parent,
            run: () => openPath(to),
          });
        }
      } else {
        navigationEntries.push({
          id: `nav-${item.to}`,
          label:
            item.to === "/app/settings"
              ? t("shell.accountSettings")
              : navLabel(item.labelKey),
          keywords: navLabel(item.labelKey),
          icon,
          run: () => openPath(item.to),
        });
      }
      if (item.to === "/app/messages" && lavieEnabled) {
        navigationEntries.push({
          id: "nav-lavie",
          label: t(LAVIE_NAVIGATION_ITEM.labelKey),
          icon: LavieMark,
          run: () => openPath(LAVIE_NAVIGATION_ITEM.to),
        });
      }
      if (item.to === "/app/calendar" && notificationsEnabled) {
        navigationEntries.push({
          id: "nav-notifications",
          label: t("nav.notifications"),
          icon: Bell,
          run: () => openPath("/app/notifications"),
        });
      }
      if (item.to === "/app/workspace" && canViewAudit) {
        navigationEntries.push({
          id: "nav-audit",
          label: t("audit.title"),
          hint: navLabel(item.labelKey),
          keywords: navLabel(item.labelKey),
          icon: History,
          run: () => openPath("/app/workspace/audit"),
        });
      }
    }

    const actionEntries: CommandEntry[] = [
      {
        id: "action-theme",
        label: isDark ? t("command.darkOff") : t("command.darkOn"),
        keywords: t("shell.darkMode"),
        icon: isDark ? Sun : Moon,
        run: () => {
          onToggleTheme();
          onClose(null);
        },
      },
    ];
    if (canCollapseSidebar) {
      actionEntries.push({
        id: "action-sidebar",
        label: sidebarCollapsed
          ? t("shell.expandSidebar")
          : t("shell.collapseSidebar"),
        icon: PanelLeft,
        run: () => {
          onToggleSidebar();
          onClose(null);
        },
      });
    }
    actionEntries.push({
      id: "action-help",
      label: t("command.openHelp"),
      keywords: t("shell.help"),
      icon: CircleHelp,
      run: () => onClose("help"),
    });

    const tokens = searchKey(trimmed).split(/\s+/).filter(Boolean);
    const result: CommandGroup[] = [
      {
        id: "navigation",
        label: t("command.groupNavigation"),
        entries: navigationEntries.filter((entry) => matches(entry, tokens)),
      },
      {
        id: "actions",
        label: t("command.groupActions"),
        entries: actionEntries.filter((entry) => matches(entry, tokens)),
      },
    ];
    if (workspaceReady && searchSettled && search.data) {
      result.push({
        id: "workspace",
        label: t("command.groupWorkspace"),
        entries: search.data.items.map((item) => ({
          id: `result-${item.kind}-${item.id}`,
          label: item.title,
          hint:
            item.kind === "conversation"
              ? item.context === "direct"
                ? t("home.search.directConversation")
                : t("home.search.classConversation")
              : item.context,
          icon: resultIcons[item.kind],
          run: () => openPath(searchResultPath(item)),
        })),
      });
    }
    return result.filter((group) => group.entries.length > 0);
  }

  const groups = buildGroups();

  const entries = groups.flatMap((group) => group.entries);
  const active = entries.length
    ? Math.min(activeIndex, entries.length - 1)
    : -1;
  const activeEntry = active >= 0 ? entries[active] : undefined;
  const optionID = (entry: CommandEntry) => `${optionPrefix}-${entry.id}`;
  const activeOptionID = activeEntry ? optionID(activeEntry) : undefined;

  useEffect(() => {
    if (!activeOptionID) return;
    document
      .getElementById(activeOptionID)
      ?.scrollIntoView?.({ block: "nearest" });
  }, [activeOptionID]);

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!entries.length) return;
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActiveIndex((active + step + entries.length) % entries.length);
    } else if (event.key === "Home" && entries.length && event.ctrlKey) {
      event.preventDefault();
      setActiveIndex(0);
    } else if (event.key === "End" && entries.length && event.ctrlKey) {
      event.preventDefault();
      setActiveIndex(entries.length - 1);
    } else if (event.key === "Enter") {
      event.preventDefault();
      activeEntry?.run();
    }
  };

  let workspaceStatus: string | null = null;
  let workspaceError = false;
  if (canSearch) {
    if (!workspaceReady) {
      workspaceStatus = t("command.workspaceHint");
    } else if (!searchSettled || search.isPending) {
      workspaceStatus = t("command.workspaceLoading");
    } else if (search.isError) {
      workspaceStatus = t("command.workspaceError");
      workspaceError = true;
    } else if (search.data.items.length === 0) {
      workspaceStatus = t("command.workspaceEmpty", { query: trimmed });
    }
  }
  // Nothing listed at all: say so, next to the workspace search status.
  const noLocalMatches = trimmed.length > 0 && entries.length === 0;

  return (
    <>
      <div className="workspace-command__field">
        <Search
          aria-hidden="true"
          className="workspace-command__field-icon"
          strokeWidth={2}
        />
        <input
          aria-activedescendant={activeOptionID}
          aria-autocomplete="list"
          aria-controls={listID}
          aria-describedby={statusID}
          aria-expanded={entries.length > 0}
          aria-label={t("command.inputLabel")}
          autoComplete="off"
          className="workspace-command__input"
          maxLength={100}
          onChange={(event) => {
            setQuery(event.target.value);
            setActiveIndex(0);
          }}
          onKeyDown={onKeyDown}
          placeholder={t("command.placeholder")}
          role="combobox"
          spellCheck={false}
          type="text"
          value={query}
        />
        <button
          aria-label={t("command.close")}
          className="workspace-command__esc"
          onClick={() => onClose(null)}
          type="button"
        >
          Esc
        </button>
      </div>

      {/* Options take no focus (aria-activedescendant), so the scrolling
          region itself is focusable for keyboard scrolling (WCAG 2.1.1). */}
      <div
        aria-label={t("command.results")}
        className="workspace-command__body scroll-autohide"
        role="group"
        tabIndex={0}
      >
        <div
          aria-label={t("command.title")}
          className="workspace-command__list"
          id={listID}
          role="listbox"
        >
          {groups.map((group) => {
            const labelID = `${listID}-${group.id}`;
            return (
              <div
                aria-labelledby={labelID}
                className="workspace-command__group"
                key={group.id}
                role="group"
              >
                <div
                  className="workspace-command__group-label"
                  id={labelID}
                  role="presentation"
                >
                  {group.label}
                </div>
                {group.entries.map((entry) => {
                  const index = entries.indexOf(entry);
                  const Icon = entry.icon;
                  return (
                    <div
                      aria-selected={index === active}
                      className="workspace-command__option"
                      data-active={index === active ? "true" : undefined}
                      id={optionID(entry)}
                      key={entry.id}
                      onClick={() => entry.run()}
                      // Keep focus (and the caret) in the search field.
                      onMouseDown={(event) => event.preventDefault()}
                      onMouseMove={() => {
                        if (index !== active) setActiveIndex(index);
                      }}
                      role="option"
                    >
                      <Icon
                        aria-hidden="true"
                        className="workspace-command__option-icon"
                        strokeWidth={1.8}
                      />
                      <span className="workspace-command__option-label">
                        {entry.label}
                      </span>
                      {entry.hint && (
                        <span className="workspace-command__option-hint">
                          {entry.hint}
                        </span>
                      )}
                      <CornerDownLeft
                        aria-hidden="true"
                        className="workspace-command__option-enter"
                        strokeWidth={1.8}
                      />
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>

        <div
          aria-live="polite"
          className="workspace-command__status"
          id={statusID}
        >
          {noLocalMatches && (
            <p className="workspace-command__empty">
              {t("command.noMatches", { query: trimmed })}
            </p>
          )}
          {workspaceStatus && (
            <p
              className="workspace-command__note"
              data-tone={workspaceError ? "error" : undefined}
            >
              <span>{workspaceStatus}</span>
              {workspaceError && (
                <button
                  className="workspace-command__retry"
                  onClick={() => void search.refetch()}
                  type="button"
                >
                  {t("state.retry")}
                </button>
              )}
            </p>
          )}
        </div>
      </div>

      <p aria-hidden="true" className="workspace-command__footer">
        {t("command.hint")}
      </p>
    </>
  );
}
