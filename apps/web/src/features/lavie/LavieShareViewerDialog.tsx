import { useQuery } from "@tanstack/react-query";
import {
  APIRequestError,
  getLavieMessageShare,
  type LavieMessageShareDetail,
  type LavieMessageShareSummary,
} from "@tutorhub/api-client";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  EmptyState,
  ErrorState,
  ForbiddenState,
  Skeleton,
  SkeletonGroup,
} from "@tutorhub/ui";
import { RefreshCw, TriangleAlert } from "lucide-react";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { useI18n } from "../../app/i18n";
import { ChatCodeBlock } from "../chat-format/ChatCodeBlock";
import { LavieArtifactCodeRunner } from "./LavieArtifactCodeRunner";
import { useLavieArtifactTypeLabel } from "./lavieArtifactLabels";
import {
  hasLaviePreview,
  LAVIE_FRAME_TYPES,
  runnableLanguage,
} from "./lavieArtifactModel";
import { LavieFramePreview } from "./LavieArtifactPreview";
import { LavieArtifactQuiz } from "./LavieArtifactQuiz";
import type { LavieFrameKind } from "./lavieArtifactSandbox";
import { markUnverifiedCitations } from "./lavieCitationModel";
import { LavieCitationListContext } from "./lavieClassContext";
import { LavieMarkdown } from "./LavieMarkdown";
import { lavieBaseUrl, lavieQueryKeys, retryLavieRead } from "./lavieQueries";
import { parseLavieQuiz } from "./lavieQuiz";
import { lavieSharedAnswerText, sha256Hex } from "./lavieShareModel";
import "./lavie.css";
import "./lavieArtifactPanel.css";

/**
 * LAVIE-04B (lazy chunk, opened from a card in a conversation): the shared
 * question and answer, or the shared artifact version run in the same
 * isolated sandbox as the Artifacts panel (HTML/React/SVG/Mermaid in an
 * opaque-origin frame, quizzes natively, Python/SQL in the code sandbox).
 * The artifact's SHA-256 is checked before anything runs.
 */

export interface LavieShareViewerDialogProps {
  tenantID: string;
  messageID: string;
  summary: LavieMessageShareSummary;
  onClose: () => void;
  returnFocus?: () => void;
}

type LavieTurnShareDetail = Extract<
  LavieMessageShareDetail,
  { share_kind: "turn" }
>;
type LavieArtifactShareDetail = Extract<
  LavieMessageShareDetail,
  { share_kind: "artifact" }
>;

function statusOf(error: unknown) {
  return error instanceof APIRequestError ? error.status : null;
}

export default function LavieShareViewerDialog({
  messageID,
  onClose,
  returnFocus,
  summary,
  tenantID,
}: LavieShareViewerDialogProps) {
  const { t } = useI18n();
  const detail = useQuery({
    queryKey: lavieQueryKeys.share(tenantID, messageID),
    queryFn: ({ signal }) =>
      getLavieMessageShare(tenantID, messageID, {
        baseUrl: lavieBaseUrl(),
        signal,
      }),
    enabled: Boolean(tenantID && messageID),
    retry: retryLavieRead,
    staleTime: 60_000,
  });

  let body;
  if (detail.isPending) {
    body = (
      <SkeletonGroup label={t("lavie.shareViewerLoading")}>
        <Skeleton height={24} width="40%" />
        <Skeleton height={64} />
        <Skeleton height={180} />
      </SkeletonGroup>
    );
  } else if (detail.isError) {
    const status = statusOf(detail.error);
    body =
      status === 404 ? (
        <EmptyState
          description={t("lavie.shareViewerMissingDescription")}
          title={t("lavie.shareViewerMissingTitle")}
        />
      ) : status === 403 ? (
        <ForbiddenState
          description={t("lavie.shareViewerForbiddenDescription")}
          title={t("lavie.shareViewerForbiddenTitle")}
        />
      ) : (
        <ErrorState
          actions={
            <Button
              leadingIcon={<RefreshCw />}
              onClick={() => void detail.refetch()}
              size="sm"
              variant="secondary"
            >
              {t("state.retry")}
            </Button>
          }
          description={t("lavie.shareViewerErrorDescription")}
          title={t("lavie.shareViewerErrorTitle")}
        />
      );
  } else if (detail.data.share_kind === "turn") {
    body = <TurnView detail={detail.data} />;
  } else {
    body = <ArtifactView detail={detail.data} />;
  }

  const note = detail.data?.student_note ?? summary.student_note;
  return (
    <Dialog
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      open
    >
      <DialogContent
        className="conversations-dialog lavie-dialog lavie-share-viewer"
        closeLabel={t("lavie.shareViewerClose")}
        onCloseAutoFocus={(event) => {
          if (!returnFocus) return;
          event.preventDefault();
          returnFocus();
        }}
      >
        <DialogTitle className="lavie-share-viewer__title">
          {detail.data?.title ?? summary.title}
        </DialogTitle>
        <DialogDescription className="lavie-share-viewer__description">
          {t("lavie.shareViewerDescription")}
        </DialogDescription>
        {note && (
          <blockquote className="lavie-share-viewer__note">
            <span className="lavie-share-viewer__label">
              {t("lavie.shareViewerNote")}
            </span>
            {note}
          </blockquote>
        )}
        <div className="lavie-share-viewer__body">{body}</div>
      </DialogContent>
    </Dialog>
  );
}

