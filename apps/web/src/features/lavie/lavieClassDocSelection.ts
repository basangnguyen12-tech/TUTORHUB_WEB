import type { LavieClassDocument } from "@tutorhub/api-client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  classDocumentErrorKind,
  classDocumentIndexed,
  classDocumentSelectable,
  LAVIE_CLASS_DOCUMENT_LIMIT,
  LAVIE_RUN_PAGES_BYTES,
  type LavieClassDocumentErrorKind,
  type LaviePageText,
  type LavieReadProgress,
  type LavieSelectedDocument,
} from "./lavieClassModel";

/**
 * LAVIE-04B: the class PDFs chosen for the next question (≤ 3). A document
 * the staff indexed goes by ID alone (the server ranks its confirmed pages,
 * no work in the browser). Any other is read here as soon as it is chosen
 * (lazy pdfjs, progress, cancel by removing the chip); its pages go with
 * that one question only and are never stored.
 */

export interface LavieDocChip {
  fileID: string;
  displayName: string;
  pageCount: number | null;
  indexed: boolean;
  status: "ready" | "reading" | "error";
  progress: LavieReadProgress | null;
  /** Pages read here (null: the server index is used). */
  pages: readonly LaviePageText[] | null;
  error: LavieClassDocumentErrorKind | null;
}

function chipOf(document: LavieClassDocument): LavieDocChip {
  const indexed = classDocumentIndexed(document);
  return {
    displayName: document.display_name,
    error: null,
    fileID: document.file_id,
    indexed,
    pageCount: document.page_count,
    pages: null,
    progress: null,
    status: indexed ? "ready" : "reading",
  };
}

export interface LavieDocSelection {
  items: readonly LavieDocChip[];
  /** Still reading a PDF: the question waits. */
  busy: boolean;
  full: boolean;
  has: (fileID: string) => boolean;
  toggle: (document: LavieClassDocument) => void;
  remove: (fileID: string) => void;
  retry: (fileID: string) => void;
  clear: () => void;
  selected: () => LavieSelectedDocument[];
}

export function useLavieClassDocSelection(
  tenantID: string,
  classID: string | null,
): LavieDocSelection {
  const [items, setItems] = useState<readonly LavieDocChip[]>([]);
  const [scope, setScope] = useState(`${tenantID}:${classID ?? ""}`);
  const controllers = useRef(new Map<string, AbortController>());
  const itemsRef = useRef(items);
  useEffect(() => {
    itemsRef.current = items;
  });

  const abortAll = useCallback(() => {
    for (const controller of controllers.current.values()) controller.abort();
    controllers.current.clear();
  }, []);

  // Another class (or tenant): its documents never follow.
  const nextScope = `${tenantID}:${classID ?? ""}`;
  if (scope !== nextScope) {
    setScope(nextScope);
    setItems([]);
  }
  useEffect(() => abortAll, [abortAll, nextScope]);

  const patch = useCallback(
    (fileID: string, update: (chip: LavieDocChip) => LavieDocChip) =>
      setItems((current) =>
        current.map((chip) => (chip.fileID === fileID ? update(chip) : chip)),
      ),
    [],
  );

  const read = useCallback(
    (fileID: string) => {
      if (!classID) return;
      controllers.current.get(fileID)?.abort();
      const controller = new AbortController();
      controllers.current.set(fileID, controller);
      patch(fileID, (chip) => ({
        ...chip,
        error: null,
        pages: null,
        progress: null,
        status: "reading",
      }));
      void (async () => {
        try {
          const { readLavieClassDocumentPages } =
            await import("./lavieClassDocumentText");
          const result = await readLavieClassDocumentPages({
            classID,
            fileID,
            onProgress: (progress) => {
              if (!controller.signal.aborted)
                patch(fileID, (chip) => ({ ...chip, progress }));
            },
            pageBytes: LAVIE_RUN_PAGES_BYTES,
            signal: controller.signal,
            tenantID,
          });
          if (controller.signal.aborted) return;
          patch(fileID, (chip) => ({
            ...chip,
            pageCount: result.pageCount,
            pages: result.pages,
            progress: null,
            status: "ready",
          }));
        } catch (error) {
          if (controller.signal.aborted) return;
          patch(fileID, (chip) => ({
            ...chip,
            error: classDocumentErrorKind(error),
            progress: null,
            status: "error",
          }));
        } finally {
          if (controllers.current.get(fileID) === controller)
            controllers.current.delete(fileID);
        }
      })();
    },
    [classID, patch, tenantID],
  );

  const remove = useCallback((fileID: string) => {
    controllers.current.get(fileID)?.abort();
    controllers.current.delete(fileID);
    setItems((current) => current.filter((chip) => chip.fileID !== fileID));
  }, []);

  const toggle = useCallback(
    (document: LavieClassDocument) => {
      const current = itemsRef.current;
      if (current.some((chip) => chip.fileID === document.file_id)) {
        remove(document.file_id);
        return;
      }
      if (
        !classDocumentSelectable(document) ||
        current.length >= LAVIE_CLASS_DOCUMENT_LIMIT
      )
        return;
      const chip = chipOf(document);
      const next = [...current, chip];
      itemsRef.current = next;
      setItems(next);
      if (!chip.indexed) read(chip.fileID);
    },
    [read, remove],
  );

  const clear = useCallback(() => {
    abortAll();
    setItems([]);
  }, [abortAll]);

  return useMemo(
    () => ({
      busy: items.some((chip) => chip.status === "reading"),
      clear,
      full: items.length >= LAVIE_CLASS_DOCUMENT_LIMIT,
      has: (fileID: string) => items.some((chip) => chip.fileID === fileID),
      items,
      remove,
      retry: read,
      selected: () =>
        items
          .filter((chip) => chip.status === "ready")
          .map((chip) => ({ fileID: chip.fileID, pages: chip.pages })),
      toggle,
    }),
    [clear, items, read, remove, toggle],
  );
}
