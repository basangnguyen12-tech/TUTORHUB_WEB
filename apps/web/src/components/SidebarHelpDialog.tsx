import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@tutorhub/ui";
import {
  ArrowRight,
  CalendarDays,
  Keyboard,
  LifeBuoy,
  ShieldCheck,
  type LucideIcon,
} from "lucide-react";
import { Fragment, useRef, type ComponentType } from "react";
import { useNavigate } from "react-router";
import { shortcutModifier, useI18n, type TranslationKey } from "../app/i18n";
import { LAVIE_NAVIGATION_ITEM } from "../app/routes";
import { ClassroomIcon, MessagesIcon } from "./SidebarNavIcons";

/**
 * NAV-SIDEBAR-SAAS-04 (ADR-0052 D3): Help & shortcuts from the sidebar's
 * Help row, the account menu and the command menu. Loaded lazily.
 * Shortcuts list what the app really binds: the shell's Ctrl/⌘ K and B, and
 * the chat composer's formatting chords (ChatRichComposer).
 */

type GuideIcon = ComponentType<{
  "aria-hidden"?: "true";
  className?: string;
  strokeWidth?: number;
}>;

interface Guide {
  id: string;
  icon: GuideIcon | LucideIcon;
  titleKey: TranslationKey;
  hintKey: TranslationKey;
  to: string;
}

export interface SidebarHelpDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Gets focus back when the dialog closes (the control that opened it). */
  returnFocus: HTMLElement | null;
  lavieEnabled: boolean;
  /** Active workspace; absent for a session without one (AUTH-09B). */
  workspaceName: string | undefined;
  roleLabel: string;
  isOnline: boolean;
  /** Closes the mobile drawer when a guide opens a page. */
  onNavigate: () => void;
}

const SYSTEM_SETTINGS_HEADING_ID = "system-settings-title";

/** Brings Settings > System into view once the settings page has rendered. */
function revealSystemSettings(attempt = 0) {
  const heading = document.getElementById(SYSTEM_SETTINGS_HEADING_ID);
  if (!heading) {
    if (attempt < 20) {
      window.requestAnimationFrame(() => revealSystemSettings(attempt + 1));
    }
    return;
  }
  if (!heading.hasAttribute("tabindex")) heading.setAttribute("tabindex", "-1");
  heading.closest("section")?.scrollIntoView?.({ block: "start" });
  heading.focus({ preventScroll: true });
}

type PendingFocus = "system" | "page" | null;

