import {
  Button,
  ErrorState,
  ForbiddenState,
  Skeleton,
  SkeletonGroup,
} from "@tutorhub/ui";
import { ArrowLeft, RefreshCw } from "lucide-react";
import { Suspense, useEffect, useState } from "react";
import { Link, NavLink } from "react-router";
import { useI18n } from "../../app/i18n";
import { lazyPage } from "../../app/lazyPage";
import { LavieMark } from "../../components/LavieMark";
import {
  LAVIE_PATH,
  lavieEnabled,
  type LavieCapabilityQuery,
} from "./lavieAccess";

/**
 * LAVIE-01B: the only Lavie code in the Messages page chunk. The pinned row
 * and the fail-closed route gate are tiny; the workspace (Markdown, KaTeX,
 * composer, history) is requested only once the gate has confirmed that the
 * workspace has `lavie_ai` enabled.
 */
const LavieWorkspace = lazyPage(() =>
  import("./LavieWorkspace").then((module) => ({
    default: module.LavieWorkspace,
  })),
);

/** Teams Copilot-style row pinned above the conversation list (no unread). */
export function LaviePinnedEntry({ hidden }: { hidden?: boolean }) {
  const { t } = useI18n();
  return (
    <div className="lavie-pinned" hidden={hidden}>
      <NavLink className="lavie-pinned__link" to={LAVIE_PATH}>
        <span aria-hidden="true" className="lavie-pinned__icon">
          <LavieMark />
        </span>
        <span className="lavie-pinned__text">
          <strong className="lavie-pinned__title">
            {t("lavie.entryTitle")}
          </strong>
          <span className="lavie-pinned__description">
            {t("lavie.entryDescription")}
          </span>
        </span>
      </NavLink>
    </div>
  );
}

const SKELETON_DELAY_MS = 150;

function DelayedSkeleton() {
  const { t } = useI18n();
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setVisible(true), SKELETON_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, []);
  return (
    <div aria-busy="true" className="lavie-gate__loading">
      {visible && (
        <SkeletonGroup label={t("lavie.loading")}>
          <Skeleton height={28} width="38%" />
          <Skeleton height={120} />
          <Skeleton height={56} width="72%" />
        </SkeletonGroup>
      )}
    </div>
  );
}

function GateBackLink() {
  const { t } = useI18n();
  return (
    <Link className="conversation-detail-panel__back" to="/app/messages">
      <ArrowLeft aria-hidden="true" />
      <span>{t("conversations.backToList")}</span>
    </Link>
  );
}

/** `/app/messages/lavie[/:threadId]`: capability gate, then the workspace. */
export function LavieRoute({
  capabilities,
}: {
  capabilities: LavieCapabilityQuery;
}) {
  const { t } = useI18n();

  if (capabilities.isPending) {
    return (
      <section className="conversation-detail-panel conversation-detail-panel--state lavie-gate">
        <DelayedSkeleton />
      </section>
    );
  }
  if (capabilities.isError) {
    return (
      <section className="conversation-detail-panel conversation-detail-panel--state lavie-gate">
        <GateBackLink />
        <ErrorState
          actions={
            <Button
              leadingIcon={<RefreshCw />}
              onClick={() => void capabilities.refetch()}
              variant="secondary"
            >
              {t("state.retry")}
            </Button>
          }
          description={t("lavie.capabilitiesErrorDescription")}
          title={t("lavie.capabilitiesErrorTitle")}
        />
      </section>
    );
  }
  if (!lavieEnabled(capabilities)) {
    return (
      <section className="conversation-detail-panel conversation-detail-panel--state lavie-gate">
        <GateBackLink />
        <ForbiddenState
          description={t("lavie.forbiddenDescription")}
          title={t("lavie.forbiddenTitle")}
        />
      </section>
    );
  }
  return (
    <Suspense
      fallback={
        <section className="conversation-detail-panel conversation-detail-panel--state lavie-gate">
          <DelayedSkeleton />
        </section>
      }
    >
      <LavieWorkspace />
    </Suspense>
  );
}
