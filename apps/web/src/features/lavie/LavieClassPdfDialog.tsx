import {
  APIRequestError,
  type RoomDocumentViewCapability,
} from "@tutorhub/api-client";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  ErrorState,
  ForbiddenState,
  Skeleton,
  SkeletonGroup,
} from "@tutorhub/ui";
import { RefreshCw } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useI18n } from "../../app/i18n";
import {
  fetchRoomDocumentBytes,
  RoomDocumentBytesError,
} from "../../app/roomDocuments";
import {
  DocumentViewer,
  type DocumentSource,
} from "../classroom-tools/DocumentViewer";
import type { ClassroomFilesViewState } from "../classroom-tools/filesSession";
import {
  roomDocumentLoadMode,
  RoomDocumentRangeLoader,
} from "../classroom-tools/pdfRangeTransport";
import "../classroom-tools/ClassroomFilesTool.css";
import type { LavieDocumentTarget } from "./lavieClassContext";
import { issueLavieClassDocumentCapability } from "./lavieClassQueries";

/**
 * LAVIE-04B (lazy chunk): a cited class PDF, opened at the cited page. The
 * server re-checks the reader's access to the class file and issues a
 * short-lived, version-bound view capability; the bytes stay in memory
 * (SHA-256 checked, no cookies, no referrer, no HTTP cache) — a 30–50 MiB
 * PDF is Range-loaded — and the zero-scripting `DocumentViewer` shows them.
 * Closing the dialog drops the bytes and returns focus to the citation.
 */

type LoadFailure = "forbidden" | "tooLarge" | "integrity" | "network" | "error";

type LoadState =
  | { kind: "loading"; percent: number | null }
  | { kind: "ready"; source: DocumentSource; versionID: string }
  | { kind: "error"; reason: LoadFailure };

function failureOf(error: unknown): LoadFailure {
  if (error instanceof RoomDocumentBytesError) {
    return error.code === "tooLarge"
      ? "tooLarge"
      : error.code === "integrity"
        ? "integrity"
        : "network";
  }
  if (error instanceof APIRequestError) {
    return [401, 403, 404].includes(error.status) ? "forbidden" : "error";
  }
  return "network";
}

export interface LavieClassPdfDialogProps {
  tenantID: string;
  classID: string;
  classTitle: string;
  target: LavieDocumentTarget;
  /** Pages of the file, if the class list knows them. */
  pageCount: number | null;
  /** The citation that opened the dialog (focus returns to it). */
  returnFocus: HTMLElement | null;
  onClose: () => void;
}

export default function LavieClassPdfDialog({
  classID,
  classTitle,
  onClose,
  pageCount,
  returnFocus,
  target,
  tenantID,
}: LavieClassPdfDialogProps) {
  const { t } = useI18n();
  const [state, setState] = useState<LoadState>({
    kind: "loading",
    percent: null,
  });
  const [attempt, setAttempt] = useState(0);
  const { fileID } = target;

  useEffect(() => {
    const controller = new AbortController();
    let reader: RoomDocumentRangeLoader | null = null;
    const issue = (signal: AbortSignal): Promise<RoomDocumentViewCapability> =>
      issueLavieClassDocumentCapability(tenantID, classID, fileID, signal);
    void (async () => {
      try {
        const capability = await issue(controller.signal);
        if (controller.signal.aborted) return;
        if (capability.media_type !== "application/pdf") {
          setState({ kind: "error", reason: "error" });
          return;
        }
        const mode = roomDocumentLoadMode(capability);
        if (mode === "tooLarge") {
          setState({ kind: "error", reason: "tooLarge" });
          return;
        }
        if (mode === "range") {
          reader = new RoomDocumentRangeLoader({ capability, renew: issue });
          setState({
            kind: "ready",
            source: {
              kind: "range",
              reader,
              sha256: capability.sha256,
              versionID: capability.version_id,
            },
            versionID: capability.version_id,
          });
          return;
        }
        const bytes = await fetchRoomDocumentBytes(capability, {
          onProgress: (percent) => {
            if (!controller.signal.aborted)
              setState({ kind: "loading", percent });
          },
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        setState({
          kind: "ready",
          source: { bytes, kind: "bytes" },
          versionID: capability.version_id,
        });
      } catch (error) {
        if (!controller.signal.aborted)
          setState({ kind: "error", reason: failureOf(error) });
      }
    })();
    return () => {
      controller.abort();
      reader?.abort();
    };
  }, [attempt, classID, fileID, tenantID]);

  const versionID = state.kind === "ready" ? state.versionID : null;
  const view = useMemo<ClassroomFilesViewState | null>(
    () =>
      versionID
        ? {
            document: {
              activeContent: false,
              displayName: target.displayName,
              fileID,
              firstPageAspect: 0.7071,
              mediaType: "application/pdf",
              pageCount: Math.max(target.page, pageCount ?? 1),
              versionID,
            },
            fitMode: "width",
            page: target.page,
            zoom: 1,
          }
        : null,
    [fileID, pageCount, target.displayName, target.page, versionID],
  );

  let body;
  if (state.kind === "ready" && view) {
    body = (
      <DocumentViewer
        canDownloadOriginal={false}
        headerSlot={undefined}
        libraryOpen={false}
        onDownloadOriginal={() => undefined}
        // The only "library" here is the chat: going back closes the PDF.
        onOpenLibrary={onClose}
        onViewChange={() => undefined}
        source={state.source}
        view={view}
        whiteboard={null}
      />
    );
  } else if (state.kind === "error") {
    body =
      state.reason === "forbidden" ? (
        <ForbiddenState
          description={t("lavie.pdfForbiddenDescription")}
          title={t("lavie.pdfForbiddenTitle")}
        />
      ) : (
        <ErrorState
          actions={
            state.reason === "tooLarge" ? undefined : (
              <Button
                leadingIcon={<RefreshCw />}
                onClick={() => {
                  setState({ kind: "loading", percent: null });
                  setAttempt((value) => value + 1);
                }}
                size="sm"
                variant="secondary"
              >
                {t("state.retry")}
              </Button>
            )
          }
          description={t(`lavie.pdfError.${state.reason}` as const)}
          title={t("lavie.pdfErrorTitle")}
        />
      );
  } else {
    body = (
      <div className="lavie-pdf-dialog__loading">
        <SkeletonGroup label={t("lavie.pdfLoading")}>
          <Skeleton height={32} width="40%" />
          <Skeleton height={360} />
        </SkeletonGroup>
        {state.kind === "loading" && state.percent !== null && (
          <p className="lavie-pdf-dialog__progress" role="status">
            {t("lavie.pdfDownloading", { percent: Math.round(state.percent) })}
          </p>
        )}
      </div>
    );
  }

  return (
    <Dialog
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      open
    >
      <DialogContent
        className="conversations-dialog lavie-dialog lavie-pdf-dialog"
        closeLabel={t("lavie.pdfClose")}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          if (returnFocus?.isConnected) returnFocus.focus();
        }}
      >
        <header className="lavie-pdf-dialog__header">
          <DialogTitle className="lavie-pdf-dialog__title">
            <span className="lavie-pdf-dialog__name" title={target.displayName}>
              {target.displayName}
            </span>
            <span className="lavie-pdf-dialog__page">
              {t("lavie.citePage", { page: target.page })}
            </span>
          </DialogTitle>
          <DialogDescription className="visually-hidden">
            {t("lavie.pdfDescription", { class: classTitle })}
          </DialogDescription>
        </header>
        <div className="lavie-pdf-dialog__body">{body}</div>
      </DialogContent>
    </Dialog>
  );
}
