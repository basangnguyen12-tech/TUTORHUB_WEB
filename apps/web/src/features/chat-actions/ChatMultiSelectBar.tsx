import { Copy, RotateCcw, Star, Trash2 } from "lucide-react";
import { useI18n } from "../../app/i18n";
import "./chatActions.css";

/**
 * MSG-ACTIONS-ZALO-01 (Zalo ref c2ba7152): the "N Selected" bar above the
 * composer while several messages are selected. Unsend asks once, inline.
 */
export function ChatMultiSelectBar({
  canRecall,
  confirmingRecall,
  count,
  onCancel,
  onCancelRecall,
  onConfirmRecall,
  onCopy,
  onHide,
  onRecall,
  onStar,
  recallPending,
}: {
  canRecall: boolean;
  confirmingRecall: boolean;
  count: number;
  onCancel: () => void;
  onCancelRecall: () => void;
  onConfirmRecall: () => void;
  onCopy: () => void;
  onHide: () => void;
  onRecall: () => void;
  onStar: () => void;
  recallPending: boolean;
}) {
  const { t } = useI18n();
  const empty = count === 0;
  return (
    <div
      aria-label={t("chatActions.selectionBar")}
      className="conversation-select-bar"
      role="group"
    >
      <span className="conversation-select-bar__count">
        <span className="conversation-select-bar__badge">{count}</span>
        <span>{t("chatActions.selected")}</span>
      </span>
      {confirmingRecall ? (
        <div className="conversation-select-bar__actions" role="group">
          <span className="conversation-select-bar__question">
            {t("chatActions.bulkRecallConfirm", { count })}
          </span>
          <button
            autoFocus
            className="conversation-select-bar__button"
            data-tone="danger"
            disabled={recallPending}
            onClick={onConfirmRecall}
            type="button"
          >
            <RotateCcw aria-hidden="true" />
            {recallPending
              ? t("conversations.recalling")
              : t("chatActions.bulkRecall")}
          </button>
          <button
            className="conversation-select-bar__button"
            disabled={recallPending}
            onClick={onCancelRecall}
            type="button"
          >
            {t("conversations.editCancel")}
          </button>
        </div>
      ) : (
        <div className="conversation-select-bar__actions">
          <button
            className="conversation-select-bar__button"
            disabled={empty}
            onClick={onCopy}
            type="button"
          >
            <Copy aria-hidden="true" />
            {t("chatActions.bulkCopy")}
          </button>
          <button
            className="conversation-select-bar__button"
            disabled={empty}
            onClick={onStar}
            type="button"
          >
            <Star aria-hidden="true" />
            {t("chatActions.bulkStar")}
          </button>
          <button
            className="conversation-select-bar__button"
            data-tone="danger"
            disabled={empty || !canRecall}
            onClick={onRecall}
            type="button"
          >
            <RotateCcw aria-hidden="true" />
            {t("chatActions.bulkRecall")}
          </button>
          <button
            aria-label={t("chatActions.bulkDeleteLabel")}
            className="conversation-select-bar__button"
            data-tone="danger"
            disabled={empty}
            onClick={onHide}
            type="button"
          >
            <Trash2 aria-hidden="true" />
            {t("chatActions.bulkDelete")}
          </button>
        </div>
      )}
      <button
        className="conversation-select-bar__cancel"
        disabled={recallPending}
        onClick={onCancel}
        type="button"
      >
        {t("chatActions.bulkCancel")}
      </button>
    </div>
  );
}
