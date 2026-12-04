import { LoaderCircle, TriangleAlert } from "lucide-react";
import { Fragment } from "react";
import { useI18n } from "../../app/i18n";
import { LavieActionProposalCard } from "./LavieActionProposalCard";
import { sameSelection, useLavieArtifactPanel } from "./lavieArtifactContext";
import {
  lavieArtifactIcons,
  useLavieArtifactTypeLabel,
} from "./lavieArtifactLabels";
import type { LavieArtifactRef, LavieContentPart } from "./lavieArtifactModel";
import type { LavieCitationRef } from "./lavieCitationModel";
import { LavieCitationListContext } from "./lavieClassContext";
import { LavieGeneratedImageCard } from "./LavieGeneratedImageCard";
import { LavieMarkdown } from "./LavieMarkdown";

/**
 * An artifact inside an answer. While Lavie writes it, a status line; once
 * `artifact.completed` arrives, a button that opens the Artifacts panel.
 * `interrupted`: the run ended before the version was closed.
 */
export function LavieArtifactCard({
  interrupted = false,
  item,
}: {
  interrupted?: boolean;
  item: LavieArtifactRef;
}) {
  const { t } = useI18n();
  const panel = useLavieArtifactPanel();
  const typeLabel = useLavieArtifactTypeLabel();
  const Icon = lavieArtifactIcons[item.type];
  const badge = t("lavie.artifactVersion", { version: item.version });
  const meta = (
    <span className="lavie-artifact-card__meta">
      <span>{typeLabel(item.type, item.language)}</span>
      <span className="lavie-artifact-card__badge">{badge}</span>
    </span>
  );

  if (item.status === "streaming") {
    return (
      <div
        className="lavie-artifact-card"
        data-state={interrupted ? "interrupted" : "streaming"}
        role={interrupted ? undefined : "status"}
      >
        <span aria-hidden="true" className="lavie-artifact-card__icon">
          {interrupted ? <Icon /> : <LoaderCircle />}
        </span>
        <span className="lavie-artifact-card__text">
          <span className="lavie-artifact-card__title">
            {interrupted
              ? item.title
              : t("lavie.artifactCreating", { title: item.title })}
          </span>
          {meta}
          {interrupted && (
            <span className="lavie-artifact-card__warning">
              <TriangleAlert aria-hidden="true" />
              {t("lavie.artifactInterrupted")}
            </span>
          )}
        </span>
      </div>
    );
  }

  const selection = { artifactID: item.artifactID, version: item.version };
  const active = Boolean(panel && sameSelection(panel.shown, selection));
  const body = (
    <>
      <span aria-hidden="true" className="lavie-artifact-card__icon">
        <Icon />
      </span>
      <span className="lavie-artifact-card__text">
        <span className="lavie-artifact-card__title">{item.title}</span>
        {meta}
        {item.valid === false && (
          <span className="lavie-artifact-card__warning">
            <TriangleAlert aria-hidden="true" />
            {t("lavie.artifactIncomplete")}
          </span>
        )}
      </span>
    </>
  );
  if (!panel)
    return (
      <div
        className="lavie-artifact-card"
        data-state="complete"
        data-valid={item.valid === false ? "false" : undefined}
      >
        {body}
      </div>
    );
  return (
    <button
      aria-controls={active ? panel.panelID : undefined}
      aria-expanded={active}
      className="lavie-artifact-card"
      data-artifact-key={item.key}
      data-artifact-version={item.version}
      data-state="complete"
      data-valid={item.valid === false ? "false" : undefined}
      onClick={(event) => panel.show(selection, event.currentTarget)}
      type="button"
    >
      {body}
    </button>
  );
}

const noCitations: readonly LavieCitationRef[] = [];

/**
 * Markdown with the answer's artifact cards in place of their tokens,
 * (LAVIE-04B) its class-document citations as inline chips and (LAVIE-06B)
 * its AI-generated pictures and (LAVIE-07B) its class action proposals.
 */
export function LavieAnswerBody({
  citations = noCitations,
  interrupted = false,
  messageID = null,
  parts,
  streaming = false,
}: {
  citations?: readonly LavieCitationRef[];
  interrupted?: boolean;
  /** LAVIE-06B: the answer, for the picture actions. */
  messageID?: string | null;
  parts: readonly LavieContentPart[];
  streaming?: boolean;
}) {
  const last = parts.length - 1;
  return (
    <LavieCitationListContext value={citations}>
      {parts.map((part, index) =>
        part.kind === "text" ? (
          <LavieMarkdown
            key={`text-${index}`}
            streaming={streaming && index === last}
            text={part.text}
          />
        ) : part.kind === "image" ? (
          <LavieGeneratedImageCard
            image={part.image}
            key={`image-${part.image.imageID}`}
            messageID={messageID}
          />
        ) : part.kind === "action" ? (
          <LavieActionProposalCard
            key={`action-${part.proposal.id}`}
            messageID={messageID}
            proposal={part.proposal}
          />
        ) : (
          <Fragment key={`${part.ref.artifactID}@${part.ref.version}`}>
            <LavieArtifactCard interrupted={interrupted} item={part.ref} />
          </Fragment>
        ),
      )}
    </LavieCitationListContext>
  );
}
