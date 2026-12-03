import {
  APIRequestError,
  getLavieImageContent,
  issueLavieImageDownload,
} from "@tutorhub/api-client";
import { registerPrivateSessionMemoryCleanup } from "../../app/session";
import { lavieBaseUrl } from "./lavieQueries";

/**
 * LAVIE-06B: bytes of AI-generated pictures. Each read asks the server for
 * a short-lived capability (`inline` to show, `attachment` to save) and the
 * SDK checks the bytes are a PNG of at most 10 MiB. The few pictures shown
 * last stay in memory (never in any storage), so a card that re-mounts when
 * the streamed answer becomes the saved one does not download again; the
 * cache is emptied on sign-out.
 */

const MAX_CACHED = 8;
const cache = new Map<string, Blob>();

function cacheKey(tenantID: string, imageID: string) {
  return `${tenantID}:${imageID}`;
}

registerPrivateSessionMemoryCleanup(() => cache.clear());

export async function fetchLavieGeneratedImage(
  tenantID: string,
  imageID: string,
  disposition: "inline" | "attachment",
  signal?: AbortSignal,
): Promise<Blob> {
  const key = cacheKey(tenantID, imageID);
  const cached = disposition === "inline" ? cache.get(key) : undefined;
  if (cached) return cached;
  const options = { baseUrl: lavieBaseUrl(), signal };
  for (let attempt = 0; ; attempt += 1) {
    const capability = await issueLavieImageDownload(
      tenantID,
      imageID,
      disposition,
      options,
    );
    try {
      const blob = await getLavieImageContent(
        tenantID,
        imageID,
        capability,
        options,
      );
      cache.delete(key);
      cache.set(key, blob);
      for (const old of cache.keys()) {
        if (cache.size <= MAX_CACHED) break;
        cache.delete(old);
      }
      return blob;
    } catch (error) {
      // A capability lives two minutes: ask once more if it expired.
      const expired =
        error instanceof APIRequestError &&
        [401, 403, 404, 410].includes(error.status);
      if (!expired || attempt > 0) throw error;
    }
  }
}

/** Saves a blob through a temporary `<a download>` (no navigation). */
export function saveLavieBlob(name: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  anchor.rel = "noopener";
  anchor.hidden = true;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
}
