import type { LavieImageAspectRatio } from "@tutorhub/api-client";
import { Dialog, DialogContent, DialogTitle } from "@tutorhub/ui";
import type { RefObject } from "react";
import { useI18n } from "../../app/i18n";

/**
 * LAVIE-06B: an AI-generated picture at full size. Escape or ✕ closes it,
 * and focus goes back to the picture that opened it.
 */
export default function LavieImageLightbox({
  alt,
  onClose,
  ratio,
  returnFocus,
  url,
}: {
  alt: string;
  onClose: () => void;
  ratio: LavieImageAspectRatio;
  returnFocus: RefObject<HTMLButtonElement | null>;
  url: string;
}) {
  const { t } = useI18n();
  return (
    <Dialog
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      open
    >
      <DialogContent
        aria-describedby={undefined}
        className="conversations-dialog lavie-lightbox lavie-gen-lightbox"
        closeLabel={t("lavie.imageLightboxClose")}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          if (returnFocus.current?.isConnected) returnFocus.current.focus();
        }}
      >
        <DialogTitle className="lavie-lightbox__title">
          {t("lavie.imageLightboxTitle", { ratio })}
        </DialogTitle>
        <div className="lavie-lightbox__stage">
          <img alt={alt} src={url} />
        </div>
        <span className="lavie-gen-image__badge lavie-gen-lightbox__badge">
          {t("lavie.imageBadge")}
        </span>
      </DialogContent>
    </Dialog>
  );
}
