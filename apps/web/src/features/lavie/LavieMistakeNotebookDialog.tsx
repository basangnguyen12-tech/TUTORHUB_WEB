import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import {
  APIRequestError,
  hideLavieMistake,
  listLavieMistakes,
  reviewLavieMistake,
  updateLavieMistake,
  type LavieMistake,
  type LavieMistakeFilter,
  type LavieMistakeReview,
  type LavieSubject,
} from "@tutorhub/api-client";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  EmptyState,
  ErrorState,
  ForbiddenState,
  Skeleton,
  SkeletonGroup,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@tutorhub/ui";
import {
  Archive,
  ArchiveRestore,
  GraduationCap,
  NotebookPen,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { useI18n, type TranslationKey } from "../../app/i18n";
import {
  invalidateLavieMistakes,
  useLavieMistakeDue,
} from "./lavieLearningQueries";
import {
  isLavieSubject,
  isMistakeDue,
  LAVIE_REVIEW_TIMEZONE,
  LAVIE_SUBJECTS,
  learningErrorKind,
  subjectLabels,
  type LavieLearningErrorKind,
} from "./lavieLearningModel";
import {
  lavieBaseUrl,
  lavieQueryKeys,
  retryLavieRead,
  withLavieWrite,
} from "./lavieQueries";
import "./lavieLearning.css";

/**
 * LAVIE-07B (lazy chunk, FR-LAVIE-10 #4): the private mistake notebook —
 * what is due today, everything open, the archive; spaced review
 * (again / good / mastered), "practise with the tutor", archive and delete.
 */

export interface LavieMistakeNotebookDialogProps {
  tenantID: string;
  returnFocus: HTMLElement | null;
  /** Open on this entry (from "📓 Đã lưu vào Sổ lỗi sai"). */
  focusMistakeID: string | null;
  /** Why practising cannot start now (an exam lock), or `null`. */
  practiceLockedReason: string | null;
  onClose: () => void;
  onPractice: (mistake: LavieMistake) => void;
}

type NotebookTab = "due" | "all" | "archived";
const PAGE_SIZE = 20;
/** At most this many pages are fetched to find the entry to open on. */
const FOCUS_PAGES = 5;

const errorLabels: Record<LavieLearningErrorKind, TranslationKey> = {
  version: "lavie.learningErrorVersion",
  limit: "lavie.learningErrorVersion",
  duplicate: "lavie.learningErrorVersion",
  blocked: "lavie.learningErrorBlocked",
  invalid: "lavie.learningErrorInvalid",
  forbidden: "lavie.learningErrorForbidden",
  missing: "lavie.learningErrorMissing",
  unavailable: "lavie.learningErrorUnavailable",
  network: "lavie.learningErrorNetwork",
};

const reviewLabels: Record<LavieMistakeReview["outcome"], TranslationKey> = {
  again: "lavie.reviewAgain",
  good: "lavie.reviewGood",
  mastered: "lavie.reviewMastered",
};

const emptyLabels: Record<NotebookTab, [TranslationKey, TranslationKey]> = {
  due: ["lavie.notebookEmptyDueTitle", "lavie.notebookEmptyDue"],
  all: ["lavie.notebookEmptyAllTitle", "lavie.notebookEmptyAll"],
  archived: ["lavie.notebookEmptyArchivedTitle", "lavie.notebookEmptyArchived"],
};

function filterOf(
  tab: NotebookTab,
  subject: LavieSubject | "",
): LavieMistakeFilter {
  return {
    archived: tab === "archived",
    ...(tab === "due" ? { due_only: true } : {}),
    ...(subject ? { subject } : {}),
  };
}

type Notice =
  | { tone: "error"; kind: LavieLearningErrorKind }
  | { tone: "done"; text: string };

export default function LavieMistakeNotebookDialog({
  focusMistakeID,
  onClose,
  onPractice,
  practiceLockedReason,
  returnFocus,
  tenantID,
}: LavieMistakeNotebookDialogProps) {
  const { language, t } = useI18n();
  const queryClient = useQueryClient();
  const subjectID = useId();
  const lockedID = useId();
  const [tab, setTab] = useState<NotebookTab>(focusMistakeID ? "all" : "due");
  const [subject, setSubject] = useState<LavieSubject | "">("");
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [focusID, setFocusID] = useState(focusMistakeID);
  /** "Due today" is judged once per opening, like the server's count. */
  const [openedAt] = useState(Date.now);
  const listRef = useRef<HTMLDivElement>(null);
  /** Practising moves focus to the chat, not back to the opener. */
  const skipReturnFocus = useRef(false);
  const due = useLavieMistakeDue(tenantID);
  const filter = filterOf(tab, subject);
  const filterKey = JSON.stringify(filter);
  const list = useInfiniteQuery({
    queryKey: lavieQueryKeys.mistakeList(tenantID, filterKey),
    queryFn: ({ pageParam, signal }) =>
      listLavieMistakes(
        tenantID,
        {
          ...filter,
          limit: PAGE_SIZE,
          ...(pageParam ? { cursor: pageParam } : {}),
        },
        { baseUrl: lavieBaseUrl(), signal },
      ),
    initialPageParam: "",
    getNextPageParam: (page) => page.next_cursor || undefined,
    retry: retryLavieRead,
    enabled: Boolean(tenantID),
  });
  const items = list.data?.pages.flatMap((page) => page.items) ?? [];
  const dueCount = due.data ?? list.data?.pages[0]?.due_count ?? null;
  const focusFound = focusID
    ? items.some((item) => item.id === focusID)
    : false;
  const pageCount = list.data?.pages.length ?? 0;
  const formatDay = new Intl.DateTimeFormat(
    language === "vi" ? "vi-VN" : "en-US",
    { dateStyle: "medium", timeZone: LAVIE_REVIEW_TIMEZONE },
  );

  // Open on the entry from a chat answer: fetch a few pages to find it,
  // then bring it into view and give it focus once.
  const focusDone = useRef(false);
  const { fetchNextPage, hasNextPage, isFetching } = list;
  useEffect(() => {
    if (!focusID || focusDone.current || isFetching) return;
    if (!focusFound) {
      if (hasNextPage && pageCount < FOCUS_PAGES) void fetchNextPage();
      return;
    }
    const card = listRef.current?.querySelector<HTMLElement>(
      `[data-mistake-id="${CSS.escape(focusID)}"]`,
    );
    if (!card) return;
    focusDone.current = true;
    card.scrollIntoView?.({ block: "nearest" });
    card.focus();
  }, [fetchNextPage, focusFound, focusID, hasNextPage, isFetching, pageCount]);

  const keepFocus = () => {
    window.requestAnimationFrame(() => {
      const active = document.activeElement;
      if (!active || !listRef.current?.isConnected) return;
      if (active === document.body || !active.isConnected)
        listRef.current.focus();
    });
  };

  const run = async (
    id: string,
    write: () => Promise<string>,
  ): Promise<void> => {
    if (busy) return;
    setBusy(id);
    setNotice(null);
    try {
      const done = await write();
      setNotice({ text: done, tone: "done" });
      await invalidateLavieMistakes(queryClient, tenantID);
    } catch (error) {
      const kind = learningErrorKind(error);
      setNotice({ kind, tone: "error" });
      if (kind === "version" || kind === "missing")
        await invalidateLavieMistakes(queryClient, tenantID);
    } finally {
      setBusy(null);
      keepFocus();
    }
  };
  const options = { baseUrl: lavieBaseUrl() };

  const review = (
    mistake: LavieMistake,
    outcome: LavieMistakeReview["outcome"],
  ) =>
    void run(mistake.id, async () => {
      const saved = await withLavieWrite((csrf) =>
        reviewLavieMistake(tenantID, mistake.id, { outcome }, csrf, options),
      );
      return t("lavie.reviewDone", {
        date: formatDay.format(new Date(saved.next_review_at)),
        outcome: t(reviewLabels[outcome]),
      });
    });

  const archive = (mistake: LavieMistake, archived: boolean) =>
    void run(mistake.id, async () => {
      await withLavieWrite((csrf) =>
        updateLavieMistake(
          tenantID,
          mistake.id,
          { archived },
          mistake.version,
          csrf,
          options,
        ),
      );
      return archived ? t("lavie.mistakeArchived") : t("lavie.mistakeRestored");
    });

  const remove = (mistake: LavieMistake) =>
    void run(mistake.id, async () => {
      await withLavieWrite((csrf) =>
        hideLavieMistake(tenantID, mistake.id, csrf, options),
      );
      return t("lavie.mistakeDeleted");
    });

  const forbidden =
    list.error instanceof APIRequestError &&
    (list.error.status === 403 || list.error.status === 404);
  const [emptyTitle, emptyText] = emptyLabels[tab];

  let body;
  if (list.isPending) {
    body = (
      <SkeletonGroup label={t("lavie.notebookLoading")}>
        <Skeleton height={132} />
        <Skeleton height={132} />
      </SkeletonGroup>
    );
  } else if (list.isError && items.length === 0) {
    body = forbidden ? (
      <ForbiddenState
        description={t("lavie.learningErrorForbidden")}
        title={t("lavie.notebookForbiddenTitle")}
      />
    ) : (
      <ErrorState
        actions={
          <Button
            leadingIcon={<RefreshCw />}
            onClick={() => void list.refetch()}
            size="sm"
            variant="secondary"
          >
            {t("state.retry")}
          </Button>
        }
        description={t("lavie.notebookErrorDescription")}
        title={t("lavie.notebookErrorTitle")}
      />
    );
  } else if (items.length === 0) {
    body = (
      <EmptyState
        description={t(subject ? "lavie.notebookEmptyFilter" : emptyText)}
        icon={<NotebookPen aria-hidden="true" />}
        title={t(emptyTitle)}
      />
    );
  } else {
    body = (
      <>
        <ul className="lavie-notebook__list">
          {items.map((mistake) => (
            <MistakeCard
              busy={busy}
              focused={mistake.id === focusID}
              formatDay={formatDay}
              key={mistake.id}
              lockedID={practiceLockedReason ? lockedID : null}
              mistake={mistake}
              now={openedAt}
              onArchive={(archived) => archive(mistake, archived)}
              onDelete={() => remove(mistake)}
              onPractice={() => {
                skipReturnFocus.current = true;
                onPractice(mistake);
              }}
              onReview={(outcome) => review(mistake, outcome)}
              revealHint={tab !== "due"}
            />
          ))}
        </ul>
        {list.hasNextPage && (
          <div className="lavie-learning-dialog__actions">
            <Button
              loading={list.isFetchingNextPage}
              onClick={() => void list.fetchNextPage()}
              size="sm"
              variant="secondary"
            >
              {t("lavie.notebookMore")}
            </Button>
          </div>
        )}
        {list.isError && (
          <p className="lavie-policy__error" role="alert">
            {t("lavie.notebookErrorDescription")}{" "}
            <button
              className="lavie-learning-dialog__link"
              onClick={() => void list.refetch()}
              type="button"
            >
              {t("state.retry")}
            </button>
          </p>
        )}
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
        className="conversations-dialog lavie-dialog lavie-learning-dialog lavie-notebook"
        closeLabel={t("lavie.learningClose")}
        icon={<NotebookPen />}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          if (skipReturnFocus.current) return;
          if (returnFocus?.isConnected) returnFocus.focus();
        }}
      >
        <DialogTitle>{t("lavie.notebookTitle")}</DialogTitle>
        <DialogDescription>{t("lavie.notebookDescription")}</DialogDescription>
        <Tabs
          className="lavie-learning-dialog__body"
          onValueChange={(value) => {
            if (value === "due" || value === "all" || value === "archived")
              setTab(value);
            setFocusID(null);
            setNotice(null);
          }}
          value={tab}
        >
          <div className="lavie-notebook__bar">
            <TabsList
              aria-label={t("lavie.notebookTabsLabel")}
              className="lavie-notebook__tabs"
            >
              <TabsTrigger value="due">
                {t("lavie.notebookTabDue", {
                  count: dueCount === null ? "…" : dueCount,
                })}
              </TabsTrigger>
              <TabsTrigger value="all">{t("lavie.notebookTabAll")}</TabsTrigger>
              <TabsTrigger value="archived">
                {t("lavie.notebookTabArchived")}
              </TabsTrigger>
            </TabsList>
            <div className="lavie-learning-dialog__row">
              <label className="lavie-policy__label" htmlFor={subjectID}>
                {t("lavie.subjectFilter")}
              </label>
              <select
                className="th-field__control lavie-learning-dialog__select"
                id={subjectID}
                onChange={(event) => {
                  const next = event.target.value;
                  setSubject(isLavieSubject(next) ? next : "");
                  setFocusID(null);
                }}
                value={subject}
              >
                <option value="">{t("lavie.subjectAll")}</option>
                {LAVIE_SUBJECTS.map((value) => (
                  <option key={value} value={value}>
                    {t(subjectLabels[value])}
                  </option>
                ))}
              </select>
            </div>
          </div>
          {practiceLockedReason && (
            <p className="lavie-policy__hint" id={lockedID}>
              {practiceLockedReason}
            </p>
          )}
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
                ? t(errorLabels[notice.kind])
                : notice.text}
            </p>
          )}
          {(["due", "all", "archived"] as const).map((value) => (
            <TabsContent
              aria-busy={(value === tab && list.isFetching) || undefined}
              className="lavie-notebook__panel"
              key={value}
              ref={value === tab ? listRef : undefined}
              value={value}
            >
              {value === tab ? body : null}
            </TabsContent>
          ))}
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}

