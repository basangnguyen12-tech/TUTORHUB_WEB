import type {
  LavieAttachment,
  LavieAttachmentKind,
} from "@tutorhub/api-client";
import {
  File as FileIcon,
  FileCode,
  FileSpreadsheet,
  FileText,
  ImageIcon,
  Lock,
  Plus,
  Quote,
  RotateCcw,
  X,
} from "lucide-react";
import { useId, useRef, type ChangeEvent, type ReactNode } from "react";
import { useI18n } from "../../app/i18n";
import { formatBytes, LAVIE_ACCEPT } from "./lavieAttachmentRules";
import type { LavieTrayItem, LavieTrayStatus } from "./lavieAttachmentTray";
import {
  isLavieImage,
  useLaviePreview,
  useLavieTenant,
} from "./laviePreviewCache";

/**
 * LAVIE-02B: the files of a question before it is sent — chips with a
 * thumbnail or icon, what is happening to the file, Retry and Remove. Only
 * normalized PNG/JPEG/WebP bytes ever reach an <img>; PDFs and documents
 * show an icon.
 */

const kindIcons: Record<LavieAttachmentKind, ReactNode> = {
  image: <ImageIcon aria-hidden="true" />,
  pdf: <FileText aria-hidden="true" />,
  pdf_page_image: <ImageIcon aria-hidden="true" />,
  document: <FileText aria-hidden="true" />,
  spreadsheet: <FileSpreadsheet aria-hidden="true" />,
  code: <FileCode aria-hidden="true" />,
  text: <FileText aria-hidden="true" />,
};

export function LavieFileIcon({ kind }: { kind: LavieAttachmentKind }) {
  return kindIcons[kind] ?? <FileIcon aria-hidden="true" />;
}

/** Thumbnail of a stored image (the user's own), or its icon meanwhile. */
export function LavieStoredThumb({
  attachment,
}: {
  attachment: LavieAttachment;
}) {
  const tenantID = useLavieTenant();
  const preview = useLaviePreview(tenantID, attachment);
  return preview.state === "ready" ? (
    <img alt="" decoding="async" src={preview.url} />
  ) : (
    <LavieFileIcon kind={attachment.kind} />
  );
}

function useFileMeta() {
  const { language, t } = useI18n();
  return (item: LavieTrayItem) => {
    switch (item.status) {
      case "queued":
        return t("lavie.fileQueued");
      case "reading":
        return item.progress
          ? t("lavie.filePages", {
              page: item.progress.page,
              pages: item.progress.pages,
            })
          : t("lavie.fileReading");
      case "uploading":
        return t("lavie.fileUploading");
      case "error":
        return item.error
          ? t(`lavie.fileError.${item.error}` as const)
          : t("lavie.fileError.network");
      case "ready":
        return [
          t(`lavie.fileKind.${item.kind}` as const),
          formatBytes(item.size, language),
          item.pageCount
            ? t("lavie.filePageCount", { count: item.pageCount })
            : "",
          item.pages.length > 0
            ? t("lavie.fileScanned", { count: item.pages.length })
            : "",
        ]
          .filter(Boolean)
          .join(" · ");
    }
  };
}

function isWorking(status: LavieTrayStatus) {
  return status === "queued" || status === "reading" || status === "uploading";
}

export interface LavieTrayListProps {
  items: readonly LavieTrayItem[];
  /** The one file an edited question has to keep, if any. */
  lockedID?: string | null;
  onRemove: (id: string) => void;
  onRetry: (id: string) => void;
  /** Extra chips (the quote) shown with the files. */
  children?: ReactNode;
}

