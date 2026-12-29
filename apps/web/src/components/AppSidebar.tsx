/* eslint-disable react-refresh/only-export-components -- The shell shares the collapsed-preference helpers with this component. */

import {
  Menu,
  MenuContent,
  MenuItem,
  MenuLabel,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuTrigger,
  Tooltip,
  TooltipProvider,
} from "@tutorhub/ui";
import {
  Bell,
  Building2,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronsUpDown,
  Circle,
  CircleHelp,
  LogOut,
  Moon,
  Search,
  Settings,
  Sun,
  UserRound,
  X,
} from "lucide-react";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type ComponentType,
  type ReactElement,
  type ReactNode,
} from "react";
import { Link, NavLink, useLocation } from "react-router";
import { shortcutModifier, useI18n, type TranslationKey } from "../app/i18n";
import {
  isLaviePath,
  LAVIE_NAVIGATION_ITEM,
  type NavigationItem,
} from "../app/routes";
import type { SidebarCount, SidebarCounts } from "../app/sidebarCounts";
import { useTheme } from "../app/theme";
import { LavieMark } from "./LavieMark";
import { SidebarToggleIcon } from "./SidebarToggleIcon";
import { ClassroomIcon, HomeSmileIcon, MessagesIcon } from "./SidebarNavIcons";
import { UserAvatar } from "./UserAvatar";

/**
 * NAV-SIDEBAR-SAAS-01: modern SaaS sidebar (workspace switcher on top, grouped
 * icon + label items, desktop icon-rail collapse, mobile drawer). Which items
 * show is still decided by `getVisibleNavigationItems`; this file only groups
 * and renders them. NAV-SIDEBAR-SAAS-02: white SaaS workspace popover and the
 * SaaS studio-style collapse glyph. NAV-SIDEBAR-SAAS-03: the collapse toggle sits
 * beside the workspace card; on the icon rail the logo itself expands the
 * sidebar (the toggle glyph shows through on hover/focus), the active item is
 * a white card and the account row carries a connection dot.
 * NAV-SIDEBAR-SAAS-04 (ADR-0052): search bar (Ctrl/⌘ K), counts and badges,
 * the Classrooms sub-navigation, Help and Dark mode rows, and the account
 * menu at the foot. The component stays provider-free: counts, sign-out and
 * the shell's dialogs arrive as props.
 */

/**
 * UI-only flag (no user data), so it is global rather than per tenant/user.
 * The default (expanded) state is never written.
 */
export const SIDEBAR_COLLAPSED_KEY = "tutorhub.sidebar-collapsed";

/**
 * UI-only flag: "1" keeps the Classrooms sub-items open, "0" closed. Without
 * it they open only on Classrooms pages.
 */
export const SIDEBAR_CLASSES_OPEN_KEY = "tutorhub.sidebar-classes-open";

/**
 * TutorHub logo (white bezel) downscaled from `images/auth/logomoi.png`
 * (sign-in page and favicon, 512px / 455KB): the 64px copy for 1x screens,
 * the 128px copy (also used by the loading screen) for 2x at 36px.
 */
const BRAND_LOGO_SRC = "/images/brand/tutorhub-logo-64.png";
const BRAND_LOGO_SRCSET =
  "/images/brand/tutorhub-logo-64.png 1x, /images/brand/tutorhub-logo-128.png 2x";

function BrandLogo({
  className = "app-switcher__logo",
}: {
  className?: string;
}) {
  return (
    <img
      alt=""
      className={className}
      decoding="async"
      draggable={false}
      height={36}
      src={BRAND_LOGO_SRC}
      srcSet={BRAND_LOGO_SRCSET}
      width={36}
    />
  );
}

export function readSidebarCollapsed() {
  try {
    return window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === "1";
  } catch {
    return false;
  }
}

export function writeSidebarCollapsed(collapsed: boolean) {
  try {
    if (collapsed) {
      window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, "1");
    } else {
      window.localStorage.removeItem(SIDEBAR_COLLAPSED_KEY);
    }
  } catch {
    // Storage can be unavailable (private mode, blocked site data).
  }
}

function readClassesOpen(): boolean | null {
  try {
    const value = window.localStorage.getItem(SIDEBAR_CLASSES_OPEN_KEY);
    return value === "1" ? true : value === "0" ? false : null;
  } catch {
    return null;
  }
}

function writeClassesOpen(open: boolean) {
  try {
    window.localStorage.setItem(SIDEBAR_CLASSES_OPEN_KEY, open ? "1" : "0");
  } catch {
    // Storage can be unavailable (private mode, blocked site data).
  }
}

