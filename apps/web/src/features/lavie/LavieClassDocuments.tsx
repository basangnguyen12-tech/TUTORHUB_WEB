import { APIRequestError, type LavieClassDocument } from "@tutorhub/api-client";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
  EmptyState,
  ErrorState,
  ForbiddenState,
  Skeleton,
  SkeletonGroup,
} from "@tutorhub/ui";
import { BookOpen, Library, RefreshCw, RotateCcw, X } from "lucide-react";
import { useId, useState } from "react";
import { useI18n } from "../../app/i18n";
import { formatBytes } from "./lavieAttachmentRules";
import type { LavieDocChip, LavieDocSelection } from "./lavieClassDocSelection";
import {
  classDocumentIndexed,
  classDocumentSelectable,
  LAVIE_CLASS_DOCUMENT_LIMIT,
} from "./lavieClassModel";
import { useLavieClassDocuments } from "./lavieClassQueries";

/**
 * LAVIE-04B: "📚 Tài liệu lớp" in the composer of a class conversation. The
 * dialog lists the class's PDFs (≤ 3 can be chosen); the chosen ones show as
 * chips above the message, with what is being done to them.
 */

export interface LavieClassDocsButtonProps {
  tenantID: string;
  classID: string;
  classTitle: string;
  selection: LavieDocSelection;
}

export function LavieClassDocsButton({
  classID,
  classTitle,
  selection,
  tenantID,
}: LavieClassDocsButtonProps) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const count = selection.items.length;
  return (
    <Dialog onOpenChange={setOpen} open={open}>
      <button
        aria-haspopup="dialog"
        aria-label={
          count > 0
            ? t("lavie.classDocsButtonCount", { count })
            : t("lavie.classDocsButton")
        }
        className="lavie-composer__tool"
        data-active={count > 0 || undefined}
        onClick={() => setOpen(true)}
        title={t("lavie.classDocsHint")}
        type="button"
      >
        <Library aria-hidden="true" />
        <span className="lavie-composer__tool-label">
          {t("lavie.classDocsShort")}
        </span>
        {count > 0 && (
          <span aria-hidden="true" className="lavie-composer__tool-count">
            {count}
          </span>
        )}
      </button>
      {open && (
        <LavieClassDocsDialog
          classID={classID}
          classTitle={classTitle}
          onDone={() => setOpen(false)}
          selection={selection}
          tenantID={tenantID}
        />
      )}
    </Dialog>
  );
}