export function LavieTrayList({
  children,
  items,
  lockedID = null,
  onRemove,
  onRetry,
}: LavieTrayListProps) {
  const { t } = useI18n();
  const lockID = useId();
  const meta = useFileMeta();
  if (items.length === 0 && !children) return null;
  const skipped = items.find(
    (item) => item.status === "ready" && item.skippedScans > 0,
  );
  return (
    <div className="lavie-tray">
      {children}
      {items.length > 0 && (
        <ul aria-label={t("lavie.attachments")} className="lavie-tray__list">
          {items.map((item) => {
            const locked = item.id === lockedID;
            const working = isWorking(item.status);
            return (
              <li
                className="lavie-file"
                data-status={item.status}
                key={item.id}
              >
                <span className="lavie-file__thumb">
                  {item.previewURL ? (
                    <img alt="" decoding="async" src={item.previewURL} />
                  ) : item.attachment && isLavieImage(item.attachment) ? (
                    <LavieStoredThumb attachment={item.attachment} />
                  ) : (
                    <LavieFileIcon kind={item.kind} />
                  )}
                </span>
                <span className="lavie-file__body">
                  <span className="lavie-file__name" title={item.name}>
                    {item.name}
                  </span>
                  <span className="lavie-file__meta">{meta(item)}</span>
                </span>
                {item.status === "error" && item.retryable && (
                  <button
                    aria-label={t("lavie.fileRetry", { name: item.name })}
                    className="lavie-file__action"
                    onClick={() => onRetry(item.id)}
                    type="button"
                  >
                    <RotateCcw aria-hidden="true" />
                  </button>
                )}
                {locked ? (
                  <button
                    aria-describedby={lockID}
                    aria-disabled="true"
                    aria-label={t("lavie.fileRemove", { name: item.name })}
                    className="lavie-file__action"
                    data-locked="true"
                    type="button"
                  >
                    <Lock aria-hidden="true" />
                  </button>
                ) : (
                  <button
                    aria-label={t("lavie.fileRemove", { name: item.name })}
                    className="lavie-file__action"
                    onClick={() => onRemove(item.id)}
                    type="button"
                  >
                    <X aria-hidden="true" />
                  </button>
                )}
                {working && (
                  <progress
                    aria-hidden="true"
                    className="lavie-file__bar"
                    max={item.progress?.pages}
                    value={item.progress?.page}
                  />
                )}
              </li>
            );
          })}
        </ul>
      )}
      {lockedID && (
        <p className="lavie-tray__hint" id={lockID}>
          {t("lavie.fileLastKept")}
        </p>
      )}
      {skipped && (
        <p className="lavie-tray__hint">
          {t("lavie.fileScanSkipped", { count: skipped.pages.length })}
        </p>
      )}
    </div>
  );
}

export interface LavieQuoteChipProps {
  kind: "text" | "code";
  excerpt: string;
  onRemove: () => void;
}

/** The message being asked about, above the composer's text. */
export function LavieQuoteChip({
  excerpt,
  kind,
  onRemove,
}: LavieQuoteChipProps) {
  const { t } = useI18n();
  return (
    <div className="lavie-quote-chip" data-kind={kind}>
      <Quote aria-hidden="true" className="lavie-quote-chip__icon" />
      <div className="lavie-quote-chip__body">
        <span className="lavie-quote-chip__label">
          {t("lavie.quoteLabel")}
          {kind === "code" ? ` · ${t("lavie.quoteCode")}` : ""}
        </span>
        <span className="lavie-quote-chip__text">{excerpt}</span>
      </div>
      <button
        aria-label={t("lavie.quoteRemove")}
        className="lavie-file__action"
        onClick={onRemove}
        type="button"
      >
        <X aria-hidden="true" />
      </button>
    </div>
  );
}

export interface LavieAttachControl {
  /** Why files cannot be added (uploads turned off), if so. */
  disabledReason: string | null;
  onFiles: (files: File[]) => void;
  /** Called when the disabled `+` is pressed, to explain why. */
  onExplain?: () => void;
}

/** `+`: opens the file picker (or explains why it cannot). */
export function LavieAttachButton({
  disabledReason,
  onExplain,
  onFiles,
}: LavieAttachControl) {
  const { t } = useI18n();
  const input = useRef<HTMLInputElement>(null);
  const reasonID = useId();
  const pick = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    // The same file can be chosen again after it was removed.
    event.target.value = "";
    if (files.length > 0) onFiles(files);
  };
  return (
    <>
      <button
        aria-describedby={disabledReason ? reasonID : undefined}
        aria-disabled={disabledReason ? "true" : undefined}
        aria-label={t("lavie.attach")}
        className="lavie-composer__attach"
        onClick={() => {
          if (disabledReason) onExplain?.();
          else input.current?.click();
        }}
        title={disabledReason ?? t("lavie.attachHint")}
        type="button"
      >
        <Plus aria-hidden="true" />
      </button>
      {disabledReason ? (
        <span className="visually-hidden" id={reasonID}>
          {disabledReason}
        </span>
      ) : (
        <input
          accept={LAVIE_ACCEPT}
          hidden
          multiple
          onChange={pick}
          ref={input}
          tabIndex={-1}
          type="file"
        />
      )}
    </>
  );
}
