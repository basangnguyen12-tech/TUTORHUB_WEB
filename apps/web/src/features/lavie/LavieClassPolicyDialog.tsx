// Tệp LavieClassPolicyDialog.tsx cung cấp hộp thoại để giảng viên cấu hình chính sách Lavie AI cho lớp học:
//   - Thiết lập chế độ cho phép giải chi tiết, chỉ gợi ý hoặc tạm khóa trong giờ kiểm tra và quản lý chỉ mục tài liệu PDF.
import { useQueryClient } from "@tanstack/react-query";
import {
  APIRequestError,
  putLavieClassDocumentPages,
  type LavieClass,
  type LavieClassDocument,
  type LavieClassPolicy,
  type LavieExamLockMode,
} from "@tutorhub/api-client";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
  EmptyState,
  ErrorState,
  ForbiddenState,
  Skeleton,
  SkeletonGroup,
} from "@tutorhub/ui";
import { BookOpen, LockOpen, RefreshCw, ShieldCheck, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { useI18n } from "../../app/i18n";
import { LavieMark } from "../../components/LavieMark";
import {
  batchIndexPages,
  classDocumentErrorKind,
  fromDatetimeLocal,
  LAVIE_CLASS_INSTRUCTIONS_BYTES,
  LAVIE_EXAM_LOCK_PRESETS,
  LAVIE_INDEX_PAGE_BYTES,
  LAVIE_MAX_PAGE_NUMBER,
  policyDraftProblem,
  toDatetimeLocal,
  utf8Bytes,
  type LavieClassDocumentErrorKind,
  type LaviePolicyDraft,
} from "./lavieClassModel";
import {
  isPolicyConflict,
  useLavieClassDocuments,
  useLavieClassPolicy,
  useUpdateLavieClassPolicy,
} from "./lavieClassQueries";
import { lavieBaseUrl, lavieQueryKeys, withLavieWrite } from "./lavieQueries";

/**
 * LAVIE-04B (lazy chunk, staff of the class only): how Lavie behaves for
 * this class — full solutions for students, the exam lock, the class's own
 * instructions — and the AI index of the class's PDFs. The server checks
 * the role, the version (If-Match) and every limit again.
 */

export interface LavieClassPolicyDialogProps {
  tenantID: string;
  classroom: LavieClass;
  returnFocus: HTMLElement | null;
  onClose: () => void;
}

function draftOf(policy: LavieClassPolicy, now: number): LaviePolicyDraft {
  const until = policy.exam_lock_until
    ? Date.parse(policy.exam_lock_until)
    : Number.NaN;
  return {
    allowFullSolutions: policy.allow_full_solutions,
    instructions: policy.custom_instructions ?? "",
    mode: policy.exam_lock_mode,
    until: Number.isFinite(until)
      ? toDatetimeLocal(until)
      : toDatetimeLocal(now + 60 * 60_000),
  };
}

function lockActive(policy: LavieClassPolicy, now: number) {
  const until = policy.exam_lock_until
    ? Date.parse(policy.exam_lock_until)
    : Number.NaN;
  return (
    policy.exam_lock_mode !== "off" && Number.isFinite(until) && until > now
  );
}

export default function LavieClassPolicyDialog({
  classroom,
  onClose,
  returnFocus,
  tenantID,
}: LavieClassPolicyDialogProps) {
  const { t } = useI18n();
  const classID = classroom.class_id;
  const policy = useLavieClassPolicy(tenantID, classID);
  // Kept here: a saved or reloaded version starts a fresh form below, and
  // the save's callbacks must outlive the form that started it.
  const [notice, setNotice] = useState<PolicyNotice>(null);
  const update = useUpdateLavieClassPolicy(tenantID, classID);
  const forbidden =
    policy.error instanceof APIRequestError &&
    (policy.error.status === 403 || policy.error.status === 404);

  let body;
  if (policy.isPending) {
    body = (
      <SkeletonGroup label={t("lavie.policyLoading")}>
        <Skeleton height={44} />
        <Skeleton height={96} />
        <Skeleton height={120} />
      </SkeletonGroup>
    );
  } else if (policy.isError && !policy.data) {
    body = forbidden ? (
      <ForbiddenState
        description={t("lavie.policyForbiddenDescription")}
        title={t("lavie.policyForbiddenTitle")}
      />
    ) : (
      <ErrorState
        actions={
          <Button
            leadingIcon={<RefreshCw />}
            onClick={() => void policy.refetch()}
            size="sm"
            variant="secondary"
          >
            {t("state.retry")}
          </Button>
        }
        description={t("lavie.policyErrorDescription")}
        title={t("lavie.policyErrorTitle")}
      />
    );
  } else if (policy.data) {
    body = (
      <>
        <PolicyForm
          // A newer version (saved here or elsewhere) starts a fresh form.
          key={policy.data.version}
          notice={notice}
          onNotice={setNotice}
          update={update}
          onReload={() => void policy.refetch()}
          policy={policy.data}
        />
        <IndexSection classID={classID} tenantID={tenantID} />
      </>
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
        className="conversations-dialog lavie-dialog lavie-policy-dialog"
        closeLabel={t("lavie.policyClose")}
        icon={<ShieldCheck />}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          if (returnFocus?.isConnected) returnFocus.focus();
        }}
      >
        <DialogTitle>
          {t("lavie.policyTitle", { class: classroom.class_title })}
        </DialogTitle>
        <DialogDescription>{t("lavie.policyDescription")}</DialogDescription>
        <div className="lavie-policy-dialog__body">{body}</div>
      </DialogContent>
    </Dialog>
  );
}

