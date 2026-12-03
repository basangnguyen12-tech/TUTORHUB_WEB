import { lazy, Suspense } from "react";
import { useI18n } from "../../app/i18n";
import type { LavieVoiceModeDialogProps } from "./LavieVoiceModeDialog";

// LAVIE-05B: the live voice call is its own chunk, loaded only when 🎧 is
// pressed (the type import above is erased from the bundle).
const LavieVoiceModeDialog = lazy(() => import("./LavieVoiceModeDialog"));

export function LavieVoiceDialogSlot(props: LavieVoiceModeDialogProps) {
  const { t } = useI18n();
  return (
    <Suspense
      fallback={
        <span className="visually-hidden" role="status">
          {t("lavie.liveLoading")}
        </span>
      }
    >
      <LavieVoiceModeDialog {...props} />
    </Suspense>
  );
}
