import {
  APIRequestError,
  getLavieAttachmentContent,
  issueLavieAttachmentDownload,
  type LavieAttachment,
} from "@tutorhub/api-client";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
} from "react";
import { lavieBaseUrl } from "./lavieQueries";

/**
 * LAVIE-02B: session cache of attachment bytes keyed by attachment ID. A
 * picture is fetched once through a 2-minute download capability (a new one
 * is requested if it expired), and its `blob:` URL lives only while some
 * message shows it; the last viewer revokes it. Images the user just
 * uploaded are seeded from the normalized bytes, so they never round-trip.
 */

/** The tenant whose Lavie files the messages below show and download. */
export const LavieTenantContext = createContext("");

export function useLavieTenant() {
  return useContext(LavieTenantContext);
}

const IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);
const MAX_BLOBS = 32;

interface Entry {
  blob: Blob | null;
  url: string | null;
  refs: number;
  loading: boolean;
  failed: boolean;
}

const entries = new Map<string, Entry>();
const listeners = new Set<() => void>();

function notify() {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function entry(id: string) {
  let found = entries.get(id);
  if (!found) {
    found = { blob: null, failed: false, loading: false, refs: 0, url: null };
    entries.set(id, found);
  }
  return found;
}

function trim() {
  if (entries.size <= MAX_BLOBS) return;
  for (const [id, item] of entries) {
    if (entries.size <= MAX_BLOBS) break;
    if (item.refs === 0 && !item.loading) {
      if (item.url) URL.revokeObjectURL(item.url);
      entries.delete(id);
    }
  }
}

/** Remembers the bytes just uploaded for this attachment. */
export function seedLaviePreview(id: string, blob: Blob) {
  const item = entry(id);
  item.blob = blob;
  item.failed = false;
  trim();
}

/** Bytes of one of the user's own attachments. */
export async function fetchLavieAttachment(
  tenantID: string,
  attachmentID: string,
  signal?: AbortSignal,
): Promise<Blob> {
  const options = { baseUrl: lavieBaseUrl(), signal };
  for (let attempt = 0; ; attempt += 1) {
    const capability = await issueLavieAttachmentDownload(
      tenantID,
      attachmentID,
      options,
    );
    try {
      return await getLavieAttachmentContent(
        tenantID,
        attachmentID,
        capability,
        options,
      );
    } catch (error) {
      // The GET capability expires after two minutes: ask once more.
      const expired =
        error instanceof APIRequestError &&
        [401, 403, 404, 410].includes(error.status);
      if (!expired || attempt > 0) throw error;
    }
  }
}

function showURL(item: Entry) {
  if (item.refs > 0 && !item.url && item.blob) {
    item.url = URL.createObjectURL(item.blob);
  }
}

function retain(tenantID: string, id: string, mediaType: string) {
  const item = entry(id);
  item.refs += 1;
  if (item.blob) {
    showURL(item);
    notify();
    return;
  }
  if (item.loading) return;
  item.loading = true;
  item.failed = false;
  notify();
  fetchLavieAttachment(tenantID, id).then(
    (blob) => {
      item.loading = false;
      // Only a raster type the browser cannot run as a document.
      item.blob = new Blob([blob], { type: mediaType });
      showURL(item);
      trim();
      notify();
    },
    () => {
      item.loading = false;
      item.failed = true;
      notify();
    },
  );
}

function release(id: string) {
  const item = entries.get(id);
  if (!item) return;
  item.refs = Math.max(0, item.refs - 1);
  // Deferred, so a message re-mounting in the same commit keeps its URL.
  window.setTimeout(() => {
    if (item.refs === 0 && item.url) {
      URL.revokeObjectURL(item.url);
      item.url = null;
    }
  }, 0);
}

function snapshot(id: string) {
  const item = entries.get(id);
  if (item?.url) return `ready ${item.url}`;
  if (item?.failed) return "error";
  return "loading";
}

export type LaviePreviewState =
  | { state: "loading"; url: null }
  | { state: "ready"; url: string }
  | { state: "error"; url: null };

export function isLavieImage(attachment: LavieAttachment) {
  return (
    (attachment.kind === "image" || attachment.kind === "pdf_page_image") &&
    IMAGE_TYPES.has(attachment.media_type)
  );
}

/** A `blob:` URL for an image attachment while the caller is mounted. */
export function useLaviePreview(
  tenantID: string,
  attachment: LavieAttachment,
): LaviePreviewState & { retry: () => void } {
  const [attempt, setAttempt] = useState(0);
  const usable = isLavieImage(attachment) && attachment.status !== "expired";
  const id = attachment.id;
  const value = useSyncExternalStore(
    subscribe,
    () => (usable ? snapshot(id) : "error"),
    () => "loading",
  );
  const mediaType = attachment.media_type;
  useEffect(() => {
    if (!usable) return undefined;
    retain(tenantID, id, mediaType);
    return () => release(id);
  }, [attempt, id, mediaType, tenantID, usable]);
  const retry = useCallback(() => setAttempt((count) => count + 1), []);
  if (value.startsWith("ready "))
    return { state: "ready", url: value.slice(6), retry };
  return value === "error"
    ? { state: "error", url: null, retry }
    : { state: "loading", url: null, retry };
}

/** Saves one of the user's own files; never opened in the page. */
export async function downloadLavieAttachment(
  tenantID: string,
  attachment: LavieAttachment,
) {
  const blob = await fetchLavieAttachment(tenantID, attachment.id);
  const url = URL.createObjectURL(
    new Blob([blob], { type: "application/octet-stream" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = attachment.display_name;
  link.rel = "noopener";
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Test helper: forgets every cached blob and URL. */
export function resetLaviePreviewsForTests() {
  for (const item of entries.values())
    if (item.url) URL.revokeObjectURL(item.url);
  entries.clear();
}
