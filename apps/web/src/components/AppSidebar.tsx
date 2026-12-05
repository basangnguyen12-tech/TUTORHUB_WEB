import {
  Menu,
  MenuContent,
  MenuLabel,
  MenuRadioGroup,
  MenuRadioItem,
  MenuTrigger,
  Tooltip,
  TooltipProvider,
} from "@tutorhub/ui";
import {
  Building2,
  CalendarDays,
  Check,
  ChevronsUpDown,
  Circle,
  GraduationCap,
  House,
  MessageSquare,
  Settings,
  X,
} from "lucide-react";
import {
  createContext,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ComponentType,
  type ReactElement,
} from "react";
import { Link, NavLink, useLocation } from "react-router";
import { useI18n, type TranslationKey } from "../app/i18n";
import {
  isLaviePath,
  LAVIE_NAVIGATION_ITEM,
  type NavigationItem,
} from "../app/routes";
import { LavieMark } from "./LavieMark";
import { SidebarToggleIcon } from "./SidebarToggleIcon";
import { UserAvatar } from "./UserAvatar";

/**
 * NAV-SIDEBAR-SAAS-01: modern SaaS sidebar (workspace switcher on top, grouped
 * icon + label items, desktop icon-rail collapse, mobile drawer). Which items
 * show is still decided by `getVisibleNavigationItems`; this file only groups
 * and renders them. NAV-SIDEBAR-SAAS-02: white SaaS workspace popover and the
 * Claude-style collapse glyph.
 */

/**
 * UI-only flag (no user data), so it is global rather than per tenant/user.
 * The default (expanded) state is never written.
 */
export const SIDEBAR_COLLAPSED_KEY = "tutorhub.sidebar-collapsed";

/**
 * TutorHub logo downscaled from `images/auth/logomoi.png` (sign-in page and
 * favicon, 512px / 455KB) to 64px / ~9KB: sharp at 28px on 2x screens.
 */
const BRAND_LOGO_SRC = "/images/brand/tutorhub-logo-64.png";

function BrandLogo() {
  return (
    <img
      alt=""
      className="app-switcher__logo"
      decoding="async"
      height={28}
      src={BRAND_LOGO_SRC}
      width={28}
    />
  );
}

function readSidebarCollapsed() {
  try {
    return window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === "1";
  } catch {
    return false;
  }
}