export default function SidebarHelpDialog({
  open,
  onOpenChange,
  returnFocus,
  lavieEnabled,
  workspaceName,
  roleLabel,
  isOnline,
  onNavigate,
}: SidebarHelpDialogProps) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const pendingFocus = useRef<PendingFocus>(null);
  const modifier = shortcutModifier().label;
  const hasWorkspace = Boolean(workspaceName);

  const shortcuts: readonly {
    keys: readonly string[][];
    labelKey: TranslationKey;
  }[] = [
    { keys: [[modifier, "K"]], labelKey: "help.shortcutSearch" },
    { keys: [[modifier, "B"]], labelKey: "help.shortcutSidebar" },
    // Ctrl/⌘ + B / I / U: one modifier, three keys, kept compact.
    { keys: [[modifier, "B"], ["I"], ["U"]], labelKey: "help.shortcutFormat" },
    { keys: [[modifier, "Shift", "B"]], labelKey: "help.shortcutCode" },
    { keys: [["Shift", "Enter"]], labelKey: "help.shortcutNewline" },
    { keys: [["Esc"]], labelKey: "help.shortcutEscape" },
  ];

  const guides: Guide[] = [
    ...(hasWorkspace
      ? [
          {
            id: "classrooms",
            icon: ClassroomIcon,
            titleKey: "help.guideClassrooms",
            hintKey: "help.guideClassroomsHint",
            to: "/app/classrooms",
          } satisfies Guide,
          {
            id: "messages",
            icon: MessagesIcon,
            titleKey: lavieEnabled
              ? "help.guideMessages"
              : "help.guideMessagesNoLavie",
            hintKey: lavieEnabled
              ? "help.guideMessagesHint"
              : "help.guideMessagesHintNoLavie",
            to: lavieEnabled ? LAVIE_NAVIGATION_ITEM.to : "/app/messages",
          } satisfies Guide,
          {
            id: "calendar",
            icon: CalendarDays,
            titleKey: "help.guideCalendar",
            hintKey: "help.guideCalendarHint",
            to: "/app/calendar",
          } satisfies Guide,
        ]
      : []),
    {
      id: "security",
      icon: ShieldCheck,
      titleKey: "help.guideSecurity",
      hintKey: "help.guideSecurityHint",
      to: "/app/settings",
    },
  ];

  const go = (to: string, focus: Exclude<PendingFocus, null>) => {
    pendingFocus.current = focus;
    onOpenChange(false);
    onNavigate();
    navigate(to);
  };

  return (
    <Dialog onOpenChange={onOpenChange} open={open}>
      <DialogContent
        className="sidebar-help"
        closeLabel={t("help.close")}
        onCloseAutoFocus={(event) => {
          const pending = pendingFocus.current;
          pendingFocus.current = null;
          if (pending === "system") {
            event.preventDefault();
            revealSystemSettings();
            return;
          }
          if (pending === "page") {
            // A new page is opening; the shell's skip target takes focus.
            event.preventDefault();
            document.getElementById("main-content")?.focus({
              preventScroll: true,
            });
            return;
          }
          if (returnFocus?.isConnected) {
            event.preventDefault();
            returnFocus.focus();
          }
        }}
      >
        <header className="sidebar-help__header">
          <span aria-hidden="true" className="sidebar-help__badge">
            <LifeBuoy strokeWidth={1.8} />
          </span>
          <div>
            <DialogTitle>{t("help.title")}</DialogTitle>
            <DialogDescription>{t("help.description")}</DialogDescription>
          </div>
        </header>

        <div className="sidebar-help__body">
          <section
            aria-labelledby="sidebar-help-shortcuts"
            className="sidebar-help__section"
          >
            <h3 className="sidebar-help__heading" id="sidebar-help-shortcuts">
              <Keyboard aria-hidden="true" strokeWidth={1.8} />
              {t("help.shortcutsTitle")}
            </h3>
            <dl className="sidebar-help__shortcuts">
              {shortcuts.map((shortcut) => (
                <div className="sidebar-help__shortcut" key={shortcut.labelKey}>
                  <dt>
                    {shortcut.keys.map((chord, chordIndex) => (
                      <Fragment key={chord.join("+")}>
                        {chordIndex > 0 && (
                          <span aria-hidden="true" className="sidebar-help__or">
                            /
                          </span>
                        )}
                        <kbd className="sidebar-help__chord">
                          {chord.map((key, keyIndex) => (
                            <Fragment key={key}>
                              {keyIndex > 0 && (
                                <span
                                  aria-hidden="true"
                                  className="sidebar-help__plus"
                                >
                                  +
                                </span>
                              )}
                              <kbd className="sidebar-help__key">{key}</kbd>
                            </Fragment>
                          ))}
                        </kbd>
                      </Fragment>
                    ))}
                  </dt>
                  <dd>{t(shortcut.labelKey)}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section
            aria-labelledby="sidebar-help-guides"
            className="sidebar-help__section"
          >
            <h3 className="sidebar-help__heading" id="sidebar-help-guides">
              <ArrowRight aria-hidden="true" strokeWidth={1.8} />
              {t("help.guidesTitle")}
            </h3>
            <ul className="sidebar-help__guides">
              {guides.map((guide) => {
                const Icon = guide.icon;
                return (
                  <li key={guide.id}>
                    <a
                      className="sidebar-help__guide"
                      href={guide.to}
                      onClick={(event) => {
                        if (
                          event.button !== 0 ||
                          event.metaKey ||
                          event.ctrlKey ||
                          event.shiftKey ||
                          event.altKey
                        ) {
                          return;
                        }
                        event.preventDefault();
                        go(guide.to, "page");
                      }}
                    >
                      <span
                        aria-hidden="true"
                        className="sidebar-help__guide-icon"
                      >
                        <Icon aria-hidden="true" strokeWidth={1.8} />
                      </span>
                      <span className="sidebar-help__guide-text">
                        <strong>{t(guide.titleKey)}</strong>
                        <span>{t(guide.hintKey)}</span>
                      </span>
                      <ArrowRight
                        aria-hidden="true"
                        className="sidebar-help__guide-arrow"
                        strokeWidth={1.8}
                      />
                    </a>
                  </li>
                );
              })}
            </ul>
          </section>

          <section
            aria-labelledby="sidebar-help-status"
            className="sidebar-help__section"
          >
            <h3 className="sidebar-help__heading" id="sidebar-help-status">
              <ShieldCheck aria-hidden="true" strokeWidth={1.8} />
              {t("help.statusTitle")}
            </h3>
            <dl className="sidebar-help__status">
              <div>
                <dt>{t("help.statusConnection")}</dt>
                <dd>
                  <span
                    aria-hidden="true"
                    className="sidebar-help__presence"
                    data-online={isOnline ? "true" : "false"}
                  />
                  {isOnline
                    ? t("shell.presence.online")
                    : t("shell.presence.offline")}
                </dd>
              </div>
              <div>
                <dt>{t("help.statusWorkspace")}</dt>
                <dd>
                  {workspaceName ? (
                    <span title={workspaceName}>{workspaceName}</span>
                  ) : (
                    t("shell.noWorkspaceTitle")
                  )}
                </dd>
              </div>
              <div>
                <dt>{t("help.statusRole")}</dt>
                <dd>{roleLabel}</dd>
              </div>
            </dl>
            <button
              className="th-button th-button--secondary th-button--sm sidebar-help__system"
              onClick={() => go("/app/settings", "system")}
              type="button"
            >
              <span>{t("help.openSystemSettings")}</span>
            </button>
          </section>
        </div>
      </DialogContent>
    </Dialog>
  );
}
