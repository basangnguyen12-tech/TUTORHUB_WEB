import { FileText } from "lucide-react";
import { useI18n } from "../../app/i18n";
import {
  useLavieCitationList,
  useLavieDocumentOpener,
} from "./lavieClassContext";

/**
 * LAVIE-04B: a class-document citation inside an answer, where the server
 * verified it: `📄 <file> · tr. <page>`. A verified citation in a class
 * conversation is a button that opens the PDF at that page; while the
 * answer is still streaming (or in a shared snapshot) it is a plain chip.
 */
export function LavieCitationChip({ index }: { index: number }) {
  const { t } = useI18n();
  const citations = useLavieCitationList();
  const opener = useLavieDocumentOpener();
  const citation = citations?.[index];
  if (!citation) return null;
  const name = citation.displayName?.trim() || t("lavie.citeDocument");
  const content = (
    <>
      <FileText aria-hidden="true" className="lavie-cite__icon" />
      <span className="lavie-cite__name">{name}</span>
      <span className="lavie-cite__page">
        {t("lavie.citePage", { page: citation.page })}
      </span>
    </>
  );
  if (!citation.verified || !opener) {
    return (
      <span
        className="lavie-cite"
        data-state={citation.verified ? "verified" : "pending"}
        title={
          citation.verified
            ? name
            : t("lavie.citePending", { name, page: citation.page })
        }
      >
        {content}
      </span>
    );
  }
  return (
    <button
      className="lavie-cite"
      data-file-id={citation.fileID}
      data-page={citation.page}
      data-state="verified"
      onClick={(event) =>
        opener.open(
          { displayName: name, fileID: citation.fileID, page: citation.page },
          event.currentTarget,
        )
      }
      title={t("lavie.citeOpen", { name, page: citation.page })}
      type="button"
    >
      {content}
    </button>
  );
}
