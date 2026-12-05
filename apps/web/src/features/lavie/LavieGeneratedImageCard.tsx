import type { LavieImageAspectRatio } from "@tutorhub/api-client";
import { Download, ImageOff, Pencil, RotateCcw } from "lucide-react";
import { lazy, Suspense, useEffect, useId, useRef, useState } from "react";
import { useI18n } from "../../app/i18n";
import { LavieMark } from "../../components/LavieMark";
import type { LavieImageRef } from "./lavieArtifactModel";
import { formatBytes } from "./lavieAttachmentRules";
import {
  fetchLavieGeneratedImage,
  saveLavieBlob,
} from "./lavieGeneratedImages";
import { lavieImageFileName, useLavieImageActions } from "./lavieImageModel";
import { useLavieTenant } from "./laviePreviewCache";

/**
 * LAVIE-06B: an AI-generated picture inside an answer. It is always marked
 * "AI-generated" (sparkle icon); it opens in a lightbox (Escape closes it and focus
 * returns here), downloads as PNG, and can be made again or re-described.
 */

// The lightbox is only needed once a picture is opened.
const LavieImageLightbox = lazy(() => import("./LavieImageLightbox"));

type LoadState =
  | { state: "loading"; url: null }
  | { state: "ready"; url: string }
  | { state: "error"; url: null };

/** A `blob:` URL for the picture while the card is mounted. */
function useGeneratedImage(tenantID: string, imageID: string) {
  const [attempt, setAttempt] = useState(0);
  const key = `${tenantID}:${imageID}:${attempt}`;
  const [result, setResult] = useState<{
    key: string;
    url: string | null;
  } | null>(null);
  useEffect(() => {
    const abort = new AbortController();
    let url: string | null = null;
    fetchLavieGeneratedImage(tenantID, imageID, "inline", abort.signal).then(
      (blob) => {
        if (abort.signal.aborted) return;
        url = URL.createObjectURL(blob);
        setResult({ key, url });
      },
      () => {
        if (!abort.signal.aborted) setResult({ key, url: null });
      },
    );
    return () => {
      abort.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [imageID, key, tenantID]);
  const current = result?.key === key ? result : null;
  const view: LoadState = !current
    ? { state: "loading", url: null }
    : current.url
      ? { state: "ready", url: current.url }
      : { state: "error", url: null };
  return { ...view, retry: () => setAttempt((value) => value + 1) };
}

/** The place of a picture still being made, at the ratio asked for. */
export function LavieImageShimmer({ ratio }: { ratio: LavieImageAspectRatio }) {
  const { t } = useI18n();
  return (
    <div className="lavie-gen-image" data-ratio={ratio} data-state="generating">
      <div className="lavie-gen-image__frame lavie-gen-image__shimmer">
        <span className="lavie-gen-image__generating" role="status">
          {t("lavie.imageGenerating")}
        </span>
      </div>
    </div>
  );
}

export function LavieGeneratedImageCard({
  image,
  messageID,
}: {
  image: LavieImageRef;
  /** The answer it belongs to (once the server named it). */
  messageID: string | null;
}) {
  const { language, t } = useI18n();
  const tenantID = useLavieTenant();
  const actions = useLavieImageActions();
  const view = useGeneratedImage(tenantID, image.imageID);
  const opener = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState<"idle" | "busy" | "failed">("idle");
  const [explain, setExplain] = useState(false);
  const reasonID = useId();
  const ratio = image.aspectRatio;
  const alt = t("lavie.imageAlt", { ratio });
  const locked = actions?.lockedReason ?? null;

  const download = async () => {
    setSaving("busy");
    try {
      const blob = await fetchLavieGeneratedImage(
        tenantID,
        image.imageID,
        "attachment",
      );
      saveLavieBlob(lavieImageFileName(image.imageID), blob);
      setSaving("idle");
    } catch {
      setSaving("failed");
    }
  };

  return (
    <figure
      className="lavie-gen-image"
      data-image-id={image.imageID}
      data-ratio={ratio}
      data-state={view.state}
    >
      <div className="lavie-gen-image__frame">
        {view.state === "ready" ? (
          <button
            aria-haspopup="dialog"
            aria-label={t("lavie.imageOpen")}
            className="lavie-gen-image__open"
            onClick={() => setOpen(true)}
            ref={opener}
            type="button"
          >
            <img alt={alt} decoding="async" src={view.url} />
          </button>
        ) : view.state === "error" ? (
          <button
            aria-label={t("lavie.imageReload")}
            className="lavie-gen-image__retry"
            onClick={view.retry}
            type="button"
          >
            <ImageOff aria-hidden="true" />
            <span>{t("lavie.imageLoadFailed")}</span>
            <RotateCcw aria-hidden="true" />
          </button>
        ) : (
          <span
            aria-label={t("lavie.imageLoading")}
            className="lavie-gen-image__placeholder lavie-gen-image__shimmer"
            role="img"
          />
        )}
        <span className="lavie-gen-image__badge">
          <LavieMark />
          {t("lavie.imageBadge")}
        </span>
      </div>
      <figcaption className="lavie-gen-image__caption">
        <span className="lavie-gen-image__meta">
          {t("lavie.imageMeta", {
            height: image.height,
            ratio,
            size: formatBytes(image.sizeBytes, language),
            width: image.width,
          })}
        </span>
        <span className="lavie-gen-image__actions">
          <button
            aria-busy={saving === "busy" || undefined}
            aria-label={t("lavie.imageDownloadLabel")}
            className="lavie-pill"
            disabled={saving === "busy"}
            onClick={() => void download()}
            type="button"
          >
            <Download aria-hidden="true" />
            {t("lavie.imageDownload")}
          </button>
          {actions && messageID && (
            <>
              <button
                aria-describedby={locked ? reasonID : undefined}
                aria-disabled={locked ? true : undefined}
                aria-label={t("lavie.imageRegenerateLabel", { ratio })}
                className="lavie-pill"
                onClick={() => {
                  if (locked) setExplain(true);
                  else {
                    setExplain(false);
                    actions.regenerate(messageID, ratio);
                  }
                }}
                type="button"
              >
                <RotateCcw aria-hidden="true" />
                {t("lavie.imageRegenerate")}
              </button>
              <button
                aria-label={t("lavie.imageEditLabel")}
                className="lavie-pill"
                onClick={() => actions.edit(messageID, ratio)}
                type="button"
              >
                <Pencil aria-hidden="true" />
                {t("lavie.imageEdit")}
              </button>
            </>
          )}
        </span>
        {locked && (
          <span className="visually-hidden" id={reasonID}>
            {locked}
          </span>
        )}
        {explain && locked && (
          <span className="lavie-gen-image__note" role="status">
            {locked}
          </span>
        )}
        {saving === "failed" && (
          <span className="lavie-gen-image__note" role="status">
            {t("lavie.imageDownloadFailed")}
          </span>
        )}
      </figcaption>
      {open && view.state === "ready" && (
        <Suspense
          fallback={
            <span className="visually-hidden" role="status">
              {t("lavie.imageLoading")}
            </span>
          }
        >
          <LavieImageLightbox
            alt={alt}
            onClose={() => setOpen(false)}
            ratio={ratio}
            returnFocus={opener}
            url={view.url}
          />
        </Suspense>
      )}
    </figure>
  );
}
