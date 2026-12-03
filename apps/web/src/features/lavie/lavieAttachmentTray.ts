import type {
  LavieAttachment,
  LavieAttachmentKind,
} from "@tutorhub/api-client";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useI18n } from "../../app/i18n";
import {
  countKinds,
  isRetryableAttachmentError,
  LavieAttachmentError,
  limitBreach,
  planLavieFile,
  scanBudget,
  type LavieAttachmentErrorCode,
  type LaviePlan,
} from "./lavieAttachmentRules";
import {
  attachmentFailure,
  prepareLavieFile,
  uploadLavieFile,
  type LaviePrepareProgress,
  type PreparedFile,
  type UploadedFile,
} from "./lavieAttachmentUpload";
import { seedLavieDataFile } from "./lavieDataFiles";
import { seedLaviePreview } from "./laviePreviewCache";

/**
 * LAVIE-02B: the files of one question (composer or edit form). Files are
 * read and uploaded one at a time — a weak laptop never decodes two PDFs at
 * once — and each can be cancelled (`✕`) mid-way. The store lives outside
 * React; components read it through `useSyncExternalStore`.
 */

export type LavieTrayStatus =
  "queued" | "reading" | "uploading" | "ready" | "error";

export interface LavieTrayItem {
  id: string;
  name: string;
  size: number;
  kind: LavieAttachmentKind;
  status: LavieTrayStatus;
  progress: { page: number; pages: number } | null;
  error: LavieAttachmentErrorCode | null;
  retryable: boolean;
  /** `blob:` URL of the normalized image, for the thumbnail. */
  previewURL: string | null;
  attachment: LavieAttachment | null;
  pages: readonly LavieAttachment[];
  pageCount: number | null;
  skippedScans: number;
  /** Already attached to the question being edited. */
  existing: boolean;
}

export interface LavieTrayDeps {
  prepare: typeof prepareLavieFile;
  upload: typeof uploadLavieFile;
}

const defaultDeps: LavieTrayDeps = {
  prepare: prepareLavieFile,
  upload: uploadLavieFile,
};

/** A file the tray starts with: on the question being edited, or restored. */
export interface LavieTrayInitial {
  attachment: LavieAttachment;
  /** Scanned pages of a PDF not yet bound to a question. */
  pages?: readonly LavieAttachment[];
}

function existingItem({ attachment, pages }: LavieTrayInitial): LavieTrayItem {
  const expired =
    attachment.status === "expired" || attachment.status === "rejected";
  return {
    id: attachment.id,
    name: attachment.display_name,
    size: attachment.size_bytes,
    kind: attachment.kind,
    status: expired ? "error" : "ready",
    progress: null,
    error: expired ? "version_conflict" : null,
    retryable: false,
    previewURL: null,
    attachment,
    pages: pages ?? [],
    pageCount: attachment.page_count ?? null,
    skippedScans: 0,
    existing: attachment.status === "attached",
  };
}

function counted(item: LavieTrayItem) {
  return item.status !== "error";
}

export interface LavieTraySnapshot {
  readonly items: readonly LavieTrayItem[];
}

export interface LavieTray {
  getSnapshot(): readonly LavieTrayItem[];
  subscribe(listener: () => void): () => void;
  setTenant(tenantID: string): void;
  add(files: readonly File[]): void;
  remove(id: string): void;
  retry(id: string): void;
  /** Hands the items to a submission; the tray looks empty meanwhile. */
  detach(): LavieTraySnapshot;
  /** A submission failed: the same files come back, ready to resend. */
  restore(snapshot: LavieTraySnapshot): void;
  /** A submission succeeded: frees what the snapshot still holds. */
  discard(snapshot: LavieTraySnapshot): void;
  /** Mounted (again, under StrictMode): queued files may run. */
  activate(): void;
  /** Unmounted: aborts work in flight and revokes thumbnails. */
  dispose(): void;
}

