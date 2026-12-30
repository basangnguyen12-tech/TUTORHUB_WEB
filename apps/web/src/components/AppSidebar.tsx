/* eslint-disable react-refresh/only-export-components -- Chia sẻ các hàm đọc/ghi trạng thái thu gọn thanh bên với khung AppShell. */
// Tệp AppSidebar.tsx hiển thị thanh điều hướng bên trái của ứng dụng:
//   - Bộ chuyển đổi tổ chức (WorkspaceSwitcher), ô mở tìm kiếm nhanh (Ctrl+K) và các nhóm mục Tổng quan / Học tập / Quản lý.
//   - Hỗ trợ thu gọn thành thanh biểu tượng (icon rail) trên máy tính, ngăn kéo trên di động, huy hiệu đếm tin chưa đọc,
//     công tắc giao diện Sáng/Tối, nút Trợ giúp và thực đơn tài khoản kèm chấm trạng thái kết nối.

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

export const SIDEBAR_COLLAPSED_KEY = "tutorhub.sidebar-collapsed";

export const SIDEBAR_CLASSES_OPEN_KEY = "tutorhub.sidebar-classes-open";

const BRAND_LOGO_SRC = "/images/brand/tutorhub-logo-64.png";
const BRAND_LOGO_SRCSET =
  "/images/brand/tutorhub-logo-64.png 1x, /images/brand/tutorhub-logo-128.png 2x";

// BrandLogo hiển thị biểu trưng TutorHub tối ưu độ phân giải cho màn hình chuẩn và màn hình Retina.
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

// readSidebarCollapsed đọc tùy chọn thu gọn hay mở rộng thanh bên đã lưu trên trình duyệt.
export function readSidebarCollapsed() {
  try {
    return window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === "1";
  } catch {
    return false;
  }
}

// writeSidebarCollapsed lưu lại trạng thái đóng/mở thanh bên khi người dùng bấm nút thu gọn.
export function writeSidebarCollapsed(collapsed: boolean) {
  try {
    if (collapsed) {
      window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, "1");
    } else {
      window.localStorage.removeItem(SIDEBAR_COLLAPSED_KEY);
    }
  } catch {
    // Bỏ qua khi trình duyệt chặn truy cập localStorage.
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
    // Bỏ qua khi trình duyệt chặn truy cập localStorage.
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

type NavigationIcon = ComponentType<{
  "aria-hidden"?: "true";
  className?: string;
  strokeWidth?: number;
}>;

const navigationIcons: Readonly<Record<string, NavigationIcon>> = {
  "/app/home": HomeSmileIcon,
  "/app/classrooms": ClassroomIcon,
  "/app/messages": MessagesIcon,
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

// groupNavigationItems phân nhóm các mục điều hướng đã lọc quyền vào ba khu vực: Tổng quan, Học tập và Quản lý.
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

function workspaceMonogram(name: string, locale: string) {
  const character = Array.from(name.normalize("NFC")).find((candidate) =>
    MONOGRAM_CHARACTER.test(candidate),
  );
  return character ? character.toLocaleUpperCase(locale) : "#";
}

// WorkspaceSwitcher hiển thị tên tổ chức hiện tại và mở danh sách chuyển đổi nhanh khi người dùng thuộc nhiều workspace.
export function WorkspaceSwitcher({
  activeTenant,
  options,
  isPending,
  onSelect,
}: WorkspaceSwitcherProps) {
  const { language, t } = useI18n();
  const [menuOpen, setMenuOpen] = useState(false);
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

function countLabel(count: SidebarCount) {
  return `${count.count}${count.more ? "+" : ""}`;
}

function unreadLabel(count: SidebarCount) {
  return count.more || count.count > 99 ? "99+" : String(count.count);
}

interface SidebarLinkProps {
  item: NavigationItem;
  collapsed: boolean;
  onNavigate: () => void;
  current?: boolean;
  active?: boolean;
  meta?: ReactNode;
  dot?: boolean;
  description?: string;
  className?: string;
}

// SidebarLink kết xuất một dòng điều hướng kèm biểu tượng, huy hiệu số lượng và chú giải công cụ khi thanh bên thu gọn.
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

// ClassroomsNavItem hiển thị mục Lớp học kèm nhánh lọc nhanh Tất cả / Đang học / Đã lưu trữ đồng bộ với thanh địa chỉ.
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
  isCompact: boolean;
  isOpen: boolean;
  onClose: (restoreFocus: boolean) => void;
  workspaceSwitcher: ReactElement;
  displayName: string;
  roleLabel: string;
  lavieEnabled?: boolean;
  isOnline?: boolean;
  collapsed?: boolean;
  onCollapsedChange?: (collapsed: boolean) => void;
  counts?: SidebarCounts;
  onOpenSearch?: () => void;
  onOpenHelp?: (opener: HTMLElement | null) => void;
  helpOpen?: boolean;
  accountEmail?: string | null;
  avatarUrl?: string | null;
  notificationsEnabled?: boolean;
  onSignOut?: () => void;
}

// AppSidebar kết xuất toàn bộ thanh điều hướng bên trái ở cả ba chế độ: mở rộng, thanh biểu tượng thu gọn và ngăn kéo di động.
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
        aria-labelledby={undefined}
        className="app-switcher-menu app-account-menu"
        collisionPadding={12}
        data-input={menuInput}
        loop
        onCloseAutoFocus={() => {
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
