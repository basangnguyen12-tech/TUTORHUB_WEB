// Tệp LavieMemoryDialog.tsx cài đặt hộp thoại 'Bộ nhớ học tập' tuân thủ nguyên tắc Mặc định tắt (Privacy by Default):
// người học toàn quyền bật/tắt tính năng, thêm ghi chú mục tiêu học tập theo từng môn (tối đa 50 mục, 280 ký tự/mục),
// chỉnh sửa, tạm tắt hoặc xóa bất kỳ ghi chú nào vào mọi thời điểm.

import { useQueryClient } from "@tanstack/react-query";
import {
  APIRequestError,
  clearLavieMemories,
  createLavieMemory,
  hideLavieMemory,
  updateLavieMemory,
  updateLavieMemoryPreferences,
  type LavieMemory,
  type LavieMemoryList,
  type LavieMemoryPatch,
  type LavieSubject,
} from "@tutorhub/api-client";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  ErrorState,
  ForbiddenState,
  Skeleton,
  SkeletonGroup,
} from "@tutorhub/ui";
import { Brain, Pencil, Plus, RefreshCw, Trash2 } from "lucide-react";
import { useId, useState, type FormEvent } from "react";
import { useI18n, type TranslationKey } from "../../app/i18n";
import { useLavieMemories } from "./lavieLearningQueries";
import {
  charCount,
  isLavieSubject,
  LAVIE_MEMORY_LIMIT,
  LAVIE_MEMORY_MAX_ITEMS,
  LAVIE_SUBJECTS,
  learningErrorKind,
  subjectLabels,
  validLearningText,
  type LavieLearningErrorKind,
} from "./lavieLearningModel";
import { lavieBaseUrl, lavieQueryKeys, withLavieWrite } from "./lavieQueries";
import "./lavieLearning.css";

export interface LavieMemoryDialogProps {
  tenantID: string;
  returnFocus: HTMLElement | null;
  onClose: () => void;
}

const learningErrorLabels: Record<LavieLearningErrorKind, TranslationKey> = {
  version: "lavie.learningErrorVersion",
  limit: "lavie.memoryErrorLimit",
  duplicate: "lavie.learningErrorVersion",
  blocked: "lavie.learningErrorBlocked",
  invalid: "lavie.learningErrorInvalid",
  forbidden: "lavie.learningErrorForbidden",
  missing: "lavie.learningErrorMissing",
  unavailable: "lavie.learningErrorUnavailable",
  network: "lavie.learningErrorNetwork",
};

type Notice =
  | { tone: "error"; kind: LavieLearningErrorKind }
  | { tone: "done"; text: string };

// SubjectSelect hiển thị ô chọn môn học gắn với từng ghi chú trong Bộ nhớ học tập.
function SubjectSelect({
  allowAll = false,
  id,
  onChange,
  value,
}: {
  allowAll?: boolean;
  id: string;
  onChange: (value: LavieSubject | "") => void;
  value: LavieSubject | "";
}) {
  const { t } = useI18n();
  return (
    <select
      className="th-field__control lavie-learning-dialog__select"
      id={id}
      onChange={(event) => {
        const next = event.target.value;
        onChange(isLavieSubject(next) ? next : "");
      }}
      value={value}
    >
      {allowAll && <option value="">{t("lavie.subjectAll")}</option>}
      {LAVIE_SUBJECTS.map((subject) => (
        <option key={subject} value={subject}>
          {t(subjectLabels[subject])}
        </option>
      ))}
    </select>
  );
}

export default function LavieMemoryDialog({
  onClose,
  returnFocus,
  tenantID,
}: LavieMemoryDialogProps) {
  const { t } = useI18n();
  const memories = useLavieMemories(tenantID);
  const forbidden =
    memories.error instanceof APIRequestError &&
    (memories.error.status === 403 || memories.error.status === 404);

  let body;
  if (memories.isPending) {
    body = (
      <SkeletonGroup label={t("lavie.memoryLoading")}>
        <Skeleton height={44} />
        <Skeleton height={96} />
        <Skeleton height={56} />
      </SkeletonGroup>
    );
  } else if (memories.isError && !memories.data) {
    body = forbidden ? (
      <ForbiddenState
        description={t("lavie.learningErrorForbidden")}
        title={t("lavie.memoryForbiddenTitle")}
      />
    ) : (
      <ErrorState
        actions={
          <Button
            leadingIcon={<RefreshCw />}
            onClick={() => void memories.refetch()}
            size="sm"
            variant="secondary"
          >
            {t("state.retry")}
          </Button>
        }
        description={t("lavie.memoryErrorDescription")}
        title={t("lavie.memoryErrorTitle")}
      />
    );
  } else if (memories.data) {
    body = (
      <MemoryContent
        list={memories.data}
        reload={() => void memories.refetch()}
        tenantID={tenantID}
      />
    );
  }

  return (
    <Dialog
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      open
    >
      <DialogContent
        className="conversations-dialog lavie-dialog lavie-learning-dialog"
        closeLabel={t("lavie.learningClose")}
        icon={<Brain />}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          if (returnFocus?.isConnected) returnFocus.focus();
        }}
      >
        <DialogTitle>{t("lavie.memoryTitle")}</DialogTitle>
        <DialogDescription>{t("lavie.memoryPrivacy")}</DialogDescription>
        <div className="lavie-learning-dialog__body">{body}</div>
      </DialogContent>
    </Dialog>
  );
}