type SaveError =
  "conflict" | "forbidden" | "invalid" | "unavailable" | "network";

function saveErrorOf(error: unknown): SaveError {
  if (isPolicyConflict(error)) return "conflict";
  if (!(error instanceof APIRequestError)) return "network";
  if (error.status === 403 || error.status === 404) return "forbidden";
  if (error.status === 400 || error.status === 422) return "invalid";
  return "unavailable";
}

/** The outcome of the last save, shown above the fresh form. */
type PolicyNotice = "saved" | "conflict" | null;

function PolicyForm({
  notice,
  onNotice,
  onReload,
  policy,
  update,
}: {
  notice: PolicyNotice;
  onNotice: (notice: PolicyNotice) => void;
  onReload: () => void;
  policy: LavieClassPolicy;
  update: ReturnType<typeof useUpdateLavieClassPolicy>;
}) {
  const { language, t } = useI18n();
  const [now] = useState(() => Date.now());
  const [draft, setDraft] = useState<LaviePolicyDraft>(() =>
    draftOf(policy, now),
  );
  const [saveError, setSaveError] = useState<SaveError | null>(null);
  const switchID = useId();
  const switchHintID = useId();
  const untilID = useId();
  const untilHintID = useId();
  const instructionsID = useId();
  const counterID = useId();
  const problemID = useId();
  const lockName = useId();
  const canEditInstructions = policy.custom_instructions !== undefined;
  const bytes = utf8Bytes(draft.instructions);
  // Checked against the time the form opened; saving checks again.
  const problem = policyDraftProblem(draft, now);
  const active = lockActive(policy, now);
  const dates = new Intl.DateTimeFormat(language === "vi" ? "vi-VN" : "en-US", {
    dateStyle: "short",
    timeStyle: "short",
  });
  const numbers = new Intl.NumberFormat(language === "vi" ? "vi-VN" : "en-US");

  const change = (patch: Partial<LaviePolicyDraft>) => {
    setDraft((current) => ({ ...current, ...patch }));
    onNotice(null);
    setSaveError(null);
  };

  const save = (next: LaviePolicyDraft) => {
    if (policyDraftProblem(next, Date.now()) || update.isPending) return;
    onNotice(null);
    setSaveError(null);
    const until =
      next.mode === "off"
        ? null
        : new Date(fromDatetimeLocal(next.until)).toISOString();
    update.mutate(
      {
        input: {
          allow_full_solutions: next.allowFullSolutions,
          exam_lock_mode: next.mode,
          exam_lock_until: until,
          ...(canEditInstructions
            ? { custom_instructions: next.instructions.trim() }
            : {}),
        },
        version: policy.version,
      },
      {
        onError: (error) => {
          const kind = saveErrorOf(error);
          if (kind !== "conflict") {
            setSaveError(kind);
            return;
          }
          // Someone else saved first: show their version.
          onNotice("conflict");
          onReload();
        },
        onSuccess: () => onNotice("saved"),
      },
    );
  };

  const modes: { value: LavieExamLockMode; label: string; hint: string }[] = [
    {
      hint: t("lavie.policyLockOffHint"),
      label: t("lavie.policyLockOff"),
      value: "off",
    },
    {
      hint: t("lavie.policyLockHintsHint"),
      label: t("lavie.policyLockHints"),
      value: "hints_only",
    },
    {
      hint: t("lavie.policyLockLockedHint"),
      label: t("lavie.policyLockLocked"),
      value: "locked",
    },
  ];

  const problemText =
    problem === "tooLong"
      ? t("lavie.policyInstructionsTooLong", {
          limit: numbers.format(LAVIE_CLASS_INSTRUCTIONS_BYTES),
        })
      : problem === "untilMissing"
        ? t("lavie.policyUntilMissing")
        : problem === "untilPast"
          ? t("lavie.policyUntilPast")
          : null;

  return (
    <form
      className="lavie-policy"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        save(draft);
      }}
    >
      <section className="lavie-policy__section">
        <div className="lavie-policy__switch-row">
          <label className="lavie-policy__label" htmlFor={switchID}>
            {t("lavie.policyFullSolutions")}
          </label>
          <input
            aria-describedby={switchHintID}
            checked={draft.allowFullSolutions}
            className="lavie-switch"
            id={switchID}
            onChange={(event) =>
              change({ allowFullSolutions: event.target.checked })
            }
            role="switch"
            type="checkbox"
          />
        </div>
        <p className="lavie-policy__hint" id={switchHintID}>
          {t("lavie.policyFullSolutionsHint")}
        </p>
      </section>

      <fieldset className="lavie-policy__section lavie-policy__lock">
        <legend className="lavie-policy__label">
          {t("lavie.policyLockTitle")}
        </legend>
        {active && policy.exam_lock_until && (
          <p className="lavie-policy__status" role="status">
            {t(
              policy.exam_lock_mode === "locked"
                ? "lavie.policyLockActiveLocked"
                : "lavie.policyLockActiveHints",
              { time: dates.format(new Date(policy.exam_lock_until)) },
            )}
          </p>
        )}
        <div className="lavie-policy__modes">
          {modes.map((mode) => (
            <label
              className="lavie-policy__mode"
              data-checked={draft.mode === mode.value || undefined}
              key={mode.value}
            >
              <input
                checked={draft.mode === mode.value}
                name={lockName}
                onChange={() => change({ mode: mode.value })}
                type="radio"
                value={mode.value}
              />
              <span>
                <span className="lavie-policy__mode-title">{mode.label}</span>
                <span className="lavie-policy__hint">{mode.hint}</span>
              </span>
            </label>
          ))}
        </div>
        {draft.mode !== "off" && (
          <div className="lavie-policy__until">
            <div
              aria-label={t("lavie.policyPresetsLabel")}
              className="lavie-policy__presets"
              role="group"
            >
              {LAVIE_EXAM_LOCK_PRESETS.map((minutes) => (
                <button
                  className="lavie-pill"
                  key={minutes}
                  onClick={() =>
                    change({
                      until: toDatetimeLocal(Date.now() + minutes * 60_000),
                    })
                  }
                  type="button"
                >
                  {t("lavie.policyPreset", { minutes })}
                </button>
              ))}
            </div>
            <label className="lavie-policy__label" htmlFor={untilID}>
              {t("lavie.policyUntil")}
            </label>
            <input
              aria-describedby={[
                untilHintID,
                problem === "untilMissing" || problem === "untilPast"
                  ? problemID
                  : "",
              ]
                .filter(Boolean)
                .join(" ")}
              aria-invalid={
                problem === "untilMissing" || problem === "untilPast"
                  ? true
                  : undefined
              }
              className="th-field__control lavie-policy__datetime"
              id={untilID}
              min={toDatetimeLocal(now)}
              onChange={(event) => change({ until: event.target.value })}
              type="datetime-local"
              value={draft.until}
            />
            <p className="lavie-policy__hint" id={untilHintID}>
              {t("lavie.policyUntilHint")}
            </p>
          </div>
        )}
        {active && (
          <Button
            disabled={update.isPending}
            leadingIcon={<LockOpen />}
            onClick={() => {
              const next = { ...draft, mode: "off" as const };
              setDraft(next);
              save(next);
            }}
            size="sm"
            variant="secondary"
          >
            {t("lavie.policyUnlockNow")}
          </Button>
        )}
      </fieldset>

      {canEditInstructions && (
        <section className="lavie-policy__section">
          <label className="lavie-policy__label" htmlFor={instructionsID}>
            {t("lavie.policyInstructions")}
          </label>
          <textarea
            aria-describedby={[
              counterID,
              problem === "tooLong" ? problemID : "",
            ]
              .filter(Boolean)
              .join(" ")}
            aria-invalid={problem === "tooLong" ? true : undefined}
            className="th-field__control lavie-policy__textarea"
            id={instructionsID}
            onChange={(event) => change({ instructions: event.target.value })}
            placeholder={t("lavie.policyInstructionsPlaceholder")}
            rows={5}
            value={draft.instructions}
          />
          <p className="lavie-policy__hint" id={counterID}>
            <span
              className="lavie-policy__counter"
              data-over={
                bytes > LAVIE_CLASS_INSTRUCTIONS_BYTES ? "true" : undefined
              }
            >
              {t("lavie.policyInstructionsCount", {
                count: numbers.format(bytes),
                limit: numbers.format(LAVIE_CLASS_INSTRUCTIONS_BYTES),
              })}
            </span>{" "}
            {t("lavie.policyInstructionsHint")}
          </p>
        </section>
      )}

      {problemText && (
        <p className="lavie-policy__error" id={problemID}>
          {problemText}
        </p>
      )}
      {(saveError ?? (notice === "conflict" ? "conflict" : null)) && (
        <p className="lavie-policy__error" role="alert">
          {t(`lavie.policySaveError.${saveError ?? "conflict"}` as const)}
        </p>
      )}
      {notice === "saved" && (
        <p className="lavie-policy__saved" role="status">
          {t("lavie.policySaved")}
        </p>
      )}
      <DialogFooter className="lavie-policy__footer">
        <Button
          disabled={problem !== null || update.isPending}
          loading={update.isPending}
          loadingLabel={t("lavie.policySaving")}
          type="submit"
        >
          {t("lavie.policySave")}
        </Button>
      </DialogFooter>
    </form>
  );
}

