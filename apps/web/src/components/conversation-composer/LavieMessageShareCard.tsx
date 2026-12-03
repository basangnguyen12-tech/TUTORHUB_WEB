import type { LavieMessageShareSummary } from "@tutorhub/api-client";
import { Button } from "@tutorhub/ui";
import { Sparkles } from "lucide-react";
import { lazy, Suspense, useRef, useState } from "react";
import { useI18n } from "../../app/i18n";
import { useLavieArtifactTypeLabel } from "../../features/lavie/lavieArtifactLabels";
import "./LavieMessageShareCard.css";

// LAVIE-04B: the viewer (Markdown, sandbox, quiz) loads only when opened.
const LavieShareViewerDialog = lazy(
  () => import("../../features/lavie/LavieShareViewerDialog"),
);

/**
 * LAVIE-04B: a Lavie answer or artifact shared into this conversation. The
 * card is built from the server's `lavie_share` summary only (never from
 * the message text); its content is fetched when the reader opens it.
 */
export function LavieMessageShareCard({
  messageID,
  share,
  tenantID,
}: {
  messageID: string;
  share: LavieMessageShareSummary;
  tenantID: string;
}) {
  const { t } = useI18n();
  const typeLabel = useLavieArtifactTypeLabel();
  const [open, setOpen] = useState(false);
  const action = useRef<HTMLButtonElement>(null);
  const artifactType = share.artifact_type;
  const kind =
    share.share_kind === "turn" || !artifactType
      ? t("conversations.lavieShareKindTurn")
      : t("conversations.lavieShareKindArtifact", {
          type: typeLabel(artifactType),
          version: share.artifact_version ?? 1,
        });
  const actionLabel =
    share.share_kind === "turn"
      ? t("conversations.lavieShareOpenTurn")
      : artifactType === "quiz"
        ? t("conversations.lavieShareOpenQuiz")
        : artifactType === "html" ||
            artifactType === "react" ||
            artifactType === "svg" ||
            artifactType === "mermaid"
          ? t("conversations.lavieShareOpenSimulation")
          : t("conversations.lavieShareOpenArtifact");
  return (
    <section
      aria-label={t("conversations.lavieShareLabel", { title: share.title })}
      className="conversation-card lavie-share-card"
      data-kind={share.share_kind}
    >
      <span className="conversation-card__eyebrow lavie-share-card__brand">
        <Sparkles aria-hidden="true" />
        {t("conversations.lavieShareEyebrow")}
      </span>
      <p className="lavie-share-card__title">{share.title}</p>
      <p className="lavie-share-card__kind">{kind}</p>
      {share.student_note && (
        <blockquote className="lavie-share-card__note">
          <span className="visually-hidden">
            {t("conversations.lavieShareNote")}:{" "}
          </span>
          {share.student_note}
        </blockquote>
      )}
      <Button
        aria-haspopup="dialog"
        className="conversation-card__action"
        onClick={() => setOpen(true)}
        ref={action}
        size="sm"
        variant="secondary"
      >
        {actionLabel}
      </Button>
      {open && (
        <Suspense
          fallback={
            <span className="visually-hidden" role="status">
              {t("conversations.lavieShareLoading")}
            </span>
          }
        >
          <LavieShareViewerDialog
            messageID={messageID}
            onClose={() => setOpen(false)}
            returnFocus={() => action.current?.focus()}
            summary={share}
            tenantID={tenantID}
          />
        </Suspense>
      )}
    </section>
  );
}