interface NavigationGroupDefinition {
  id: string;
  labelKey?: TranslationKey;
  paths: readonly string[];
}

const navigationGroupDefinitions: readonly NavigationGroupDefinition[] = [
  { id: "main", paths: ["/app/home"] },
  {
    id: "learning",
    labelKey: "shell.navGroup.learning",
    paths: ["/app/classrooms", "/app/messages", "/app/calendar"],
  },
  {
    id: "manage",
    labelKey: "shell.navGroup.manage",
    paths: ["/app/workspace", "/app/settings"],
  },
];

/** A Lucide icon, or the Lavie brand mark, which takes the same props. */
type NavigationIcon = ComponentType<{
  "aria-hidden"?: "true";
  className?: string;
  strokeWidth?: number;
}>;

const navigationIcons: Readonly<Record<string, NavigationIcon>> = {
  "/app/home": HomeSmileIcon,
  "/app/classrooms": ClassroomIcon,
  "/app/messages": MessagesIcon,
  // Literal on purpose: routes.tsx imports this module through AppShell,
  // so its exports are not initialised while this map is built.
  "/app/messages/lavie": LavieMark,
  "/app/calendar": CalendarDays,
  "/app/workspace": Building2,
  "/app/settings": Settings,
};

interface NavigationGroup {
  id: string;
  labelKey?: TranslationKey;
  items: readonly NavigationItem[];
}

/**
 * Groups already-filtered items, keeping their order. A group left empty by
 * the permission filter is dropped together with its label; an item no group
 * claims falls back to the first (unlabelled) group. LAVIE-UI-REDESIGN-01:
 * with `lavie` the Lavie AI studio follows Messages (never without it).
 */
function groupNavigationItems(
  items: readonly NavigationItem[],
  lavie: boolean,
): NavigationGroup[] {
  const claimed = new Set(
    navigationGroupDefinitions.flatMap((group) => group.paths),
  );
  return navigationGroupDefinitions
    .map((group, index) => ({
      id: group.id,
      labelKey: group.labelKey,
      items: items
        .filter(
          (item) =>
            group.paths.includes(item.to) ||
            (index === 0 && !claimed.has(item.to)),
        )
        .flatMap((item) =>
          lavie && item.to === "/app/messages"
            ? [item, LAVIE_NAVIGATION_ITEM]
            : [item],
        ),
    }))
    .filter((group) => group.items.length > 0);
}

export interface WorkspaceOption {
  id: string;
  name: string;
}

export interface WorkspaceSwitcherProps {
  activeTenant: WorkspaceOption | null | undefined;
  options: readonly WorkspaceOption[];
  isPending: boolean;
  onSelect: (tenantID: string) => void;
}

const MONOGRAM_CHARACTER = /[\p{L}\p{N}]/u;

/** First letter or digit of a name (whole code point), for the row badge. */
function workspaceMonogram(name: string, locale: string) {
  const character = Array.from(name.normalize("NFC")).find((candidate) =>
    MONOGRAM_CHARACTER.test(candidate),
  );
  return character ? character.toLocaleUpperCase(locale) : "#";
}

/**
 * NAV-SIDEBAR-SAAS-02: "TutorHub" is the title and the active workspace the
 * subtitle. With two or more workspaces the face is a menu button that opens
 * a portalled white popover (never clipped by the sidebar's overflow).
 * NAV-SIDEBAR-SAAS-03: only the expanded sidebar and the mobile drawer show
 * it; the icon rail puts the logo-shaped expand button in its place.
 */