function MistakeCard({
  busy,
  focused,
  formatDay,
  lockedID,
  mistake,
  now,
  onArchive,
  onDelete,
  onPractice,
  onReview,
  revealHint,
}: {
  busy: string | null;
  focused: boolean;
  formatDay: Intl.DateTimeFormat;
  lockedID: string | null;
  mistake: LavieMistake;
  now: number;
  onArchive: (archived: boolean) => void;
  onDelete: () => void;
  onPractice: () => void;
  onReview: (outcome: LavieMistakeReview["outcome"]) => void;
  revealHint: boolean;
}) {
  const { t } = useI18n();
  const headingID = useId();
  const hintID = useId();
  const [revealed, setRevealed] = useState(revealHint);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const disabled = busy !== null;
  const level = Math.max(0, Math.min(3, mistake.mastery_level));
  const dueNow = isMistakeDue(mistake, now);
  const nextReview = Date.parse(mistake.next_review_at);

  return (
    <li
      aria-labelledby={headingID}
      className="lavie-notebook__card"
      data-archived={mistake.archived}
      data-focused={focused || undefined}
      data-mistake-id={mistake.id}
      tabIndex={-1}
    >
      <div className="lavie-notebook__head">
        <span className="lavie-learning-dialog__subject">
          {t(subjectLabels[mistake.subject])}
        </span>
        <span
          aria-label={t("lavie.masteryLabel", { level })}
          className="lavie-notebook__mastery"
          data-level={level}
          role="img"
        >
          {[1, 2, 3].map((step) => (
            <span
              aria-hidden="true"
              className="lavie-notebook__dot"
              data-on={step <= level}
              key={step}
            />
          ))}
          <span aria-hidden="true">{level}/3</span>
        </span>
      </div>
      <h3 className="lavie-notebook__topic" id={headingID}>
        {mistake.topic}
      </h3>
      <p className="lavie-notebook__next">
        {mistake.archived
          ? t("lavie.notebookArchivedNote")
          : dueNow
            ? t("lavie.notebookDueToday")
            : Number.isFinite(nextReview)
              ? t("lavie.notebookNextReview", {
                  date: formatDay.format(new Date(nextReview)),
                })
              : null}
      </p>
      <dl className="lavie-notebook__facts">
        <div>
          <dt>{t("lavie.mistakePrompt")}</dt>
          <dd>{mistake.prompt_summary}</dd>
        </div>
        <div>
          <dt>{t("lavie.mistakeSummary")}</dt>
          <dd>{mistake.mistake_summary}</dd>
        </div>
      </dl>
      <div className="lavie-notebook__hint">
        {revealed ? (
          <>
            <p className="lavie-notebook__hint-title" id={hintID}>
              {t("lavie.mistakeHint")}
            </p>
            <p aria-labelledby={hintID}>{mistake.correction_hint}</p>
          </>
        ) : (
          <button
            aria-expanded="false"
            className="lavie-pill"
            onClick={() => setRevealed(true)}
            type="button"
          >
            {t("lavie.mistakeHintReveal")}
          </button>
        )}
      </div>
      {!mistake.archived && (
        <div
          aria-label={t("lavie.reviewLabel")}
          className="lavie-notebook__review"
          role="group"
        >
          {(["again", "good", "mastered"] as const).map((outcome) => (
            <button
              className="lavie-pill"
              data-outcome={outcome}
              disabled={disabled}
              key={outcome}
              onClick={() => onReview(outcome)}
              type="button"
            >
              {t(reviewLabels[outcome])}
            </button>
          ))}
        </div>
      )}
      <div className="lavie-notebook__actions">
        <button
          aria-describedby={lockedID ?? undefined}
          className="lavie-pill lavie-pill--primary"
          disabled={disabled || lockedID !== null}
          onClick={onPractice}
          type="button"
        >
          <GraduationCap aria-hidden="true" />
          {t("lavie.mistakePractice")}
        </button>
        <button
          className="lavie-pill"
          disabled={disabled}
          onClick={() => onArchive(!mistake.archived)}
          type="button"
        >
          {mistake.archived ? (
            <ArchiveRestore aria-hidden="true" />
          ) : (
            <Archive aria-hidden="true" />
          )}
          {mistake.archived
            ? t("lavie.mistakeRestore")
            : t("lavie.mistakeArchive")}
        </button>
        {confirmDelete ? (
          <span
            aria-label={t("lavie.mistakeDelete")}
            className="lavie-notebook__confirm"
            role="group"
          >
            <span>{t("lavie.mistakeDeleteConfirm")}</span>
            <button
              className="lavie-pill"
              onClick={() => setConfirmDelete(false)}
              type="button"
            >
              {t("lavie.cancel")}
            </button>
            <button
              className="lavie-pill lavie-pill--danger"
              disabled={disabled}
              onClick={onDelete}
              type="button"
            >
              {t("lavie.mistakeDeleteYes")}
            </button>
          </span>
        ) : (
          <button
            className="lavie-pill"
            disabled={disabled}
            onClick={() => setConfirmDelete(true)}
            type="button"
          >
            <Trash2 aria-hidden="true" />
            {t("lavie.mistakeDelete")}
          </button>
        )}
      </div>
    </li>
  );
}
