import type { LavieAttachment, LavieMessageQuote } from "@tutorhub/api-client";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from "@tutorhub/ui";
import { Download, ImageOff, Quote, ZoomIn, ZoomOut } from "lucide-react";
import { useState } from "react";
import { useI18n } from "../../app/i18n";
import { LavieFileIcon } from "./LavieAttachmentChips";
import { formatBytes } from "./lavieAttachmentRules";
import {
  downloadLavieAttachment,
  isLavieImage,
  useLaviePreview,
  useLavieTenant,
} from "./laviePreviewCache";

/**
 * LAVIE-02B: what a question was asked about — its pictures (a lightbox
 * opens them; Escape closes it and focus returns to the thumbnail), its
 * documents (a card with Download, never opened in the page) and the quoted
 * message.
 */

function LavieImageTile({ attachment }: { attachment: LavieAttachment }) {
  const { t } = useI18n();
  const tenantID = useLavieTenant();
  const preview = useLaviePreview(tenantID, attachment);
  const [zoomed, setZoomed] = useState(false);
  const name = attachment.display_name;

  if (attachment.status === "expired") {
    return (
      <span className="lavie-image lavie-image--gone">
        <ImageOff aria-hidden="true" />
        <span>{t("lavie.attachmentExpired")}</span>
      </span>
    );
  }
  if (preview.state === "loading") {
    return (
      <span
        aria-label={t("lavie.attachmentLoading")}
        className="lavie-image lavie-image--loading"
        role="img"
      />
    );
  }
  if (preview.state === "error") {
    return (
      <button
        aria-label={t("lavie.attachmentReload", { name })}
        className="lavie-image lavie-image--gone"
        onClick={preview.retry}
        type="button"
      >
        <ImageOff aria-hidden="true" />
        <span>{t("lavie.attachmentFailed")}</span>
      </button>
    );
  }
  return (
    <Dialog onOpenChange={(open) => !open && setZoomed(false)}>
      <DialogTrigger asChild>
        <button
          aria-label={t("lavie.attachmentOpen", { name })}
          className="lavie-image"
          type="button"
        >
          <img alt="" decoding="async" src={preview.url} />
        </button>
      </DialogTrigger>
      <DialogContent
        aria-describedby={undefined}
        className="conversations-dialog lavie-lightbox"
        closeLabel={t("lavie.lightboxClose")}
      >
        <DialogTitle className="lavie-lightbox__title">{name}</DialogTitle>
        {/* Zoomed, the picture scrolls: the stage takes focus for the keys. */}
        <div
          aria-label={zoomed ? name : undefined}
          className="lavie-lightbox__stage"
          data-zoomed={zoomed || undefined}
          role={zoomed ? "group" : undefined}
          tabIndex={zoomed ? 0 : undefined}
        >
          <img alt={name} src={preview.url} />
        </div>
        <button
          aria-pressed={zoomed}
          className="lavie-pill lavie-lightbox__zoom"
          onClick={() => setZoomed((value) => !value)}
          type="button"
        >
          {zoomed ? (
            <ZoomOut aria-hidden="true" />
          ) : (
            <ZoomIn aria-hidden="true" />
          )}
          {zoomed ? t("lavie.lightboxZoomOut") : t("lavie.lightboxZoomIn")}
        </button>
      </DialogContent>
    </Dialog>
  );
}

function LavieFileCard({ attachment }: { attachment: LavieAttachment }) {
  const { language, t } = useI18n();
  const tenantID = useLavieTenant();
  const [state, setState] = useState<"idle" | "busy" | "failed">("idle");
  const name = attachment.display_name;
  const expired = attachment.status === "expired";
  const meta = [
    t(`lavie.fileKind.${attachment.kind}` as const),
    formatBytes(attachment.size_bytes, language),
    attachment.page_count
      ? t("lavie.filePageCount", { count: attachment.page_count })
      : "",
    expired ? t("lavie.attachmentExpired") : "",
  ]
    .filter(Boolean)
    .join(" · ");
  const download = async () => {
    setState("busy");
    try {
      await downloadLavieAttachment(tenantID, attachment);
      setState("idle");
    } catch {
      setState("failed");
    }
  };
  return (
    <div
      className="lavie-file lavie-file--card"
      data-status={attachment.status}
    >
      <span className="lavie-file__thumb">
        <LavieFileIcon kind={attachment.kind} />
      </span>
      <span className="lavie-file__body">
        <span className="lavie-file__name" title={name}>
          {name}
        </span>
        <span className="lavie-file__meta">{meta}</span>
        {state === "failed" && (
          <span className="lavie-file__error" role="status">
            {t("lavie.attachmentDownloadFailed")}
          </span>
        )}
      </span>
      {!expired && (
        <button
          aria-busy={state === "busy" || undefined}
          aria-label={t("lavie.attachmentDownload", { name })}
          className="lavie-file__action"
          disabled={state === "busy"}
          onClick={() => void download()}
          type="button"
        >
          <Download aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

export function LavieQuoteCard({ quote }: { quote: LavieMessageQuote }) {
  const { t } = useI18n();
  return (
    <figure className="lavie-quote-card" data-kind={quote.kind}>
      <figcaption className="lavie-quote-card__label">
        <Quote aria-hidden="true" />
        {t("lavie.quoteLabel")}
        {quote.kind === "code" ? ` · ${t("lavie.quoteCode")}` : ""}
      </figcaption>
      {quote.kind === "code" ? (
        <pre className="lavie-quote-card__code">
          <code>{quote.excerpt}</code>
        </pre>
      ) : (
        <blockquote className="lavie-quote-card__text">
          {quote.excerpt}
        </blockquote>
      )}
    </figure>
  );
}

export interface LavieMessageSourcesProps {
  attachments: readonly LavieAttachment[];
  quote: LavieMessageQuote | null;
}

/** Files and quote of one question; nothing when it had neither. */
export function LavieMessageSources({
  attachments,
  quote,
}: LavieMessageSourcesProps) {
  const { t } = useI18n();
  // Rendered PDF pages belong to their PDF card, never shown on their own.
  const visible = attachments.filter((item) => item.kind !== "pdf_page_image");
  const images = visible.filter(
    (item) =>
      item.kind === "image" &&
      (isLavieImage(item) || item.status === "expired"),
  );
  const files = visible.filter((item) => !images.includes(item));
  if (!quote && visible.length === 0) return null;
  return (
    <div className="lavie-sources">
      {quote && <LavieQuoteCard quote={quote} />}
      {images.length > 0 && (
        <ul
          aria-label={t("lavie.attachments")}
          className="lavie-sources__images"
        >
          {images.map((item) => (
            <li key={item.id}>
              <LavieImageTile attachment={item} />
            </li>
          ))}
        </ul>
      )}
      {files.length > 0 && (
        <ul
          aria-label={t("lavie.attachments")}
          className="lavie-sources__files"
        >
          {files.map((item) => (
            <li key={item.id}>
              <LavieFileCard attachment={item} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
