import { RotateCw } from "lucide-react";
import { useId, type ReactNode } from "react";
import { useI18n } from "../../app/i18n";

/** A titled block of the page, with the link to where the whole list lives. */
export function HomeSection({
  children,
  className,
  link,
  title,
}: {
  children: ReactNode;
  className?: string;
  link?: ReactNode;
  title: string;
}) {
  const titleID = useId();
  return (
    <section
      aria-labelledby={titleID}
      className={className ? `home-section ${className}` : "home-section"}
    >
      <header className="home-section__header">
        <h2 id={titleID}>{title}</h2>
        {link}
      </header>
      {children}
    </section>
  );
}

export function RetryButton({
  label,
  onRetry,
}: {
  label: string;
  onRetry: () => void;
}) {
  const { t } = useI18n();
  return (
    <button
      aria-label={t("home.retryArea", { area: label })}
      className="home-pill home-retry"
      onClick={onRetry}
      type="button"
    >
      <RotateCw aria-hidden="true" />
      {t("home.retryShort")}
    </button>
  );
}

export function PanelError({
  label,
  onRetry,
}: {
  label: string;
  onRetry: () => void;
}) {
  const { t } = useI18n();
  return (
    <div className="home-panel home-notice" role="alert">
      <p className="home-notice__error">{t("home.cardError")}</p>
      <RetryButton label={label} onRetry={onRetry} />
    </div>
  );
}

/** Nothing to list: one line of what goes here, and the next step if any. */
export function PanelEmpty({
  action,
  description,
  icon,
  title,
}: {
  action?: ReactNode;
  description: string;
  icon: ReactNode;
  title: string;
}) {
  return (
    <div className="home-panel home-notice">
      <span className="home-notice__icon">{icon}</span>
      <div className="home-notice__text">
        <strong>{title}</strong>
        <p>{description}</p>
      </div>
      {action}
    </div>
  );
}

/** The spoken half of a skeleton; the bones next to it are decoration. */
export function LoadingLabel() {
  const { t } = useI18n();
  return (
    <span className="sr-only" role="status">
      {t("home.loading")}
    </span>
  );
}

export function SkeletonRows({ rows }: { rows: number }) {
  return (
    <div aria-hidden="true" className="home-bones">
      {Array.from({ length: rows }, (_, row) => (
        <div className="home-bones__row" key={row}>
          <span className="home-bone" />
          <span className="home-bone" />
          <span className="home-bone" />
        </div>
      ))}
    </div>
  );
}