export function createLavieTray(
  initial: readonly LavieTrayInitial[] = [],
  deps: LavieTrayDeps = defaultDeps,
): LavieTray {
  let items: readonly LavieTrayItem[] = initial.map(existingItem);
  let tenantID = "";
  let running = false;
  let disposed = false;
  const sources = new Map<string, { file: File; plan: LaviePlan }>();
  const prepared = new Map<string, PreparedFile>();
  const uploaded = new Map<string, Partial<UploadedFile>>();
  const controllers = new Map<string, AbortController>();
  const listeners = new Set<() => void>();

  const emit = () => {
    for (const listener of listeners) listener();
  };
  const set = (next: readonly LavieTrayItem[]) => {
    items = next;
    emit();
  };
  const update = (id: string, patch: Partial<LavieTrayItem>) => {
    if (!items.some((item) => item.id === id)) return;
    set(items.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  };
  const free = (item: LavieTrayItem) => {
    controllers.get(item.id)?.abort();
    controllers.delete(item.id);
    sources.delete(item.id);
    prepared.delete(item.id);
    uploaded.delete(item.id);
    if (item.previewURL) URL.revokeObjectURL(item.previewURL);
  };
  const countsWithout = (id: string) =>
    countKinds(
      items
        .filter((item) => item.id !== id && counted(item))
        .map((item) => ({ kind: item.kind, pages: item.pages.length })),
    );

  const process = async (id: string) => {
    const source = sources.get(id);
    if (!source) return;
    const controller = new AbortController();
    controllers.set(id, controller);
    const { signal } = controller;
    try {
      let file = prepared.get(id);
      if (!file) {
        update(id, { status: "reading", progress: null });
        file = await deps.prepare(source.file, source.plan, {
          scanBudget: scanBudget(countsWithout(id)),
          signal,
          onProgress: (progress: LaviePrepareProgress) =>
            update(id, {
              progress:
                progress.phase === "pages"
                  ? { page: progress.page, pages: progress.pages }
                  : null,
            }),
        });
        signal.throwIfAborted();
        prepared.set(id, file);
        update(id, {
          pageCount: file.pageCount ?? null,
          previewURL: file.preview ? URL.createObjectURL(file.preview) : null,
          skippedScans: file.skippedScans,
        });
      }
      update(id, { status: "uploading", progress: null });
      const result = await deps.upload(tenantID, file, uploaded.get(id) ?? {}, {
        signal,
        onUploaded: (partial) => uploaded.set(id, partial),
      });
      signal.throwIfAborted();
      if (file.preview) seedLaviePreview(result.attachment.id, file.preview);
      // LAVIE-06B: a Python round reads these bytes from memory.
      seedLavieDataFile(tenantID, result.attachment, file.main.blob);
      update(id, {
        attachment: result.attachment,
        pages: result.pages,
        status: "ready",
      });
    } catch (error) {
      if (signal.aborted) return;
      const code = attachmentFailure(error);
      update(id, {
        error: code,
        progress: null,
        retryable: isRetryableAttachmentError(code),
        status: "error",
      });
    } finally {
      if (controllers.get(id) === controller) controllers.delete(id);
    }
  };

  const pump = async () => {
    if (running || disposed) return;
    running = true;
    try {
      for (;;) {
        const next = items.find((item) => item.status === "queued");
        if (!next || disposed) break;
        await process(next.id);
      }
    } finally {
      running = false;
    }
  };

  const rejected = (
    file: File,
    code: LavieAttachmentErrorCode,
    kind: LavieAttachmentKind = "text",
  ): LavieTrayItem => ({
    id: crypto.randomUUID(),
    name: file.name || "file",
    size: file.size,
    kind,
    status: "error",
    progress: null,
    error: code,
    retryable: false,
    previewURL: null,
    attachment: null,
    pages: [],
    pageCount: null,
    skippedScans: 0,
    existing: false,
  });

  return {
    getSnapshot: () => items,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    setTenant(next) {
      tenantID = next;
    },
    add(files) {
      let next = [...items];
      for (const file of files) {
        let plan: LaviePlan;
        try {
          plan = planLavieFile(file);
        } catch (error) {
          next.push(
            rejected(
              file,
              error instanceof LavieAttachmentError
                ? error.code
                : "unsupported_media_type",
            ),
          );
          continue;
        }
        const counts = countKinds(
          next
            .filter(counted)
            .map((item) => ({ kind: item.kind, pages: item.pages.length })),
        );
        const breach = limitBreach(counts, plan.kind);
        if (breach) {
          next.push(rejected(file, breach, plan.kind));
          continue;
        }
        const id = crypto.randomUUID();
        sources.set(id, { file, plan });
        next = [
          ...next,
          {
            id,
            name: file.name || "file",
            size: file.size,
            kind: plan.kind,
            status: "queued",
            progress: null,
            error: null,
            retryable: false,
            previewURL: null,
            attachment: null,
            pages: [],
            pageCount: null,
            skippedScans: 0,
            existing: false,
          },
        ];
      }
      set(next);
      void pump();
    },
    remove(id) {
      const item = items.find((entry) => entry.id === id);
      if (!item) return;
      free(item);
      set(items.filter((entry) => entry.id !== id));
    },
    retry(id) {
      const item = items.find((entry) => entry.id === id);
      if (!item || !item.retryable || !sources.has(id)) return;
      update(id, { error: null, retryable: false, status: "queued" });
      void pump();
    },
    detach() {
      const snapshot = { items };
      set([]);
      return snapshot;
    },
    restore(snapshot) {
      // Anything added since stays after the restored files.
      set([...snapshot.items, ...items]);
    },
    discard(snapshot) {
      for (const item of snapshot.items) free(item);
    },
    activate() {
      disposed = false;
      void pump();
    },
    dispose() {
      disposed = true;
      for (const item of items) free(item);
    },
  };
}

/** One tray for the component's lifetime (aborts and revokes on unmount). */
export function useLavieTray(
  tenantID: string,
  initial: readonly LavieTrayInitial[] = [],
) {
  const [tray] = useState(() => createLavieTray(initial));
  const items = useSyncExternalStore(
    tray.subscribe,
    tray.getSnapshot,
    tray.getSnapshot,
  );
  useEffect(() => {
    tray.setTenant(tenantID);
  }, [tenantID, tray]);
  useEffect(() => {
    tray.activate();
    return () => tray.dispose();
  }, [tray]);
  return { items, tray };
}

/** Ready files as they would start a new tray (to reopen an edit form). */
export function trayRestorePoint(
  items: readonly LavieTrayItem[],
): LavieTrayInitial[] {
  return items.flatMap((item) =>
    item.status === "ready" && item.attachment
      ? [{ attachment: item.attachment, pages: item.pages }]
      : [],
  );
}

export interface LavieTraySummary {
  /** Still reading or uploading: sending waits. */
  busy: boolean;
  /** IDs to send: each file, and the scanned pages of new PDFs. */
  attachmentIDs: string[];
  /** Files shown on the question (no page images). */
  attachments: LavieAttachment[];
}

export function summarizeTray(
  items: readonly LavieTrayItem[],
): LavieTraySummary {
  const attachmentIDs: string[] = [];
  const attachments: LavieAttachment[] = [];
  let busy = false;
  for (const item of items) {
    if (
      item.status === "queued" ||
      item.status === "reading" ||
      item.status === "uploading"
    )
      busy = true;
    if (item.status !== "ready" || !item.attachment) continue;
    attachments.push(item.attachment);
    attachmentIDs.push(item.attachment.id);
    for (const page of item.pages) attachmentIDs.push(page.id);
  }
  return { attachmentIDs, attachments, busy };
}

/**
 * Files from a paste: only when no text came with them, so copying a
 * paragraph from Word pastes words, not a picture of them.
 */
export function pastedFiles(data: DataTransfer | null): File[] {
  if (!data) return [];
  if (data.getData("text/plain").trim()) return [];
  return Array.from(data.files ?? []);
}

/** Says out loud when a file becomes ready or fails. */
export function useTrayAnnouncements(
  items: readonly LavieTrayItem[],
  announce: (text: string) => void,
) {
  const { t } = useI18n();
  const seen = useRef(new Map<string, LavieTrayStatus>());
  useEffect(() => {
    const previous = seen.current;
    const next = new Map<string, LavieTrayStatus>();
    let message = "";
    for (const item of items) {
      next.set(item.id, item.status);
      const before = previous.get(item.id);
      if (before === item.status) continue;
      if (item.status === "ready" && before !== undefined) {
        message = t("lavie.fileReadyNamed", { name: item.name });
      } else if (item.status === "error" && item.error) {
        message = t("lavie.fileFailedNamed", {
          name: item.name,
          reason: t(`lavie.fileError.${item.error}` as const),
        });
      }
    }
    seen.current = next;
    if (message) announce(message);
  }, [announce, items, t]);
}
