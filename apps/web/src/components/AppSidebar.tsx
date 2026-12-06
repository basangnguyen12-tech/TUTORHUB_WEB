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
  Settings,
  X,
} from "lucide-react";
import {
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
import { ClassroomIcon, HomeSmileIcon, MessagesIcon } from "./SidebarNavIcons";
import { UserAvatar } from "./UserAvatar";

/**
 * NAV-SIDEBAR-SAAS-01: modern SaaS sidebar (workspace switcher on top, grouped
 * icon + label items, desktop icon-rail collapse, mobile drawer). Which items
 * show is still decided by `getVisibleNavigationItems`; this file only groups
 * and renders them. NAV-SIDEBAR-SAAS-02: white SaaS workspace popover and the
 * Claude-style collapse glyph. NAV-SIDEBAR-SAAS-03: the collapse toggle sits
 * beside the workspace card; on the icon rail the logo itself expands the
 * sidebar (the toggle glyph shows through on hover/focus), the active item is
 * a white card and the account row carries a connection dot.
 */

/**
 * UI-only flag (no user data), so it is global rather than per tenant/user.
 * The default (expanded) state is never written.
 */
export const SIDEBAR_COLLAPSED_KEY = "tutorhub.sidebar-collapsed";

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
        strokeWidth={1.8}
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
  /**
   * NAV-SIDEBAR-SAAS-03: browser connectivity (`useOnlineStatus`), shown as
   * the dot on the account avatar: green online, grey offline.
   */
  isOnline?: boolean;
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
}: AppSidebarProps) {
  const { t } = useI18n();
  const { pathname } = useLocation();
  const [isCollapsedPreference, setIsCollapsedPreference] =
    useState(readSidebarCollapsed);
  const collapsed = isCollapsedPreference && !isCompact;
  const drawerActive = isOpen && isCompact;
  const sidebarID = useId();
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  // The collapse and expand buttons swap on toggle; keyboard focus follows.
  const toggleButtonRef = useRef<HTMLButtonElement>(null);
  const refocusToggle = useRef(false);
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
    const next = !isCollapsedPreference;
    refocusToggle.current = fromKeyboard;
    writeSidebarCollapsed(next);
    setIsCollapsedPreference(next);
  };

  const collapseLabel = collapsed
    ? t("shell.expandSidebar")
    : t("shell.collapseSidebar");
  const statusLabel = isOnline
    ? t("shell.presence.online")
    : t("shell.presence.offline");

  const accountLink = (
    <Link
      className="app-sidebar__footer"
      onClick={() => onClose(false)}
      title={collapsed ? undefined : t("shell.accountSettings")}
      to="/app/settings"
    >
      <span className="app-sidebar__avatar-frame">
        {/* MSG-AVATAR-SEARCH-CLASSIN-01: Zalo-style default avatar; the
            name next to it carries the meaning. */}
        <UserAvatar className="app-sidebar__avatar" size="sm" />
        <span
          aria-hidden="true"
          className="app-sidebar__status"
          data-online={isOnline ? "true" : "false"}
        />
      </span>
      <span className="app-sidebar__identity">
        <span className="app-sidebar__role">{roleLabel}</span>
        <strong>{displayName}</strong>
        <span className="visually-hidden">{statusLabel}</span>
      </span>
    </Link>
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
            <Tooltip content={collapseLabel} side="right">
              <button
                aria-controls={sidebarID}
                aria-expanded={false}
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
              <Tooltip content={collapseLabel} side="bottom">
                <button
                  aria-controls={sidebarID}
                  aria-expanded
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
          {collapsed ? (
            <Tooltip content={`${displayName} · ${statusLabel}`} side="right">
              {accountLink}
            </Tooltip>
          ) : (
            accountLink
          )}
        </div>
      </aside>
    </TooltipProvider>
  );
}