// MemoryContent quản lý công tắc tổng, biểu mẫu thêm ghi chú mới và danh sách các ghi chú học tập đã lưu.
function MemoryContent({
  list,
  reload,
  tenantID,
}: {
  list: LavieMemoryList;
  reload: () => void;
  tenantID: string;
}) {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const switchID = useId();
  const switchHintID = useId();
  const subjectID = useId();
  const contentID = useId();
  const counterID = useId();
  const filterID = useId();
  const [subject, setSubject] = useState<LavieSubject>("math");
  const [content, setContent] = useState("");
  const [filter, setFilter] = useState<LavieSubject | "">("");
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const options = { baseUrl: lavieBaseUrl() };
  const key = lavieQueryKeys.memories(tenantID);

  const patchCache = (update: (list: LavieMemoryList) => LavieMemoryList) =>
    queryClient.setQueryData<LavieMemoryList>(key, (current) =>
      current ? update(current) : current,
    );

  const run = async (id: string, write: () => Promise<void>, done?: string) => {
    if (busy) return;
    setBusy(id);
    setNotice(null);
    try {
      await write();
      if (done) setNotice({ text: done, tone: "done" });
    } catch (error) {
      const kind = learningErrorKind(error);
      setNotice({ kind, tone: "error" });
      if (kind === "version" || kind === "missing") reload();
    } finally {
      setBusy(null);
    }
  };

  const toggleMemory = (enabled: boolean) =>
    void run(
      "preferences",
      async () => {
        const next = await withLavieWrite((csrf) =>
          updateLavieMemoryPreferences(
            tenantID,
            { enabled },
            list.version,
            csrf,
            options,
          ),
        );
        queryClient.setQueryData(key, next);
      },
      enabled ? t("lavie.memoryTurnedOn") : t("lavie.memoryTurnedOff"),
    );

  const length = charCount(content.trim());
  const full = list.items.length >= LAVIE_MEMORY_MAX_ITEMS;
  const canAdd = validLearningText(content, LAVIE_MEMORY_LIMIT) && !full;

  const add = (event: FormEvent) => {
    event.preventDefault();
    if (!canAdd) return;
    void run(
      "create",
      async () => {
        const created = await withLavieWrite((csrf) =>
          createLavieMemory(
            tenantID,
            { content: content.trim(), subject },
            csrf,
            options,
          ),
        );
        patchCache((current) => ({
          ...current,
          items: [created, ...current.items],
        }));
        setContent("");
      },
      t("lavie.memoryAdded"),
    );
  };

  const update = (memory: LavieMemory, patch: LavieMemoryPatch, done: string) =>
    run(
      memory.id,
      async () => {
        const saved = await withLavieWrite((csrf) =>
          updateLavieMemory(
            tenantID,
            memory.id,
            patch,
            memory.version,
            csrf,
            options,
          ),
        );
        patchCache((current) => ({
          ...current,
          items: current.items.map((item) =>
            item.id === saved.id ? saved : item,
          ),
        }));
      },
      done,
    );

  const remove = (memory: LavieMemory) =>
    void run(
      memory.id,
      async () => {
        await withLavieWrite((csrf) =>
          hideLavieMemory(tenantID, memory.id, csrf, options),
        );
        patchCache((current) => ({
          ...current,
          items: current.items.filter((item) => item.id !== memory.id),
        }));
      },
      t("lavie.memoryDeleted"),
    );

  const clearAll = () =>
    void run("clear", async () => {
      const result = await withLavieWrite((csrf) =>
        clearLavieMemories(tenantID, csrf, options),
      );
      patchCache((current) => ({ ...current, items: [] }));
      setConfirmClear(false);
      setNotice({
        text: t("lavie.memoryCleared", { count: result.cleared_count }),
        tone: "done",
      });
    });

  const shown = filter
    ? list.items.filter((item) => item.subject === filter)
    : list.items;

  return (
    <div className="lavie-learning-dialog__content">
      <section className="lavie-learning-dialog__section">
        <div className="lavie-policy__switch-row">
          <label className="lavie-policy__label" htmlFor={switchID}>
            {t("lavie.memorySwitch")}
          </label>
          <input
            aria-describedby={switchHintID}
            checked={list.enabled}
            className="lavie-switch"
            disabled={busy !== null}
            id={switchID}
            onChange={(event) => toggleMemory(event.target.checked)}
            role="switch"
            type="checkbox"
          />
        </div>
        <p className="lavie-policy__hint" id={switchHintID}>
          {list.enabled ? t("lavie.memoryOnHint") : t("lavie.memoryOffHint")}
        </p>
      </section>

      {notice && (
        <p
          className={
            notice.tone === "error"
              ? "lavie-policy__error"
              : "lavie-policy__saved"
          }
          role={notice.tone === "error" ? "alert" : "status"}
        >
          {notice.tone === "error"
            ? t(learningErrorLabels[notice.kind])
            : notice.text}
        </p>
      )}

      <form
        className="lavie-learning-dialog__section lavie-learning-dialog__add"
        noValidate
        onSubmit={add}
      >
        <h3 className="lavie-learning-dialog__heading">
          {t("lavie.memoryAddTitle")}
        </h3>
        <div className="lavie-learning-dialog__row">
          <label className="lavie-policy__label" htmlFor={subjectID}>
            {t("lavie.subjectLabel")}
          </label>
          <SubjectSelect
            id={subjectID}
            onChange={(next) => next && setSubject(next)}
            value={subject}
          />
        </div>
        <label className="lavie-policy__label" htmlFor={contentID}>
          {t("lavie.memoryContentLabel")}
        </label>
        <textarea
          aria-describedby={counterID}
          className="th-field__control lavie-learning-dialog__textarea"
          id={contentID}
          onChange={(event) => setContent(event.target.value)}
          placeholder={t("lavie.memoryContentPlaceholder")}
          rows={3}
          value={content}
        />
        <p className="lavie-policy__hint" id={counterID}>
          <span data-over={length > LAVIE_MEMORY_LIMIT}>
            {length}/{LAVIE_MEMORY_LIMIT}
          </span>
          {full && <> · {t("lavie.memoryErrorLimit")}</>}
        </p>
        <div className="lavie-learning-dialog__actions">
          <Button
            disabled={!canAdd || busy !== null}
            leadingIcon={<Plus />}
            loading={busy === "create"}
            size="sm"
            type="submit"
          >
            {t("lavie.memoryAdd")}
          </Button>
        </div>
      </form>

      <section
        aria-labelledby={`${filterID}-heading`}
        className="lavie-learning-dialog__section"
      >
        <div className="lavie-learning-dialog__list-head">
          <h3
            className="lavie-learning-dialog__heading"
            id={`${filterID}-heading`}
          >
            {t("lavie.memoryListTitle", { count: list.items.length })}
          </h3>
          <label className="visually-hidden" htmlFor={filterID}>
            {t("lavie.subjectFilter")}
          </label>
          <SubjectSelect
            allowAll
            id={filterID}
            onChange={setFilter}
            value={filter}
          />
        </div>
        {shown.length === 0 ? (
          <p className="lavie-learning-dialog__empty">
            {list.items.length === 0
              ? t("lavie.memoryEmpty")
              : t("lavie.memoryEmptyFilter")}
          </p>
        ) : (
          <ul className="lavie-learning-dialog__list">
            {shown.map((memory) => (
              <MemoryRow
                busy={busy}
                key={memory.id}
                memory={memory}
                onDelete={() => remove(memory)}
                onSave={(patch) =>
                  update(memory, patch, t("lavie.memorySaved"))
                }
                onToggle={(enabled) =>
                  void update(
                    memory,
                    { enabled },
                    enabled
                      ? t("lavie.memoryItemOn")
                      : t("lavie.memoryItemOff"),
                  )
                }
              />
            ))}
          </ul>
        )}
        {list.items.length > 0 && (
          <div className="lavie-learning-dialog__danger">
            {confirmClear ? (
              <div
                className="lavie-learning-dialog__confirm"
                role="group"
                aria-label={t("lavie.memoryClearAll")}
              >
                <p>
                  {t("lavie.memoryClearConfirm", { count: list.items.length })}
                </p>
                <div className="lavie-learning-dialog__actions">
                  <Button
                    disabled={busy !== null}
                    onClick={() => setConfirmClear(false)}
                    size="sm"
                    variant="secondary"
                  >
                    {t("lavie.cancel")}
                  </Button>
                  <Button
                    loading={busy === "clear"}
                    onClick={clearAll}
                    size="sm"
                    variant="danger"
                  >
                    {t("lavie.memoryClearConfirmButton")}
                  </Button>
                </div>
              </div>
            ) : (
              <Button
                disabled={busy !== null}
                leadingIcon={<Trash2 />}
                onClick={() => setConfirmClear(true)}
                size="sm"
                variant="secondary"
              >
                {t("lavie.memoryClearAll")}
              </Button>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

// MemoryRow kết xuất một dòng ghi chú học tập kèm công tắc bật/tắt riêng, nút sửa nội dung và nút xóa.
function MemoryRow({
  busy,
  memory,
  onDelete,
  onSave,
  onToggle,
}: {
  busy: string | null;
  memory: LavieMemory;
  onDelete: () => void;
  onSave: (patch: LavieMemoryPatch) => Promise<void>;
  onToggle: (enabled: boolean) => void;
}) {
  const { t } = useI18n();
  const switchID = useId();
  const editID = useId();
  const [editing, setEditing] = useState(false);
  const [subject, setSubject] = useState<LavieSubject>(memory.subject);
  const [content, setContent] = useState(memory.content);
  const length = charCount(content.trim());
  const valid = validLearningText(content, LAVIE_MEMORY_LIMIT);
  const changed =
    subject !== memory.subject || content.trim() !== memory.content;

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!valid || !changed) return;
    await onSave({
      ...(subject !== memory.subject ? { subject } : {}),
      ...(content.trim() !== memory.content ? { content: content.trim() } : {}),
    });
    setEditing(false);
  };

  return (
    <li
      className="lavie-learning-dialog__item"
      data-enabled={memory.enabled}
      data-memory-id={memory.id}
    >
      {editing ? (
        <form
          className="lavie-learning-dialog__edit"
          noValidate
          onSubmit={save}
        >
          <label className="visually-hidden" htmlFor={`${editID}-subject`}>
            {t("lavie.subjectLabel")}
          </label>
          <SubjectSelect
            id={`${editID}-subject`}
            onChange={(next) => next && setSubject(next)}
            value={subject}
          />
          <label className="visually-hidden" htmlFor={`${editID}-content`}>
            {t("lavie.memoryContentLabel")}
          </label>
          <textarea
            aria-describedby={`${editID}-counter`}
            autoFocus
            className="th-field__control lavie-learning-dialog__textarea"
            id={`${editID}-content`}
            onChange={(event) => setContent(event.target.value)}
            rows={3}
            value={content}
          />
          <p className="lavie-policy__hint" id={`${editID}-counter`}>
            <span data-over={length > LAVIE_MEMORY_LIMIT}>
              {length}/{LAVIE_MEMORY_LIMIT}
            </span>
          </p>
          <div className="lavie-learning-dialog__actions">
            <Button
              onClick={() => {
                setEditing(false);
                setSubject(memory.subject);
                setContent(memory.content);
              }}
              size="sm"
              variant="secondary"
            >
              {t("lavie.cancel")}
            </Button>
            <Button
              disabled={!valid || !changed || busy !== null}
              loading={busy === memory.id}
              size="sm"
              type="submit"
            >
              {t("lavie.memorySave")}
            </Button>
          </div>
        </form>
      ) : (
        <>
          <div className="lavie-learning-dialog__item-main">
            <span className="lavie-learning-dialog__subject">
              {t(subjectLabels[memory.subject])}
            </span>
            <p className="lavie-learning-dialog__text">{memory.content}</p>
          </div>
          <div className="lavie-learning-dialog__item-actions">
            <label className="visually-hidden" htmlFor={switchID}>
              {t("lavie.memoryItemSwitch", {
                subject: t(subjectLabels[memory.subject]),
              })}
            </label>
            <input
              checked={memory.enabled}
              className="lavie-switch"
              disabled={busy !== null}
              id={switchID}
              onChange={(event) => onToggle(event.target.checked)}
              role="switch"
              type="checkbox"
            />
            <button
              aria-label={t("lavie.memoryEdit")}
              className="lavie-action"
              data-tooltip={t("lavie.memoryEdit")}
              disabled={busy !== null}
              onClick={() => setEditing(true)}
              type="button"
            >
              <Pencil aria-hidden="true" />
            </button>
            <button
              aria-label={t("lavie.memoryDelete")}
              className="lavie-action"
              data-tooltip={t("lavie.memoryDelete")}
              disabled={busy !== null}
              onClick={onDelete}
              type="button"
            >
              <Trash2 aria-hidden="true" />
            </button>
          </div>
        </>
      )}
    </li>
  );
}
