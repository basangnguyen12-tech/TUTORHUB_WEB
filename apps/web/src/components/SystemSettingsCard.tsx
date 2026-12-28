import { Button } from "@tutorhub/ui";
import {
  Bell,
  LogOut,
  Settings2,
  UserRound,
  Wifi,
  WifiOff,
} from "lucide-react";
import {
  createContext,
  useContext,
  useId,
  useRef,
  type ReactNode,
} from "react";
import { useI18n } from "../app/i18n";
import { useOnlineStatus } from "../app/onlineStatus";
import { useSession } from "../app/session";
import { useTheme, type ThemePreference } from "../app/theme";
import { NotificationBell } from "./NotificationBell";

/**
 * Shell facts the System card needs but must not query itself: AppShell
 * already resolves the tenant's notification capability, so the card only
 * reads it (outside the shell, e.g. in page tests, notifications stay off).
 */
export interface SystemSettingsShell {
  /** Tenant whose in-app notifications are enabled, else `null`. */
  notificationTenantID: string | null;
}

const SystemSettingsContext = createContext<SystemSettingsShell>({
  notificationTenantID: null,
});

export function SystemSettingsProvider({
  children,
  value,
}: {
  children: ReactNode;
  value: SystemSettingsShell;
}) {
  return (
    <SystemSettingsContext.Provider value={value}>
      {children}
    </SystemSettingsContext.Provider>
  );
}

interface Choice<Value extends string> {
  art: ReactNode;
  label: string;
  value: Value;
}

/**
 * One setting as picture tiles. The real control is a native select laid
 * invisibly over them: it takes focus, arrow keys and assistive technology,
 * while the tiles draw its value and pass pointer clicks on to it.
 */
function ChoiceTiles<Value extends string>({
  choices,
  hint,
  label,
  onChange,
  value,
}: {
  choices: readonly Choice<Value>[];
  hint: string;
  label: string;
  onChange: (value: Value) => void;
  value: Value;
}) {
  const id = useId();
  const select = useRef<HTMLSelectElement>(null);

  return (
    <div className="ps-choice">
      <label htmlFor={id}>{label}</label>
      <p id={`${id}-hint`}>{hint}</p>
      <div className="ps-choice__tiles">
        <select
          aria-describedby={`${id}-hint`}
          id={id}
          onChange={(event) => {
            const next = choices.find(
              (choice) => choice.value === event.target.value,
            );
            if (next) onChange(next.value);
          }}
          ref={select}
          value={value}
        >
          {choices.map((choice) => (
            <option key={choice.value} value={choice.value}>
              {choice.label}
            </option>
          ))}
        </select>
        {choices.map((choice) => (
          <span
            aria-hidden="true"
            className="ps-choice__tile"
            data-selected={choice.value === value || undefined}
            key={choice.value}
            onClick={() => {
              onChange(choice.value);
              select.current?.focus({ preventScroll: true });
            }}
          >
            {choice.art}
            <span>{choice.label}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

/** A small app window in the theme it stands for, whatever theme is on. */
function ThemePreview({ theme }: { theme: ThemePreference }) {
  return (
    <svg
      className="ps-choice__art"
      data-preview={theme}
      focusable="false"
      viewBox="0 0 120 64"
    >
      <rect className="ps-preview__canvas" height={64} width={120} />
      <rect className="ps-preview__surface" height={64} width={30} />
      <circle className="ps-preview__accent" cx={11} cy={12} r={4} />
      <path
        className="ps-preview__line"
        d="M8 24h14M8 32h10M8 40h12M40 13h34"
      />
      <rect
        className="ps-preview__surface"
        height={32}
        rx={4}
        width={34}
        x={40}
        y={23}
      />
      <rect
        className="ps-preview__surface"
        height={32}
        rx={4}
        width={34}
        x={79}
        y={23}
      />
      <path
        className="ps-preview__line"
        d="M46 32h18M46 40h12M85 32h18M85 40h12"
      />
    </svg>
  );
}

/** What "language" means, shown: the greeting you would read. */
function LanguagePreview({ children }: { children: string }) {
  return <span className="ps-choice__art ps-choice__greeting">{children}</span>;
}

/**
 * Settings > System: the controls that used to live in the app top bar
 * (language, appearance, connection, notifications, sign out). Rendered in every state of
 * the settings page so signing out never depends on the profile loading.
 */
export function SystemSettingsCard() {
  const { language, setLanguage, t } = useI18n();
  const session = useSession();
  const isOnline = useOnlineStatus();
  const { notificationTenantID } = useContext(SystemSettingsContext);
  const { setTheme, theme } = useTheme();

  return (
    <section
      aria-labelledby="system-settings-title"
      className="profile-panel"
      data-tone="sky"
    >
      <div className="profile-panel__heading">
        <span aria-hidden="true" className="profile-panel__icon">
          <Settings2 />
        </span>
        <div>
          <h2 id="system-settings-title">{t("systemSettings.title")}</h2>
          <p>{t("systemSettings.description")}</p>
        </div>
      </div>

      <div className="profile-panel__body">
        <div className="ps-choices">
          <ChoiceTiles
            choices={[
              {
                art: <LanguagePreview>Xin chào</LanguagePreview>,
                label: "Tiếng Việt",
                value: "vi",
              },
              {
                art: <LanguagePreview>Hello</LanguagePreview>,
                label: "English",
                value: "en",
              },
            ]}
            hint={t("systemSettings.languageHint")}
            label={t("shell.language")}
            onChange={setLanguage}
            value={language}
          />
          <ChoiceTiles
            choices={[
              {
                art: <ThemePreview theme="light" />,
                label: t("shell.themeLight"),
                value: "light",
              },
              {
                art: <ThemePreview theme="dark" />,
                label: t("shell.themeDark"),
                value: "dark",
              },
            ]}
            hint={t("systemSettings.themeHint")}
            label={t("shell.theme")}
            onChange={setTheme}
            value={theme}
          />
        </div>

        <ul className="ps-device">
          <li>
            {isOnline ? (
              <Wifi aria-hidden="true" />
            ) : (
              <WifiOff aria-hidden="true" />
            )}
            <strong>{t("systemSettings.connection")}</strong>
            <span
              className={`connection-status${isOnline ? " connection-status--online" : ""}`}
              role="status"
            >
              {isOnline ? t("shell.online") : t("shell.offline")}
            </span>
          </li>

          {notificationTenantID && (
            <li>
              <Bell aria-hidden="true" />
              <strong>{t("systemSettings.notifications")}</strong>
              <NotificationBell tenantID={notificationTenantID} />
            </li>
          )}

          <li>
            <UserRound aria-hidden="true" />
            <strong>{t("systemSettings.session")}</strong>
            <Button
              leadingIcon={<LogOut />}
              onClick={() => void session.signOut()}
              size="sm"
              variant="secondary"
            >
              {t("auth.signOut")}
            </Button>
          </li>
        </ul>
      </div>
    </section>
  );
}