function LavieClassDocsDialog({
  classID,
  classTitle,
  onDone,
  selection,
  tenantID,
}: LavieClassDocsButtonProps & { onDone: () => void }) {
  const { t } = useI18n();
  const documents = useLavieClassDocuments(tenantID, classID);
  const countID = useId();
  const forbidden =
    documents.error instanceof APIRequestError &&
    (documents.error.status === 403 || documents.error.status === 404);

  let body;
  if (documents.isPending) {
    body = (
      <SkeletonGroup label={t("lavie.classDocsLoading")}>
        <Skeleton height={52} />
        <Skeleton height={52} />
        <Skeleton height={52} />
      </SkeletonGroup>
    );
  } else if (documents.isError) {
    body = forbidden ? (
      <ForbiddenState
        description={t("lavie.classDocsForbiddenDescription")}
        title={t("lavie.classDocsForbiddenTitle")}
      />
    ) : (
      <ErrorState
        actions={
          <Button
            leadingIcon={<RefreshCw />}
            onClick={() => void documents.refetch()}
            size="sm"
            variant="secondary"
          >
            {t("state.retry")}
          </Button>
        }
        description={t("lavie.classDocsErrorDescription")}
        title={t("lavie.classDocsErrorTitle")}
      />
    );
  } else if (documents.data.items.length === 0) {
    body = (
      <EmptyState
        description={t("lavie.classDocsEmptyDescription")}
        title={t("lavie.classDocsEmptyTitle")}
      />
    );
  } else {
    body = (
      <ul
        aria-describedby={countID}
        aria-label={t("lavie.classDocsListLabel")}
        className="lavie-class-docs__list"
      >
        {documents.data.items.map((document) => (
          <LavieClassDocRow
            document={document}
            key={document.file_id}
            selection={selection}
          />
        ))}
      </ul>
    );
  }

  return (
    <DialogContent
      className="conversations-dialog lavie-dialog lavie-class-docs"
      closeLabel={t("lavie.classDocsClose")}
      icon={<Library />}
    >
      <DialogTitle>
        {t("lavie.classDocsTitle", { class: classTitle })}
      </DialogTitle>
      <DialogDescription>
        {t("lavie.classDocsDescription", { limit: LAVIE_CLASS_DOCUMENT_LIMIT })}
      </DialogDescription>
      <div className="lavie-class-docs__body">{body}</div>
      <DialogFooter className="lavie-class-docs__footer">
        <span
          aria-live="polite"
          className="lavie-class-docs__count"
          id={countID}
        >
          {t("lavie.classDocsCount", {
            count: selection.items.length,
            limit: LAVIE_CLASS_DOCUMENT_LIMIT,
          })}
        </span>
        <Button onClick={onDone} size="sm">
          {t("lavie.classDocsDone")}
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}

function LavieClassDocRow({
  document,
  selection,
}: {
  document: LavieClassDocument;
  selection: LavieDocSelection;
}) {
  const { language, t } = useI18n();
  const inputID = useId();
  const metaID = useId();
  const checked = selection.has(document.file_id);
  const selectable = classDocumentSelectable(document);
  const disabled = !selectable || (!checked && selection.full);
  const indexed = classDocumentIndexed(document);
  return (
    <li
      className="lavie-class-doc"
      data-checked={checked || undefined}
      data-disabled={disabled || undefined}
    >
      <input
        aria-describedby={metaID}
        checked={checked}
        className="lavie-class-doc__check"
        disabled={disabled}
        id={inputID}
        onChange={() => selection.toggle(document)}
        type="checkbox"
      />
      <BookOpen aria-hidden="true" className="lavie-class-doc__icon" />
      <label className="lavie-class-doc__body" htmlFor={inputID}>
        <span className="lavie-class-doc__name" title={document.display_name}>
          {document.display_name}
        </span>
        <span className="lavie-class-doc__meta" id={metaID}>
          {[
            document.page_count !== null
              ? t("lavie.filePageCount", { count: document.page_count })
              : t("lavie.classDocNoPages"),
            formatBytes(document.size_bytes, language),
            !checked && selection.full && selectable
              ? t("lavie.classDocsFull", { limit: LAVIE_CLASS_DOCUMENT_LIMIT })
              : "",
          ]
            .filter(Boolean)
            .join(" · ")}
        </span>
      </label>
      {indexed && (
        <span className="lavie-class-doc__badge">
          {t("lavie.classDocIndexed")}
        </span>
      )}
    </li>
  );
}

/** The class PDFs going with the next question, above the message. */
export function LavieClassDocChips({
  selection,
}: {
  selection: LavieDocSelection;
}) {
  const { t } = useI18n();
  if (selection.items.length === 0) return null;
  const meta = (chip: LavieDocChip) => {
    if (chip.status === "error")
      return t(`lavie.classDocError.${chip.error ?? "error"}` as const);
    if (chip.status === "reading") {
      const progress = chip.progress;
      if (!progress || progress.total <= 0) return t("lavie.fileReading");
      return progress.phase === "download"
        ? t("lavie.classDocDownloading", {
            percent: Math.min(
              100,
              Math.round((progress.done / progress.total) * 100),
            ),
          })
        : t("lavie.filePages", { page: progress.done, pages: progress.total });
    }
    return [
      chip.pageCount ? t("lavie.filePageCount", { count: chip.pageCount }) : "",
      chip.indexed ? t("lavie.classDocIndexed") : t("lavie.classDocReadHere"),
    ]
      .filter(Boolean)
      .join(" · ");
  };
  return (
    <ul
      aria-label={t("lavie.classDocsSelected")}
      className="lavie-tray__list lavie-class-chips"
    >
      {selection.items.map((chip) => (
        <li
          className="lavie-file"
          data-kind="class-document"
          data-status={chip.status}
          key={chip.fileID}
        >
          <span className="lavie-file__thumb">
            <BookOpen aria-hidden="true" />
          </span>
          <span className="lavie-file__body">
            <span className="lavie-file__name" title={chip.displayName}>
              {chip.displayName}
            </span>
            <span className="lavie-file__meta">{meta(chip)}</span>
          </span>
          {chip.status === "error" && chip.error !== "forbidden" && (
            <button
              aria-label={t("lavie.fileRetry", { name: chip.displayName })}
              className="lavie-file__action"
              onClick={() => selection.retry(chip.fileID)}
              type="button"
            >
              <RotateCcw aria-hidden="true" />
            </button>
          )}
          <button
            aria-label={
              chip.status === "reading"
                ? t("lavie.classDocCancel", { name: chip.displayName })
                : t("lavie.fileRemove", { name: chip.displayName })
            }
            className="lavie-file__action"
            onClick={() => selection.remove(chip.fileID)}
            type="button"
          >
            <X aria-hidden="true" />
          </button>
          {chip.status === "reading" && (
            <progress
              aria-hidden="true"
              className="lavie-file__bar"
              max={chip.progress?.total || undefined}
              value={chip.progress?.done}
            />
          )}
        </li>
      ))}
    </ul>
  );
}