function writeSidebarCollapsed(collapsed: boolean) {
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
  "/app/home": House,
  "/app/classrooms": GraduationCap,
  "/app/messages": MessageSquare,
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

/**
 * True while the desktop sidebar is the icon rail. `AppShell` builds the
 * switcher element, so the rail state reaches it through context rather
 * than props.
 */
const SidebarCollapsedContext = createContext(false);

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
 * a portalled white popover (never clipped by the sidebar's overflow), to
 * the right of the trigger on the collapsed icon rail.
 */
export function WorkspaceSwitcher({
  activeTenant,
  options,
  isPending,
  onSelect,
}: WorkspaceSwitcherProps) {
  const { language, t } = useI18n();
  const collapsed = useContext(SidebarCollapsedContext);
  const [menuOpen, setMenuOpen] = useState(false);
  // Radix focuses a row on hover too, so `:focus-visible` cannot tell mouse
  // from keyboard: the last input decides whether rows get a focus ring.
  const [menuInput, setMenuInput] = useState<"keyboard" | "pointer">("pointer");

  if (!activeTenant) {
    const chooseLabel = t("shell.chooseWorkspace");
    const chooseLink = (
      <Link
        aria-label={chooseLabel}
        className="app-switcher__choose"
        title={collapsed ? undefined : chooseLabel}
        to="/app/home"
      >
        <BrandLogo />
        <span className="app-switcher__text">
          <strong>{t("brand.product")}</strong>
          <small>{chooseLabel}</small>
        </span>
      </Link>
    );
    return (
      <div className="workspace-select app-switcher app-switcher--empty">
        {collapsed ? (
          <Tooltip content={chooseLabel} side="right">
            {chooseLink}
          </Tooltip>
        ) : (
          chooseLink
        )}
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
  // `aria-expanded` (not `data-state`) styles the open face: on the rail the
  // Tooltip trigger's Slot passes its own `data-state` down to the button.
  const trigger = (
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
  );

  return (
    <div
      className={`workspace-select app-switcher app-switcher--interactive${isOpen ? " app-switcher--open" : ""}${isPending ? " app-switcher--busy" : ""}`}
    >
      <Menu onOpenChange={setMenuOpen} open={isOpen}>
        {/* The tooltip closes on pointerdown and when focus moves into the
            menu, and the modal menu blocks hover, so it never covers the
            open popover. */}
        {collapsed ? (
          <Tooltip content={triggerLabel} side="right">
            {trigger}
          </Tooltip>
        ) : (
          trigger
        )}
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
          side={collapsed ? "right" : "bottom"}
          sideOffset={collapsed ? 8 : 6}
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

interface SidebarLinkProps {
  item: NavigationItem;
  collapsed: boolean;
  onNavigate: () => void;
  /**
   * Set when NavLink's prefix match would be wrong: Messages is not current
   * inside the Lavie AI studio (`/app/messages/lavie*`), which has its own
   * item.
   */
  current?: boolean;
}

function SidebarLink({
  item,
  collapsed,
  onNavigate,
  current,
}: SidebarLinkProps) {
  const { t } = useI18n();
  const Icon = navigationIcons[item.to] ?? Circle;
  const label = t(item.labelKey);
  const content = (
    <>
      <Icon
        aria-hidden="true"
        className="app-navigation__icon"
        strokeWidth={1.75}
      />
      <span className="app-navigation__text">{label}</span>
    </>
  );
  const link =
    current === undefined ? (
      // A string className on purpose: the collapsed-rail Tooltip trigger
      // (Radix Slot) joins classNames as strings and would break a className
      // function. The active state is styled from `aria-current="page"`.
      <NavLink
        className="app-navigation__link"
        onClick={onNavigate}
        title={collapsed ? undefined : label}
        to={item.to}
      >
        {content}
      </NavLink>
    ) : (
      <Link
        aria-current={current ? "page" : undefined}
        className="app-navigation__link"
        onClick={onNavigate}
        title={collapsed ? undefined : label}
        to={item.to}
      >
        {content}
      </Link>
    );

  return collapsed ? (
    <Tooltip content={label} side="right">
      {link}
    </Tooltip>
  ) : (
    link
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
}: AppSidebarProps) {
  const { t } = useI18n();
  const { pathname } = useLocation();
  const [isCollapsedPreference, setIsCollapsedPreference] =
    useState(readSidebarCollapsed);
  const collapsed = isCollapsedPreference && !isCompact;
  const drawerActive = isOpen && isCompact;
  const sidebarID = useId();
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  const groups = groupNavigationItems(items, lavieEnabled);
  // Inside the Lavie studio only its own item is current, not Messages.
  const messagesCurrent = lavieEnabled
    ? !isLaviePath(pathname) &&
      (pathname === "/app/messages" || pathname.startsWith("/app/messages/"))
    : undefined;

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

  const toggleCollapsed = () => {
    const next = !isCollapsedPreference;
    writeSidebarCollapsed(next);
    setIsCollapsedPreference(next);
  };

  const collapseLabel = collapsed
    ? t("shell.expandSidebar")
    : t("shell.collapseSidebar");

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
          <SidebarCollapsedContext.Provider value={collapsed}>
            {workspaceSwitcher}
          </SidebarCollapsedContext.Provider>
          <button
            aria-label={t("shell.closeNavigation")}
            className="app-sidebar__close"
            onClick={() => onClose(true)}
            ref={closeButtonRef}
            type="button"
          >
            <X aria-hidden="true" />
          </button>
        </div>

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
                  {group.items.map((item) => (
                    <li key={item.to}>
                      <SidebarLink
                        collapsed={collapsed}
                        current={
                          item.to === "/app/messages"
                            ? messagesCurrent
                            : undefined
                        }
                        item={item}
                        onNavigate={() => onClose(false)}
                      />
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </nav>

        <div className="app-sidebar__bottom">
          <Link
            className="app-sidebar__footer"
            onClick={() => onClose(false)}
            title={t("shell.accountSettings")}
            to="/app/settings"
          >
            {/* MSG-AVATAR-SEARCH-CLASSIN-01: Zalo-style default avatar; the
                name next to it carries the meaning. */}
            <UserAvatar className="app-sidebar__avatar" size="sm" />
            <span className="app-sidebar__identity">
              <span className="app-sidebar__role">{roleLabel}</span>
              <strong>{displayName}</strong>
            </span>
          </Link>
          <Tooltip content={collapseLabel} side={collapsed ? "right" : "top"}>
            <button
              aria-controls={sidebarID}
              aria-expanded={!collapsed}
              aria-label={collapseLabel}
              className="app-sidebar__collapse"
              onClick={toggleCollapsed}
              type="button"
            >
              {/* Expanded collapses leftward ("left"); collapsed expands rightward ("right"). */}
              <SidebarToggleIcon side={collapsed ? "right" : "left"} />
            </button>
          </Tooltip>
        </div>
      </aside>
    </TooltipProvider>
  );
}