export function WorkspaceSwitcher({
  activeTenant,
  options,
  isPending,
  onSelect,
}: WorkspaceSwitcherProps) {
  const { language, t } = useI18n();
  const [menuOpen, setMenuOpen] = useState(false);
  // Radix focuses a row on hover too, so `:focus-visible` cannot tell mouse
  // from keyboard: the last input decides whether rows get a focus ring.
  const [menuInput, setMenuInput] = useState<"keyboard" | "pointer">("pointer");

  if (!activeTenant) {
    const chooseLabel = t("shell.chooseWorkspace");
    return (
      <div className="workspace-select app-switcher app-switcher--empty">
        <Link
          aria-label={chooseLabel}
          className="app-switcher__choose"
          title={chooseLabel}
          to="/app/home"
        >
          <BrandLogo />
          <span className="app-switcher__text">
            <strong>{t("brand.product")}</strong>
            <small>{chooseLabel}</small>
          </span>
        </Link>
      </div>
    );
  }

  const canSwitch = options.length > 1;

  if (!canSwitch) {
    return (
      <div className="workspace-select app-switcher app-switcher--static">
        <BrandLogo />
        <span className="app-switcher__text">
          <strong>{t("brand.product")}</strong>
          <small title={activeTenant.name}>
            <span className="visually-hidden">
              {t("workspace.activeLabel")}:{" "}
            </span>
            {activeTenant.name}
          </small>
        </span>
      </div>
    );
  }

  const triggerLabel = `${t("workspace.activeLabel")}: ${activeTenant.name}`;
  const isOpen = menuOpen && !isPending;

  return (
    <div
      className={`workspace-select app-switcher app-switcher--interactive${isOpen ? " app-switcher--open" : ""}${isPending ? " app-switcher--busy" : ""}`}
    >
      <Menu onOpenChange={setMenuOpen} open={isOpen}>
        {/* `aria-expanded` (not `data-state`) styles the open face. */}
        <MenuTrigger asChild>
          <button
            aria-busy={isPending || undefined}
            aria-label={triggerLabel}
            className="app-switcher__trigger"
            disabled={isPending}
            onKeyDown={() => setMenuInput("keyboard")}
            onPointerDown={() => setMenuInput("pointer")}
            type="button"
          >
            <BrandLogo />
            <span className="app-switcher__text">
              <strong>{t("brand.product")}</strong>
              <small title={activeTenant.name}>{activeTenant.name}</small>
            </span>
            <ChevronsUpDown
              aria-hidden="true"
              className="app-switcher__chevron"
              strokeWidth={1.75}
            />
          </button>
        </MenuTrigger>
        <MenuContent
          align="start"
          className="app-switcher-menu"
          collisionPadding={12}
          data-input={menuInput}
          loop
          onKeyDown={() => setMenuInput("keyboard")}
          onPointerMove={(event) => {
            if (event.pointerType !== "touch") setMenuInput("pointer");
          }}
          side="bottom"
          sideOffset={6}
        >
          <MenuLabel className="app-switcher-menu__label">
            {t("workspace.menuLabel")}
          </MenuLabel>
          <MenuRadioGroup
            className="app-switcher-menu__list"
            onValueChange={(tenantID) => {
              // Picking the active workspace again only closes the menu.
              if (tenantID !== activeTenant.id) onSelect(tenantID);
            }}
            value={activeTenant.id}
          >
            {options.map((tenant) => {
              const isActive = tenant.id === activeTenant.id;
              return (
                <MenuRadioItem
                  className="app-switcher-menu__item"
                  key={tenant.id}
                  value={tenant.id}
                >
                  <span
                    aria-hidden="true"
                    className="app-switcher-menu__monogram"
                  >
                    {workspaceMonogram(tenant.name, language)}
                  </span>
                  <span className="app-switcher-menu__name" title={tenant.name}>
                    {tenant.name}
                  </span>
                  {isActive && (
                    <Check
                      aria-hidden="true"
                      className="app-switcher-menu__check"
                      strokeWidth={2.25}
                    />
                  )}
                </MenuRadioItem>
              );
            })}
          </MenuRadioGroup>
        </MenuContent>
      </Menu>
    </div>
  );
}

/** "12", or "20+" when more pages exist. */
function countLabel(count: SidebarCount) {
  return `${count.count}${count.more ? "+" : ""}`;
}

/** Unread badges stop at "99+". */
function unreadLabel(count: SidebarCount) {
  return count.more || count.count > 99 ? "99+" : String(count.count);
}

interface SidebarLinkProps {
  item: NavigationItem;
  collapsed: boolean;
  onNavigate: () => void;
  /**
   * Set when NavLink's prefix match would be wrong: Messages is not current
   * inside the Lavie AI studio (`/app/messages/lavie*`), which has its own
   * item, and Classrooms hands `aria-current` to its matching sub-link.
   */
  current?: boolean;
  /** Draws the current-page card without `aria-current` (a sub-link has it). */
  active?: boolean;
  /** Pill, badge or tag shown on the expanded row; decorative. */
  meta?: ReactNode;
  /** Red dot on the icon rail (unread messages). */
  dot?: boolean;
  /**
   * Spoken after the name through `aria-describedby`, so the meta never
   * changes the link's accessible name.
   */
  description?: string;
  className?: string;
}

