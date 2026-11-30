import { Button } from "@tutorhub/ui";
import { LogIn, RefreshCw } from "lucide-react";
import { useEffect, useState } from "react";
import { isRouteErrorResponse, useRouteError } from "react-router";
import { Link } from "react-router";
import { dismissBootSplash, retainBootSplash } from "../app/bootSplash";
import { useI18n } from "../app/i18n";
import { useSession } from "../app/session";

interface StatusPageProps {
  description: string;
  title: string;
  retry?: boolean;
}

/** After this long the loader says so and offers a reload. */
const LOADING_SLOW_AFTER_MS = 8_000;

/**
 * LOADING-UX-01: full-screen loader for app boot and pages outside the shell.
 * Mirrors the static splash in index.html (logo, progress track) so the
 * hand-off is invisible; its label only fades in after a second.
 */
export function LoadingScreen() {
  const { t } = useI18n();
  const [isSlow, setIsSlow] = useState(false);

  useEffect(() => retainBootSplash(), []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      dismissBootSplash();
      setIsSlow(true);
    }, LOADING_SLOW_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <main className="app-loading" aria-busy="true">
      <div className="app-loading__stack">
        <img
          alt=""
          className="app-loading__logo"
          height={56}
          src="/images/brand/tutorhub-logo-128.png"
          width={56}
        />
        <span aria-hidden="true" className="app-loading__track">
          <span className="app-loading__bar" />
        </span>
        <div className="app-loading__status" role="status">
          {isSlow ? (
            <>
              <p>{t("app.loadingSlow")}</p>
              <Button
                leadingIcon={<RefreshCw />}
                onClick={() => window.location.reload()}
                size="sm"
                variant="secondary"
              >
                {t("state.retry")}
              </Button>
            </>
          ) : (
            <p className="app-loading__label">{t("app.loading")}</p>
          )}
        </div>
      </div>
    </main>
  );
}

function StatusPage({ description, retry = false, title }: StatusPageProps) {
  const { t } = useI18n();

  return (
    <main className="route-state">
      <section aria-labelledby="route-state-title">
        <p>{t("brand.product")}</p>
        <h1 id="route-state-title">{title}</h1>
        <span>{description}</span>
        <div className="route-state__actions">
          <Link to="/app/home">{t("state.goHome")}</Link>
          {retry && (
            <Button
              leadingIcon={<RefreshCw />}
              onClick={() => window.location.reload()}
              variant="secondary"
            >
              {t("state.retry")}
            </Button>
          )}
        </div>
      </section>
    </main>
  );
}

export function ForbiddenPage() {
  const { t } = useI18n();
  return (
    <StatusPage
      description={t("state.forbiddenDescription")}
      title={t("state.forbiddenTitle")}
    />
  );
}

export function SignedOutPage() {
  const { t } = useI18n();
  const { signIn } = useSession();

  return (
    <main className="route-state route-state--auth">
      <section aria-labelledby="signed-out-title">
        <p>{t("brand.product")}</p>
        <h1 id="signed-out-title">{t("auth.signedOutTitle")}</h1>
        <span>{t("auth.signedOutDescription")}</span>
        <div className="route-state__actions">
          <Button leadingIcon={<LogIn />} onClick={() => signIn()}>
            {t("auth.signInAgain")}
          </Button>
        </div>
      </section>
    </main>
  );
}

export function AuthenticationErrorPage() {
  const { t } = useI18n();
  return (
    <StatusPage
      description={t("auth.unavailableDescription")}
      retry
      title={t("auth.unavailableTitle")}
    />
  );
}

export function NotFoundPage() {
  const { t } = useI18n();
  return (
    <StatusPage
      description={t("state.notFoundDescription")}
      title={t("state.notFoundTitle")}
    />
  );
}

export function OfflinePage() {
  const { t } = useI18n();
  return (
    <StatusPage
      description={t("state.offlineDescription")}
      retry
      title={t("state.offlineTitle")}
    />
  );
}

export function RouteErrorBoundary() {
  const { t } = useI18n();
  const error = useRouteError();
  const description = isRouteErrorResponse(error)
    ? `${t("state.errorDescription")} (${error.status})`
    : error instanceof Error
      ? error.message
      : t("state.errorDescription");

  return (
    <StatusPage description={description} retry title={t("state.errorTitle")} />
  );
}