type IndexJob =
  | { fileID: string; phase: "read"; done: number; total: number }
  | { fileID: string; phase: "download"; percent: number }
  | { fileID: string; phase: "save"; batch: number; batches: number };

type IndexOutcome =
  | { kind: "done"; pages: number }
  | { kind: "error"; reason: LavieClassDocumentErrorKind | "save" };

function IndexSection({
  classID,
  tenantID,
}: {
  classID: string;
  tenantID: string;
}) {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const documents = useLavieClassDocuments(tenantID, classID);
  const [job, setJob] = useState<IndexJob | null>(null);
  const [outcomes, setOutcomes] = useState<Record<string, IndexOutcome>>({});
  const controller = useRef<AbortController | null>(null);
  const headingID = useId();

  // Closing the dialog stops an index that is still running.
  useEffect(() => () => controller.current?.abort(), []);

  const index = async (document: LavieClassDocument) => {
    if (job) return;
    const abort = new AbortController();
    controller.current = abort;
    const fileID = document.file_id;
    setOutcomes((current) => {
      const next = { ...current };
      delete next[fileID];
      return next;
    });
    setJob({ fileID, percent: 0, phase: "download" });
    try {
      const { readLavieClassDocumentPages } =
        await import("./lavieClassDocumentText");
      const read = await readLavieClassDocumentPages({
        classID,
        fileID,
        onProgress: (progress) => {
          if (abort.signal.aborted) return;
          setJob(
            progress.phase === "download"
              ? { fileID, percent: progress.done, phase: "download" }
              : {
                  done: progress.done,
                  fileID,
                  phase: "read",
                  total: progress.total,
                },
          );
        },
        pageBytes: LAVIE_INDEX_PAGE_BYTES,
        signal: abort.signal,
        tenantID,
      });
      const batches = batchIndexPages(read.pages);
      for (const [position, batch] of batches.entries()) {
        abort.signal.throwIfAborted();
        setJob({
          batch: position + 1,
          batches: batches.length,
          fileID,
          phase: "save",
        });
        try {
          await withLavieWrite((csrfToken) =>
            putLavieClassDocumentPages(
              tenantID,
              classID,
              fileID,
              batch,
              csrfToken,
              { baseUrl: lavieBaseUrl(), signal: abort.signal },
            ),
          );
        } catch (error) {
          if (abort.signal.aborted) throw error;
          setOutcomes((current) => ({
            ...current,
            [fileID]: { kind: "error", reason: "save" },
          }));
          return;
        }
      }
      setOutcomes((current) => ({
        ...current,
        [fileID]: {
          kind: "done",
          pages: Math.min(read.pageCount, LAVIE_MAX_PAGE_NUMBER),
        },
      }));
    } catch (error) {
      if (abort.signal.aborted) return;
      setOutcomes((current) => ({
        ...current,
        [fileID]: { kind: "error", reason: classDocumentErrorKind(error) },
      }));
    } finally {
      if (controller.current === abort) controller.current = null;
      setJob(null);
      void queryClient.invalidateQueries({
        queryKey: lavieQueryKeys.classDocuments(tenantID, classID),
      });
    }
  };

  const cancel = () => {
    controller.current?.abort();
    controller.current = null;
    setJob(null);
  };

  const status = (document: LavieClassDocument) => {
    if (job?.fileID === document.file_id) {
      if (job.phase === "download")
        return t("lavie.classDocDownloading", {
          percent: Math.round(job.percent),
        });
      if (job.phase === "read")
        return t("lavie.filePages", { page: job.done, pages: job.total });
      return t("lavie.indexSaving", {
        batch: job.batch,
        batches: job.batches,
      });
    }
    const outcome = outcomes[document.file_id];
    if (outcome?.kind === "error")
      return outcome.reason === "save"
        ? t("lavie.indexSaveFailed")
        : t(`lavie.classDocError.${outcome.reason}` as const);
    if (outcome?.kind === "done")
      return t("lavie.indexDone", { count: outcome.pages });
    if (document.page_count === null) return t("lavie.classDocNoPages");
    return document.indexed_pages > 0
      ? t("lavie.indexState", {
          indexed: document.indexed_pages,
          pages: document.page_count,
        })
      : t("lavie.indexNone", { pages: document.page_count });
  };

  let list;
  if (documents.isPending) {
    list = (
      <SkeletonGroup label={t("lavie.classDocsLoading")}>
        <Skeleton height={48} />
        <Skeleton height={48} />
      </SkeletonGroup>
    );
  } else if (documents.isError) {
    list = (
      <ErrorState
        actions={
          <Button
            leadingIcon={<RefreshCw />}
            onClick={() => void documents.refetch()}
            size="sm"
            variant="secondary"
          >
            {t("state.retry")}
          </Button>
        }
        description={t("lavie.classDocsErrorDescription")}
        title={t("lavie.classDocsErrorTitle")}
      />
    );
  } else if (documents.data.items.length === 0) {
    list = (
      <EmptyState
        description={t("lavie.classDocsEmptyDescription")}
        title={t("lavie.classDocsEmptyTitle")}
      />
    );
  } else {
    list = (
      <ul aria-labelledby={headingID} className="lavie-index__list">
        {documents.data.items.map((document) => {
          const running = job?.fileID === document.file_id;
          const outcome = outcomes[document.file_id];
          return (
            <li
              className="lavie-index__item"
              data-state={
                running
                  ? "running"
                  : outcome?.kind === "error"
                    ? "error"
                    : undefined
              }
              key={document.file_id}
            >
              <BookOpen aria-hidden="true" className="lavie-index__icon" />
              <span className="lavie-index__body">
                <span
                  className="lavie-index__name"
                  title={document.display_name}
                >
                  {document.display_name}
                </span>
                <span
                  aria-live={running ? "polite" : undefined}
                  className="lavie-index__meta"
                >
                  {status(document)}
                </span>
              </span>
              {running ? (
                <Button
                  leadingIcon={<X />}
                  onClick={cancel}
                  size="sm"
                  variant="quiet"
                >
                  {t("lavie.indexCancel")}
                </Button>
              ) : (
                <Button
                  aria-label={t(
                    document.indexed_pages > 0
                      ? "lavie.indexUpdateFor"
                      : "lavie.indexRunFor",
                    { name: document.display_name },
                  )}
                  disabled={job !== null || document.page_count === null}
                  leadingIcon={<LavieMark />}
                  onClick={() => void index(document)}
                  size="sm"
                  variant="secondary"
                >
                  {t(
                    document.indexed_pages > 0
                      ? "lavie.indexUpdate"
                      : "lavie.indexRun",
                  )}
                </Button>
              )}
            </li>
          );
        })}
      </ul>
    );
  }

  return (
    <section className="lavie-policy__section lavie-index">
      <h3 className="lavie-policy__heading" id={headingID}>
        {t("lavie.indexTitle")}
      </h3>
      <p className="lavie-policy__hint">{t("lavie.indexHint")}</p>
      {list}
    </section>
  );
}