function SidebarLink({
  item,
  collapsed,
  onNavigate,
  current,
  active,
  meta,
  dot = false,
  description,
  className,
}: SidebarLinkProps) {
  const { t } = useI18n();
  const descriptionID = useId();
  const Icon = navigationIcons[item.to] ?? Circle;
  const label = t(item.labelKey);
  const linkClassName = className
    ? `app-navigation__link ${className}`
    : "app-navigation__link";
  const describedBy = description ? descriptionID : undefined;
  const content = (
    <>
      <Icon
        aria-hidden="true"
        className="app-navigation__icon"
        strokeWidth={1.8}
      />
      <span className="app-navigation__text">{label}</span>
      {meta && !collapsed && meta}
      {dot && collapsed && (
        <span aria-hidden="true" className="app-navigation__dot" />
      )}
    </>
  );
  const link =
    current === undefined ? (
      // A string className on purpose: the collapsed-rail Tooltip trigger
      // (Radix Slot) joins classNames as strings and would break a className
      // function. The active state is styled from `aria-current="page"`.
      <NavLink
        aria-describedby={describedBy}
        className={linkClassName}
        data-active={active ? "true" : undefined}
        onClick={onNavigate}
        title={collapsed ? undefined : label}
        to={item.to}
      >
        {content}
      </NavLink>
    ) : (
      <Link
        aria-current={current ? "page" : undefined}
        aria-describedby={describedBy}
        className={linkClassName}
        data-active={active ? "true" : undefined}
        onClick={onNavigate}
        title={collapsed ? undefined : label}
        to={item.to}
      >
        {content}
      </Link>
    );

  return (
    <>
      {collapsed ? (
        <Tooltip content={label} side="right">
          {link}
        </Tooltip>
      ) : (
        link
      )}
      {description && (
        // `hidden` keeps the text out of the reading order; it is still the
        // link's accessible description.
        <span className="visually-hidden" hidden id={descriptionID}>
          {description}
        </span>
      )}
    </>
  );
}

type ClassesFilter = "all" | "active" | "archived";

const classesSubItems: readonly {
  filter: ClassesFilter;
  labelKey: TranslationKey;
  to: string;
}[] = [
  { filter: "all", labelKey: "shell.classesFilter.all", to: "/app/classrooms" },
  {
    filter: "active",
    labelKey: "shell.classesFilter.active",
    to: "/app/classrooms?filter=active",
  },
  {
    filter: "archived",
    labelKey: "shell.classesFilter.archived",
    to: "/app/classrooms?filter=archived",
  },
];

/** The sub-link matching the class list URL, if any (`?filter=`). */
function currentClassesFilter(
  pathname: string,
  search: string,
): ClassesFilter | null {
  if (pathname !== "/app/classrooms") return null;
  const filter = new URLSearchParams(search).get("filter");
  if (!filter || filter === "all") return "all";
  return filter === "active" || filter === "archived" ? filter : null;
}

interface ClassroomsNavItemProps {
  item: NavigationItem;
  collapsed: boolean;
  count: SidebarCount | null;
  open: boolean;
  onToggle: () => void;
  onNavigate: () => void;
}

/**
 * Classrooms: the primary link keeps its plain name; a sibling disclosure
 * button (never nested in the link) shows the All / Active / Archived views
 * synced with the class list's `?filter=`.
 */