function TurnView({ detail }: { detail: LavieTurnShareDetail }) {
  const { t } = useI18n();
  const { citations, parts } = markUnverifiedCitations(
    lavieSharedAnswerText(
      detail.answer_text,
      t("lavie.shareArtifactOmitted"),
      t("lavie.shareImageOmitted"),
      t("lavie.shareActionOmitted"),
    ),
  );
  return (
    <div className="lavie-share-viewer__turn">
      <section aria-label={t("lavie.shareViewerQuestion")}>
        <h3 className="lavie-share-viewer__label">
          {t("lavie.shareViewerQuestion")}
        </h3>
        <p className="lavie-share-viewer__question">{detail.question_text}</p>
      </section>
      <section aria-label={t("lavie.shareViewerAnswer")}>
        <h3 className="lavie-share-viewer__label">
          {t("lavie.shareViewerAnswer")}
        </h3>
        <LavieCitationListContext value={citations}>
          <div className="lavie-answer lavie-share-viewer__answer">
            {parts.map((part, index) =>
              part.kind === "text" ? (
                <LavieMarkdown key={index} text={part.text} />
              ) : null,
            )}
          </div>
        </LavieCitationListContext>
      </section>
    </div>
  );
}

type Integrity = "checking" | "ok" | "mismatch";

function ArtifactView({ detail }: { detail: LavieArtifactShareDetail }) {
  const { t } = useI18n();
  const typeLabel = useLavieArtifactTypeLabel();
  const [integrity, setIntegrity] = useState<Integrity>("checking");
  const [tab, setTab] = useState<"preview" | "source">("preview");
  const [announcement, setAnnouncement] = useState("");
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const panelID = useId();
  const type = detail.artifact_type;
  const language = detail.artifact_language;
  const source = detail.artifact_content;
  const previewable = hasLaviePreview(type);
  const shownTab = previewable ? tab : "source";
  const runnable = type === "code" ? runnableLanguage(language) : null;

  useEffect(() => {
    let live = true;
    void sha256Hex(source).then(
      (hash) => {
        if (live)
          setIntegrity(
            hash === detail.artifact_sha256.toLowerCase() ? "ok" : "mismatch",
          );
      },
      () => {
        if (live) setIntegrity("mismatch");
      },
    );
    return () => {
      live = false;
    };
  }, [detail.artifact_sha256, source]);

  const onTabKey = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const next = index === 0 ? 1 : 0;
    setTab(next === 0 ? "preview" : "source");
    tabs.current[next]?.focus();
  };

  let content;
  if (integrity === "checking") {
    content = (
      <SkeletonGroup label={t("lavie.shareViewerLoading")}>
        <Skeleton height={220} />
      </SkeletonGroup>
    );
  } else if (integrity === "mismatch") {
    content = (
      <p className="lavie-artifact-panel__notice" role="alert">
        <TriangleAlert aria-hidden="true" />
        {t("lavie.shareViewerIntegrity")}
      </p>
    );
  } else if (shownTab === "source") {
    content = (
      <div className="lavie-artifact-panel__source">
        <ChatCodeBlock
          code={source}
          tag={type === "code" ? (language ?? "") : type}
        />
        {runnable && (
          <LavieArtifactCodeRunner
            announce={setAnnouncement}
            language={runnable}
            source={source}
          />
        )}
      </div>
    );
  } else if (LAVIE_FRAME_TYPES.has(type)) {
    content = (
      <div className="lavie-artifact-panel__viewport">
        <div className="lavie-artifact-panel__canvas">
          <LavieFramePreview
            kind={type as LavieFrameKind}
            onFrame={() => undefined}
            onPhase={() => undefined}
            source={source}
            title={detail.title}
          />
        </div>
      </div>
    );
  } else if (type === "markdown") {
    content = (
      <article className="lavie-artifact-doc">
        <LavieMarkdown text={source} />
      </article>
    );
  } else {
    const quiz = parseLavieQuiz(source);
    content = quiz ? (
      <LavieArtifactQuiz announce={setAnnouncement} quiz={quiz} />
    ) : (
      <p className="lavie-artifact-panel__notice" role="alert">
        <TriangleAlert aria-hidden="true" />
        {t("lavie.quizInvalid")}
      </p>
    );
  }

  return (
    <div className="lavie-share-viewer__artifact">
      <p className="lavie-share-viewer__kind">
        {t("conversations.lavieShareKindArtifact", {
          type: typeLabel(type, language),
          version: detail.artifact_version,
        })}
      </p>
      {previewable && integrity === "ok" && (
        <div
          aria-label={t("lavie.artifactViewsLabel")}
          className="lavie-artifact-panel__tabs"
          role="tablist"
        >
          {(["preview", "source"] as const).map((name, index) => (
            <button
              aria-controls={panelID}
              aria-selected={shownTab === name}
              className="lavie-artifact-panel__tab"
              key={name}
              onClick={() => setTab(name)}
              onKeyDown={(event) => onTabKey(event, index)}
              ref={(element) => {
                tabs.current[index] = element;
              }}
              role="tab"
              tabIndex={shownTab === name ? 0 : -1}
              type="button"
            >
              {name === "preview"
                ? t("lavie.artifactTabPreview")
                : t("lavie.artifactTabSource")}
            </button>
          ))}
        </div>
      )}
      <div
        className="lavie-share-viewer__stage"
        id={panelID}
        role={previewable && integrity === "ok" ? "tabpanel" : undefined}
      >
        {content}
      </div>
      <p aria-live="polite" className="visually-hidden">
        {announcement}
      </p>
    </div>
  );
}