function ClassroomsNavItem({
  item,
  collapsed,
  count,
  open,
  onToggle,
  onNavigate,
}: ClassroomsNavItemProps) {
  const { t } = useI18n();
  const { pathname, search } = useLocation();
  const listID = useId();
  const onClassrooms =
    pathname === "/app/classrooms" || pathname.startsWith("/app/classrooms/");
  const subVisible = !collapsed && open;
  const subCurrent = currentClassesFilter(pathname, search);
  // `aria-current` sits on exactly one link: the visible sub-link matching
  // the URL, otherwise the Classrooms link itself.
  const parentCurrent = onClassrooms && (!subVisible || subCurrent === null);

  return (
    <li
      className="app-navigation__item app-navigation__item--group"
      data-open={subVisible ? "true" : undefined}
    >
      <div className="app-navigation__row">
        <SidebarLink
          active={onClassrooms}
          className="app-navigation__link--parent"
          collapsed={collapsed}
          current={parentCurrent}
          description={
            count
              ? t("shell.classesCount", { count: countLabel(count) })
              : undefined
          }
          item={item}
          meta={
            count ? (
              <span aria-hidden="true" className="app-navigation__count">
                {countLabel(count)}
              </span>
            ) : undefined
          }
          onNavigate={onNavigate}
        />
        {!collapsed && (
          <button
            aria-controls={listID}
            aria-expanded={open}
            aria-label={t("shell.classesFilters")}
            className="app-navigation__disclosure"
            onClick={onToggle}
            type="button"
          >
            <ChevronDown
              aria-hidden="true"
              className="app-navigation__chevron"
              strokeWidth={2}
            />
          </button>
        )}
      </div>
      {!collapsed && (
        <ul className="app-navigation__sublist" hidden={!open} id={listID}>
          {classesSubItems.map((subItem) => {
            const isCurrent = subCurrent === subItem.filter;
            return (
              <li key={subItem.filter}>
                <Link
                  aria-current={isCurrent ? "page" : undefined}
                  className="app-navigation__sublink"
                  onClick={onNavigate}
                  to={subItem.to}
                >
                  {t(subItem.labelKey)}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </li>
  );
}

export interface AppSidebarProps {
  items: readonly NavigationItem[];
  /** True while the sidebar renders as the mobile drawer (≤ 680px). */
  isCompact: boolean;
  /** Mobile drawer state; ignored on wider screens. */
  isOpen: boolean;
  /** `restoreFocus` returns focus to the drawer toggle (Esc, backdrop, ×). */
  onClose: (restoreFocus: boolean) => void;
  workspaceSwitcher: ReactElement;
  displayName: string;
  roleLabel: string;
  /**
   * LAVIE-UI-REDESIGN-01: the workspace has `lavie_ai` on (fail closed: the
   * shell passes false while capabilities load or fail).
   */
  lavieEnabled?: boolean;
  /**
   * NAV-SIDEBAR-SAAS-03: browser connectivity (`useOnlineStatus`), shown as
   * the dot on the account avatar: green online, grey offline.
   */
  isOnline?: boolean;
  /**
   * NAV-SIDEBAR-SAAS-04: desktop collapse state when the shell owns it
   * (Ctrl/⌘ B, command menu). Without it the sidebar keeps its own.
   */
  collapsed?: boolean;
  onCollapsedChange?: (collapsed: boolean) => void;
  /** Tenant-scoped counts (`useSidebarCounts`); hidden when absent. */
  counts?: SidebarCounts;
  /** Opens the workspace command menu; the search bar shows only with it. */
  onOpenSearch?: () => void;
  /** Opens Help & shortcuts, returning focus to `opener` afterwards. */
  onOpenHelp?: (opener: HTMLElement | null) => void;
  helpOpen?: boolean;
  /** Shown in the account menu summary. */
  accountEmail?: string | null;
  /** Optional profile photo URL for the signed-in user. */
  avatarUrl?: string | null;
  /** The workspace has in-app notifications on. */
  notificationsEnabled?: boolean;
  onSignOut?: () => void;
}

export function AppSidebar({
  items,
  isCompact,
  isOpen,
  onClose,
  workspaceSwitcher,
  displayName,
  roleLabel,
  lavieEnabled = false,
  isOnline = true,
  collapsed: collapsedProp,
  onCollapsedChange,
  counts,
  onOpenSearch,
  onOpenHelp,
  helpOpen = false,
  accountEmail,
  avatarUrl,
  notificationsEnabled = false,
  onSignOut,
}: AppSidebarProps) {
  const { language, setLanguage, t } = useI18n();
  const { isDark, toggleTheme } = useTheme();
  const { pathname } = useLocation();
  const [ownCollapsed, setOwnCollapsed] = useState(readSidebarCollapsed);
  const collapsedPreference = collapsedProp ?? ownCollapsed;
  const collapsed = collapsedPreference && !isCompact;
  const drawerActive = isOpen && isCompact;
  const sidebarID = useId();
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  // The collapse and expand buttons swap on toggle; keyboard focus follows.
  const toggleButtonRef = useRef<HTMLButtonElement>(null);
  const refocusToggle = useRef(false);
  const onCloseRef = useRef(onClose);
  const footerRef = useRef<HTMLButtonElement>(null);
  const helpRequested = useRef(false);
  const [classesOpenPreference, setClassesOpenPreference] =
    useState(readClassesOpen);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [menuInput, setMenuInput] = useState<"keyboard" | "pointer">("pointer");
  const groups = groupNavigationItems(items, lavieEnabled);
  const onLavie = lavieEnabled && isLaviePath(pathname);
  // Inside the Lavie studio only its own item is current, not Messages.
  const messagesCurrent = lavieEnabled
    ? !onLavie &&
      (pathname === "/app/messages" || pathname.startsWith("/app/messages/"))
    : undefined;
  const onClassrooms =
    pathname === "/app/classrooms" || pathname.startsWith("/app/classrooms/");
  const classesOpen = onClassrooms
    ? classesOpenPreference !== false
    : classesOpenPreference === true;
  const modifier = shortcutModifier();

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (!drawerActive) return undefined;
    closeButtonRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) {
        event.preventDefault();
        onCloseRef.current(true);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [drawerActive]);

  useEffect(() => {
    if (!refocusToggle.current) return;
    refocusToggle.current = false;
    toggleButtonRef.current?.focus();
  }, [collapsed]);

  /**
   * `fromKeyboard` (a click with `detail === 0`: Enter/Space) moves focus to
   * the button that replaces the pressed one; a mouse click leaves it, so
   * the new button's tooltip does not pop up away from the pointer.
   */
  const toggleCollapsed = (fromKeyboard: boolean) => {
    const next = !collapsedPreference;
    refocusToggle.current = fromKeyboard;
    if (onCollapsedChange) {
      onCollapsedChange(next);
    } else {
      writeSidebarCollapsed(next);
      setOwnCollapsed(next);
    }
  };

  const toggleClasses = () => {
    const next = !classesOpen;
    writeClassesOpen(next);
    setClassesOpenPreference(next);
  };

  const navigate = () => onClose(false);

  const collapseLabel = collapsed
    ? t("shell.expandSidebar")
    : t("shell.collapseSidebar");
  const collapseHint = t(
    collapsed ? "shell.expandSidebarHint" : "shell.collapseSidebarHint",
    { shortcut: `${modifier.label}+B` },
  );
  const sidebarShortcut = isCompact ? undefined : `${modifier.aria}+B`;
  const statusLabel = isOnline
    ? t("shell.presence.online")
    : t("shell.presence.offline");

  const renderItem = (item: NavigationItem) => {
    if (item.to === "/app/classrooms") {
      return (
        <ClassroomsNavItem
          collapsed={collapsed}
          count={counts?.classes ?? null}
          item={item}
          key={item.to}
          onNavigate={navigate}
          onToggle={toggleClasses}
          open={classesOpen}
        />
      );
    }
    let meta: ReactNode;
    let description: string | undefined;
    let dot = false;
    if (item.to === "/app/messages" && counts?.messagesUnread) {
      const label = unreadLabel(counts.messagesUnread);
      meta = (
        <span aria-hidden="true" className="app-navigation__badge">
          {label}
        </span>
      );
      description = t("shell.unreadBadge", { count: label });
      dot = true;
    } else if (item.to === LAVIE_NAVIGATION_ITEM.to) {
      meta = (
        <span aria-hidden="true" className="app-navigation__tag">
          {t("shell.newTag")}
        </span>
      );
      description = t("shell.newTagDescription");
    } else if (item.to === "/app/calendar" && counts?.upcoming) {
      const label = countLabel(counts.upcoming);
      meta = (
        <span aria-hidden="true" className="app-navigation__count">
          {label}
        </span>
      );
      description = t("shell.upcomingCount", { count: label });
    }
    return (
      <li className="app-navigation__item" key={item.to}>
        <SidebarLink
          collapsed={collapsed}
          current={item.to === "/app/messages" ? messagesCurrent : undefined}
          description={description}
          dot={dot}
          item={item}
          meta={meta}
          onNavigate={navigate}
        />
      </li>
    );
  };

  const searchButton = onOpenSearch ? (
    <button
      aria-haspopup="dialog"
      aria-keyshortcuts={onLavie ? undefined : `${modifier.aria}+K`}
      aria-label={t("shell.search")}
      className="app-sidebar__search"
      onClick={onOpenSearch}
      type="button"
    >
      <Search
        aria-hidden="true"
        className="app-sidebar__search-icon"
        strokeWidth={2}
      />
      {!collapsed && (
        <>
          <span className="app-sidebar__search-text">
            {t("shell.searchPlaceholder")}
          </span>
          <kbd aria-hidden="true" className="app-sidebar__kbd">
            {modifier.label} K
          </kbd>
        </>
      )}
    </button>
  ) : null;

  const helpButton = onOpenHelp ? (
    <button
      aria-expanded={helpOpen}
      aria-haspopup="dialog"
      className="app-sidebar__utility-button"
      data-active={helpOpen ? "true" : undefined}
      onClick={(event) => onOpenHelp(event.currentTarget)}
      type="button"
    >
      <CircleHelp
        aria-hidden="true"
        className="app-navigation__icon"
        strokeWidth={1.8}
      />
      <span className="app-sidebar__utility-text">{t("shell.help")}</span>
    </button>
  ) : null;

  const ThemeIcon = isDark ? Sun : Moon;
  const themeSwitch = (
    <button
      aria-checked={isDark}
      aria-label={t("shell.darkMode")}
      className="app-sidebar__utility-button app-sidebar__theme"
      onClick={toggleTheme}
      role="switch"
      type="button"
    >
      <ThemeIcon
        aria-hidden="true"
        className="app-navigation__icon"
        strokeWidth={1.8}
      />
      <span aria-hidden="true" className="app-sidebar__utility-text">
        {t("shell.darkMode")}
      </span>
      {!collapsed && (
        <span aria-hidden="true" className="app-sidebar__switch">
          <span className="app-sidebar__switch-knob" />
        </span>
      )}
    </button>
  );

  const footerButton = (
    <button
      className="app-sidebar__footer"
      onKeyDown={() => setMenuInput("keyboard")}
      onPointerDown={() => setMenuInput("pointer")}
      ref={footerRef}
      type="button"
    >
      <span className="app-sidebar__avatar-frame">
        <UserAvatar className="app-sidebar__avatar" size="sm" src={avatarUrl} />
        <span
          aria-hidden="true"
          className="app-sidebar__status"
          data-online={isOnline ? "true" : "false"}
        />
      </span>
      <span className="app-sidebar__identity">
        <span className="app-sidebar__role">{roleLabel}</span>
        <strong title={displayName}>{displayName}</strong>
        <span className="visually-hidden">{statusLabel}</span>
      </span>
      {!collapsed && (
        <ChevronsUpDown
          aria-hidden="true"
          className="app-sidebar__footer-chevron"
          strokeWidth={2}
        />
      )}
    </button>
  );

  const accountMenu = (
    <Menu onOpenChange={setAccountMenuOpen} open={accountMenuOpen}>
      {collapsed ? (
        <Tooltip content={`${displayName} · ${statusLabel}`} side="right">
          <MenuTrigger asChild>{footerButton}</MenuTrigger>
        </Tooltip>
      ) : (
        <MenuTrigger asChild>{footerButton}</MenuTrigger>
      )}
      <MenuContent
        align="start"
        aria-label={t("shell.accountMenu")}
        // Radix names the menu after its trigger (the whole identity row);
        // the short "Account" name reads better.
        aria-labelledby={undefined}
        className="app-switcher-menu app-account-menu"
        collisionPadding={12}
        data-input={menuInput}
        loop
        onCloseAutoFocus={() => {
          // Help opens once the menu has handed focus back to its trigger,
          // so the dialog returns focus there when it closes.
          if (!helpRequested.current) return;
          helpRequested.current = false;
          onOpenHelp?.(footerRef.current);
        }}
        onKeyDown={() => setMenuInput("keyboard")}
        onPointerMove={(event) => {
          if (event.pointerType !== "touch") setMenuInput("pointer");
        }}
        side={collapsed ? "right" : "top"}
        sideOffset={8}
      >
        <MenuLabel className="app-account-menu__summary">
          <UserAvatar
            className="app-account-menu__avatar"
            size="sm"
            src={avatarUrl}
          />
          <span className="app-account-menu__identity">
            <span className="app-account-menu__name">{displayName}</span>
            {accountEmail && (
              <span className="app-account-menu__email" title={accountEmail}>
                {accountEmail}
              </span>
            )}
            <span className="app-account-menu__meta">
              <span
                aria-hidden="true"
                className="app-account-menu__presence"
                data-online={isOnline ? "true" : "false"}
              />
              {roleLabel} · {statusLabel}
            </span>
          </span>
        </MenuLabel>
        <MenuSeparator className="app-account-menu__separator" />
        <MenuItem asChild className="app-account-menu__item">
          <Link onClick={navigate} to="/app/settings">
            <UserRound aria-hidden="true" />
            {t("shell.accountSettings")}
          </Link>
        </MenuItem>
        {notificationsEnabled && (
          <MenuItem asChild className="app-account-menu__item">
            <Link onClick={navigate} to="/app/notifications">
              <Bell aria-hidden="true" />
              {t("nav.notifications")}
            </Link>
          </MenuItem>
        )}
        <MenuSeparator className="app-account-menu__separator" />
        <MenuLabel className="app-switcher-menu__label">
          {t("shell.language")}
        </MenuLabel>
        <MenuRadioGroup
          onValueChange={(value) => setLanguage(value === "en" ? "en" : "vi")}
          value={language}
        >
          <MenuRadioItem
            className="app-account-menu__item app-account-menu__radio"
            lang="vi"
            value="vi"
          >
            Tiếng Việt
            {language === "vi" && (
              <Check
                aria-hidden="true"
                className="app-switcher-menu__check"
                strokeWidth={2.25}
              />
            )}
          </MenuRadioItem>
          <MenuRadioItem
            className="app-account-menu__item app-account-menu__radio"
            lang="en"
            value="en"
          >
            English
            {language === "en" && (
              <Check
                aria-hidden="true"
                className="app-switcher-menu__check"
                strokeWidth={2.25}
              />
            )}
          </MenuRadioItem>
        </MenuRadioGroup>
        {onOpenHelp && (
          <>
            <MenuSeparator className="app-account-menu__separator" />
            <MenuItem
              className="app-account-menu__item"
              onSelect={() => {
                helpRequested.current = true;
              }}
            >
              <CircleHelp aria-hidden="true" />
              {t("shell.helpAndShortcuts")}
            </MenuItem>
          </>
        )}
        {onSignOut && (
          <>
            <MenuSeparator className="app-account-menu__separator" />
            <MenuItem className="app-account-menu__item" onSelect={onSignOut}>
              <LogOut aria-hidden="true" />
              {t("auth.signOut")}
            </MenuItem>
          </>
        )}
      </MenuContent>
    </Menu>
  );

  // Own provider: the shell must not depend on an outer TooltipProvider.
  return (
    <TooltipProvider delayDuration={350}>
      {drawerActive && (
        <div
          aria-hidden="true"
          className="app-sidebar-backdrop"
          data-testid="app-sidebar-backdrop"
          onClick={() => onClose(true)}
        />
      )}
      <aside
        aria-label={t("shell.navigation")}
        className={`app-sidebar${isOpen ? " app-sidebar--open" : ""}${collapsed ? " app-sidebar--collapsed" : ""}`}
        id={sidebarID}
      >
        <div className="app-sidebar__header">
          {collapsed ? (
            // Icon rail: the logo is the expand button; hover or keyboard
            // focus swaps it for the toggle glyph so the action is visible.
            <Tooltip content={collapseHint} side="right">
              <button
                aria-controls={sidebarID}
                aria-expanded={false}
                aria-keyshortcuts={sidebarShortcut}
                aria-label={collapseLabel}
                className="app-sidebar__expand"
                onClick={(event) => toggleCollapsed(event.detail === 0)}
                ref={toggleButtonRef}
                type="button"
              >
                <BrandLogo className="app-sidebar__expand-logo" />
                <SidebarToggleIcon
                  className="app-sidebar__expand-icon"
                  side="right"
                />
              </button>
            </Tooltip>
          ) : (
            <>
              {workspaceSwitcher}
              <Tooltip content={collapseHint} side="bottom">
                <button
                  aria-controls={sidebarID}
                  aria-expanded
                  aria-keyshortcuts={sidebarShortcut}
                  aria-label={collapseLabel}
                  className="app-sidebar__collapse"
                  onClick={(event) => toggleCollapsed(event.detail === 0)}
                  ref={toggleButtonRef}
                  type="button"
                >
                  <SidebarToggleIcon side="left" />
                </button>
              </Tooltip>
              <button
                aria-label={t("shell.closeNavigation")}
                className="app-sidebar__close"
                onClick={() => onClose(true)}
                ref={closeButtonRef}
                type="button"
              >
                <X aria-hidden="true" />
              </button>
            </>
          )}
        </div>

        {searchButton &&
          (collapsed ? (
            <Tooltip
              content={t("shell.searchHint", {
                shortcut: `${modifier.label} K`,
              })}
              side="right"
            >
              {searchButton}
            </Tooltip>
          ) : (
            searchButton
          ))}

        <nav
          aria-label={t("shell.navigation")}
          className="app-navigation scroll-autohide"
        >
          {groups.map((group) => {
            const labelID = `${sidebarID}-${group.id}`;
            return (
              <div
                aria-labelledby={group.labelKey ? labelID : undefined}
                className="app-navigation__group"
                key={group.id}
                role={group.labelKey ? "group" : undefined}
              >
                {group.labelKey && (
                  <p className="app-navigation__label" id={labelID}>
                    {t(group.labelKey)}
                  </p>
                )}
                <ul className="app-navigation__list">
                  {group.items.map(renderItem)}
                </ul>
              </div>
            );
          })}
        </nav>

        <div className="app-sidebar__utility">
          {helpButton &&
            (collapsed ? (
              <Tooltip content={t("shell.help")} side="right">
                {helpButton}
              </Tooltip>
            ) : (
              helpButton
            ))}
          {collapsed ? (
            <Tooltip content={t("shell.darkMode")} side="right">
              {themeSwitch}
            </Tooltip>
          ) : (
            themeSwitch
          )}
        </div>

        <div className="app-sidebar__bottom">{accountMenu}</div>
      </aside>
    </TooltipProvider>
  );
}
