import { APIRequestError, type LavieArtifactType } from "@tutorhub/api-client";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  EmptyState,
  ErrorState,
  ForbiddenState,
  IconButton,
  Menu,
  MenuContent,
  MenuItem,
  MenuTrigger,
  Skeleton,
  SkeletonGroup,
} from "@tutorhub/ui";
import {
  Check,
  ChevronDown,
  CircleStop,
  Copy,
  Download,
  History,
  Maximize2,
  Monitor,
  Play,
  RefreshCw,
  Send,
  Smartphone,
  Tablet,
  TriangleAlert,
  X,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { useI18n } from "../../app/i18n";
import { ChatCodeBlock } from "../chat-format/ChatCodeBlock";
import type { SqlResultTable } from "../classroom-tools/sandbox/protocol";
import { LavieArtifactCodeRunner } from "./LavieArtifactCodeRunner";
import type {
  LavieArtifactSelection,
  LavieArtifactTab,
} from "./lavieArtifactContext";
import { useLavieShare } from "./lavieClassContext";
import {
  downloadLavieBlob,
  firstMarkdownTable,
  lavieExportOptions,
  parseDelimited,
  quizToMarkdown,
  sourceWithAttribution,
  textBlob,
  type LavieExportOption,
  type LavieTable,
} from "./lavieArtifactExport";
import {
  lavieArtifactIcons,
  useLavieArtifactTypeLabel,
} from "./lavieArtifactLabels";
import {
  LAVIE_FRAME_TYPES,
  hasLaviePreview,
  hasLavieViewport,
  latestVersion,
  lavieArtifactFileName,
  runnableLanguage,
  type LaviePanelArtifact,
} from "./lavieArtifactModel";
import type {
  LavieArtifactFrame,
  LavieFrameKind,
} from "./lavieArtifactSandbox";
import { LavieArtifactQuiz } from "./LavieArtifactQuiz";
import {
  LavieFramePreview,
  type LavieFramePhase,
} from "./LavieArtifactPreview";
import { useLavieRunArtifact } from "./lavieHooks";
import { LavieMarkdown } from "./LavieMarkdown";
import { LaviePrintFrame } from "./LaviePrintFrame";
import { useLavieArtifactVersion } from "./lavieQueries";
import { parseLavieQuiz, quizAnswerText, type LavieQuiz } from "./lavieQuiz";
import "./lavieArtifactPanel.css";

/**
 * LAVIE-03B: the Artifacts panel (its own lazy chunk). It shows one version
 * of one artifact: a preview (sandboxed frame, or native Markdown / quiz),
 * the source, the version picker and the export menu. Closing it, or moving
 * away, unmounts the preview and with it the only iframe.
 */
export interface LavieArtifactPanelProps {
  announce: (text: string) => void;
  artifacts: readonly LaviePanelArtifact[];
  headingID: string;
  onClose: () => void;
  onSelect: (selection: LavieArtifactSelection) => void;
  onTabChange: (tab: LavieArtifactTab) => void;
  selection: LavieArtifactSelection;
  tab: LavieArtifactTab;
  tenantID: string;
  threadID: string;
  variant: "column" | "drawer";
}

type Viewport = "desktop" | "tablet" | "mobile";

const viewportWidths: Readonly<Record<Viewport, number | null>> = {
  desktop: null,
  tablet: 768,
  mobile: 375,
};

interface ShownContent {
  key: string;
  type: LavieArtifactType;
  title: string;
  language?: string;
  source: string;
  valid: boolean | null;
  streaming: boolean;
}

type PrintJob =
  | { kind: "markdown"; title: string; source: string }
  | { kind: "quiz"; quiz: LavieQuiz }
  | { kind: "image"; title: string; url: string };

const sourceTags: Readonly<Record<LavieArtifactType, string>> = {
  html: "html",
  react: "tsx",
  svg: "xml",
  mermaid: "text",
  markdown: "markdown",
  quiz: "json",
  code: "text",
};

function problemStatus(error: unknown) {
  return error instanceof APIRequestError ? error.status : 0;
}

export default function LavieArtifactPanel({
  announce,
  artifacts,
  headingID,
  onClose,
  onSelect,
  onTabChange,
  selection,
  tab,
  tenantID,
  threadID,
  variant,
}: LavieArtifactPanelProps) {
  const { t } = useI18n();
  const typeLabel = useLavieArtifactTypeLabel();
  // LAVIE-04B: a complete, valid version can be shared into a chat.
  const share = useLavieShare();
  const bodyID = useId();
  const switcherID = useId();
  const versionID = useId();
  const listed = artifacts.find(
    (item) => item.artifactID === selection.artifactID,
  );
  const live = useLavieRunArtifact(selection.artifactID, selection.version);
  const query = useLavieArtifactVersion(
    tenantID,
    threadID,
    selection.artifactID,
    selection.version,
    live === null,
  );

  const content: ShownContent | null = live
    ? {
        key: live.key,
        type: live.type,
        title: live.title,
        ...(live.language ? { language: live.language } : {}),
        source: live.source,
        valid: live.valid,
        streaming: live.status === "streaming",
      }
    : query.data
      ? {
          key: query.data.key,
          type: query.data.type,
          title: query.data.title,
          ...(query.data.language ? { language: query.data.language } : {}),
          source: query.data.content,
          valid: query.data.valid,
          streaming: false,
        }
      : null;

  const type = content?.type ?? listed?.type ?? "html";
  const title = content?.title ?? listed?.title ?? "";
  const language = content?.language ?? listed?.language;
  const Icon = lavieArtifactIcons[type];
  const versions = listed?.versions ?? [];
  const latest = listed ? latestVersion(listed) : selection.version;
  const oldVersion = selection.version < latest;
  // The listed version already says whether it is valid: the preview stays
  // locked from the first frame, before its source has loaded.
  const listedVersion = versions.find(
    (item) => item.version === selection.version,
  );
  const invalid = (content?.valid ?? listedVersion?.valid) === false;
  const streaming = content?.streaming ?? listedVersion?.streaming ?? false;
  const previewable = hasLaviePreview(type);
  const shownTab: LavieArtifactTab =
    !previewable || invalid || streaming ? "source" : tab;
  const framed = LAVIE_FRAME_TYPES.has(type);
  const runnable = type === "code" ? runnableLanguage(language) : null;

  const [viewport, setViewport] = useState<Viewport>("desktop");
  const [reload, setReload] = useState(0);
  const [stopped, setStopped] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [framePhase, setFramePhase] = useState<LavieFramePhase>("rendering");
  const [copied, setCopied] = useState(false);
  const [printJob, setPrintJob] = useState<PrintJob | null>(null);
  const [sqlTables, setSqlTables] = useState<readonly SqlResultTable[]>([]);
  const frameRef = useRef<LavieArtifactFrame | null>(null);
  const copyTimer = useRef<number | null>(null);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  // A new version starts with a fresh preview state.
  const shownKey = `${selection.artifactID}@${selection.version}`;
  const [seenKey, setSeenKey] = useState(shownKey);
  if (seenKey !== shownKey) {
    setSeenKey(shownKey);
    setStopped(false);
    setSqlTables([]);
    setFramePhase("rendering");
  }

  useEffect(
    () => () => {
      if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
    },
    [],
  );

  const onFrame = useCallback((frame: LavieArtifactFrame | null) => {
    frameRef.current = frame;
  }, []);
  const onPhase = useCallback((phase: LavieFramePhase) => {
    setFramePhase(phase);
  }, []);

  // Small (≤ 256 KiB) and only for quizzes that are not being written.
  const quiz =
    type === "quiz" && content && !content.streaming
      ? parseLavieQuiz(content.source)
      : null;

  const restart = () => {
    setStopped(false);
    setFramePhase("rendering");
    setReload((count) => count + 1);
  };

  const exportOptions = content
    ? lavieExportOptions({
        type,
        ...(language ? { language } : {}),
        source: content.source,
        hasSqlResult: sqlTables.length > 0,
      })
    : [];
  const frameLive =
    framed &&
    shownTab === "preview" &&
    !stopped &&
    !fullscreen &&
    framePhase === "ready";

  /* ---------- Actions ---------- */

  const copySource = async () => {
    if (!content) return;
    try {
      await navigator.clipboard.writeText(content.source);
      setCopied(true);
      announce(t("lavie.copied"));
      if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
      copyTimer.current = window.setTimeout(() => setCopied(false), 2_000);
    } catch {
      announce(t("lavie.copyFailed"));
    }
  };

  const tableFor = (): LavieTable | null => {
    if (!content) return null;
    if (type === "markdown") return firstMarkdownTable(content.source);
    const lower = (language ?? "").toLowerCase();
    if (lower === "csv" || lower === "tsv")
      return parseDelimited(content.source, lower === "csv" ? "," : "\t");
    const [first] = sqlTables;
    return first ? { columns: first.columns, rows: first.rows } : null;
  };

  const exportAs = async (option: LavieExportOption) => {
    if (!content) return;
    const name = lavieArtifactFileName(
      content.key,
      selection.version,
      option.extension,
    );
    try {
      let blob: Blob;
      switch (option.format) {
        case "source":
          blob = textBlob(
            option.extension,
            sourceWithAttribution(type, content.source, language),
          );
          break;
        case "md":
          if (!quiz) throw new Error("quiz");
          blob = textBlob("md", quizToMarkdown(quiz));
          break;
        case "svg": {
          const frame = frameRef.current;
          if (!frame) throw new Error("frame");
          blob = textBlob(
            "svg",
            sourceWithAttribution("svg", await frame.svg()),
          );
          break;
        }
        case "png": {
          const frame = frameRef.current;
          if (!frame) throw new Error("frame");
          blob = await frame.snapshot();
          break;
        }
        case "docx": {
          const docx = await import("./lavieExportDocx");
          if (type === "quiz") {
            if (!quiz) throw new Error("quiz");
            blob = await docx.quizToDocx(quiz);
          } else blob = await docx.markdownToDocx(title, content.source);
          break;
        }
        case "xlsx": {
          const table = tableFor();
          if (!table) throw new Error("table");
          const xlsx = await import("./lavieExportXlsx");
          blob = await xlsx.tableToXlsx(table, title);
          break;
        }
        case "pdf": {
          if (type === "quiz") {
            if (!quiz) throw new Error("quiz");
            setPrintJob({ kind: "quiz", quiz });
          } else if (type === "markdown") {
            setPrintJob({ kind: "markdown", title, source: content.source });
          } else {
            const frame = frameRef.current;
            if (!frame) throw new Error("frame");
            const png = await frame.snapshot();
            setPrintJob({
              kind: "image",
              title,
              url: URL.createObjectURL(png),
            });
          }
          announce(t("lavie.artifactPrinting"));
          return;
        }
      }
      downloadLavieBlob(name, blob);
      announce(t("lavie.artifactExported", { name }));
    } catch {
      announce(t("lavie.artifactExportFailed"));
    }
  };

  const printDone = useCallback(() => {
    setPrintJob((job) => {
      if (job?.kind === "image") URL.revokeObjectURL(job.url);
      return null;
    });
  }, []);

  const moveTab = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const next: LavieArtifactTab =
      shownTab === "preview" ? "source" : "preview";
    if (next === "preview" && (invalid || streaming)) return;
    onTabChange(next);
    tabRefs.current[next === "preview" ? 0 : 1]?.focus();
  };

  /* ---------- Body ---------- */

  const width = viewportWidths[viewport];
  const viewportStyle =
    hasLavieViewport(type) && width !== null
      ? { width: `${width}px` }
      : undefined;

  const preview = (inDialog: boolean) => {
    if (!content) return null;
    if (framed) {
      if (stopped && !inDialog)
        return (
          <div className="lavie-artifact-panel__stopped">
            <p>{t("lavie.artifactStopped")}</p>
            <Button
              leadingIcon={<Play />}
              onClick={restart}
              variant="secondary"
            >
              {t("lavie.artifactRestart")}
            </Button>
          </div>
        );
      return (
        <LavieFramePreview
          key={`${shownKey}:${reload}:${inDialog ? "full" : "inline"}`}
          kind={type as LavieFrameKind}
          onFrame={onFrame}
          onPhase={onPhase}
          source={content.source}
          title={title}
        />
      );
    }
    if (type === "markdown")
      return (
        <article className="lavie-artifact-doc">
          <LavieMarkdown text={content.source} />
        </article>
      );
    if (type === "quiz")
      return quiz ? (
        <LavieArtifactQuiz announce={announce} key={shownKey} quiz={quiz} />
      ) : (
        <p className="lavie-artifact-panel__notice" role="alert">
          <TriangleAlert aria-hidden="true" />
          {t("lavie.quizInvalid")}
        </p>
      );
    return null;
  };

  let body;
  if (!content && query.isPending) {
    body = (
      <div className="lavie-artifact-panel__state">
        <SkeletonGroup label={t("lavie.artifactLoading")}>
          <Skeleton height={28} width="50%" />
          <Skeleton height={220} />
        </SkeletonGroup>
      </div>
    );
  } else if (!content) {
    const status = problemStatus(query.error);
    body = (
      <div className="lavie-artifact-panel__state">
        {status === 403 ? (
          <ForbiddenState
            description={t("lavie.artifactForbiddenDescription")}
            title={t("lavie.artifactForbiddenTitle")}
          />
        ) : status === 404 ? (
          <EmptyState
            description={t("lavie.artifactMissingDescription")}
            title={t("lavie.artifactMissingTitle")}
          />
        ) : (
          <ErrorState
            actions={
              <Button
                leadingIcon={<RefreshCw />}
                onClick={() => void query.refetch()}
                variant="secondary"
              >
                {t("state.retry")}
              </Button>
            }
            description={t("lavie.artifactErrorDescription")}
            title={t("lavie.artifactErrorTitle")}
          />
        )}
      </div>
    );
  } else if (shownTab === "source") {
    body = (
      <div className="lavie-artifact-panel__source">
        {streaming ? (
          <pre aria-busy="true" className="lavie-artifact-panel__live">
            {content.source}
          </pre>
        ) : (
          <ChatCodeBlock
            code={content.source}
            tag={type === "code" ? (language ?? "") : sourceTags[type]}
          />
        )}
        {runnable && !streaming && !invalid && (
          <LavieArtifactCodeRunner
            announce={announce}
            key={shownKey}
            language={runnable}
            onTables={setSqlTables}
            source={content.source}
          />
        )}
      </div>
    );
  } else if (fullscreen) {
    body = (
      <p className="lavie-artifact-panel__notice">
        {t("lavie.artifactInFullscreen")}
      </p>
    );
  } else {
    body = (
      <div className="lavie-artifact-panel__viewport">
        <div
          className="lavie-artifact-panel__canvas"
          data-viewport={hasLavieViewport(type) ? viewport : undefined}
          style={viewportStyle}
        >
          {preview(false)}
        </div>
      </div>
    );
  }

  const tabs = previewable && (
    <div
      aria-label={t("lavie.artifactViewsLabel")}
      className="lavie-artifact-panel__tabs"
      role="tablist"
    >
      {(["preview", "source"] as const).map((name, index) => {
        const selected = shownTab === name;
        const locked = name === "preview" && (invalid || streaming);
        return (
          <button
            aria-controls={bodyID}
            aria-disabled={locked || undefined}
            aria-selected={selected}
            className="lavie-artifact-panel__tab"
            key={name}
            onClick={() => {
              if (!locked) onTabChange(name);
            }}
            onKeyDown={moveTab}
            ref={(element) => {
              tabRefs.current[index] = element;
            }}
            role="tab"
            tabIndex={selected ? 0 : -1}
            type="button"
          >
            {name === "preview"
              ? t("lavie.artifactTabPreview")
              : t("lavie.artifactTabSource")}
          </button>
        );
      })}
    </div>
  );

  return (
    <section
      aria-labelledby={headingID}
      className="lavie-artifact-panel"
      data-variant={variant}
    >
      <header className="lavie-artifact-panel__header">
        <span aria-hidden="true" className="lavie-artifact-panel__icon">
          <Icon />
        </span>
        <div className="lavie-artifact-panel__heading">
          <h2 className="lavie-artifact-panel__title" id={headingID}>
            {title || t("lavie.artifactsTitle")}
          </h2>
          <p className="lavie-artifact-panel__meta">
            {typeLabel(type, language)} ·{" "}
            {t("lavie.artifactVersion", { version: selection.version })}
          </p>
        </div>
        {variant === "column" && (
          <IconButton
            className="lavie-chat__icon"
            label={t("lavie.artifactClose")}
            onClick={onClose}
            size="sm"
          >
            <X />
          </IconButton>
        )}
      </header>

      <div className="lavie-artifact-panel__pickers">
        {artifacts.length > 1 && (
          <label className="lavie-artifact-panel__picker" htmlFor={switcherID}>
            <span>{t("lavie.artifactSwitchLabel")}</span>
            <select
              className="th-field__control"
              id={switcherID}
              onChange={(event) => {
                const next = artifacts.find(
                  (item) => item.artifactID === event.target.value,
                );
                if (next)
                  onSelect({
                    artifactID: next.artifactID,
                    version: latestVersion(next),
                  });
              }}
              value={selection.artifactID}
            >
              {artifacts.map((item) => (
                <option key={item.artifactID} value={item.artifactID}>
                  {item.title}
                </option>
              ))}
            </select>
          </label>
        )}
        {versions.length > 0 && (
          <label className="lavie-artifact-panel__picker" htmlFor={versionID}>
            <span>{t("lavie.artifactVersionLabel")}</span>
            <select
              className="th-field__control"
              id={versionID}
              onChange={(event) =>
                onSelect({
                  artifactID: selection.artifactID,
                  version: Number(event.target.value),
                })
              }
              value={selection.version}
            >
              {versions.map((item) => (
                <option key={item.version} value={item.version}>
                  {item.version === latest
                    ? t("lavie.artifactVersionLatest", {
                        version: item.version,
                      })
                    : t("lavie.artifactVersion", { version: item.version })}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      {oldVersion && (
        <div className="lavie-artifact-panel__notice" role="status">
          <History aria-hidden="true" />
          <span>
            {t("lavie.artifactOldVersion", { version: selection.version })}
          </span>
          <button
            className="lavie-pill"
            onClick={() =>
              onSelect({ artifactID: selection.artifactID, version: latest })
            }
            type="button"
          >
            {t("lavie.artifactBackToLatest")}
          </button>
        </div>
      )}

      <div
        aria-label={t("lavie.artifactToolbar")}
        className="lavie-artifact-panel__toolbar"
        role="toolbar"
      >
        {tabs}
        {shownTab === "preview" && hasLavieViewport(type) && (
          <div
            aria-label={t("lavie.artifactViewport")}
            className="lavie-artifact-panel__viewports"
            role="group"
          >
            {(
              [
                ["desktop", Monitor, "lavie.artifactViewportDesktop"],
                ["tablet", Tablet, "lavie.artifactViewportTablet"],
                ["mobile", Smartphone, "lavie.artifactViewportMobile"],
              ] as const
            ).map(([name, ViewportIcon, label]) => (
              <button
                aria-label={t(label)}
                aria-pressed={viewport === name}
                className="lavie-action"
                data-tooltip={t(label)}
                key={name}
                onClick={() => setViewport(name)}
                type="button"
              >
                <ViewportIcon aria-hidden="true" />
              </button>
            ))}
          </div>
        )}
        <span className="lavie-artifact-panel__spacer" />
        {framed && shownTab === "preview" && (
          <>
            <button
              aria-label={t("lavie.artifactReload")}
              className="lavie-action"
              data-tooltip={t("lavie.artifactReload")}
              onClick={restart}
              type="button"
            >
              <RefreshCw aria-hidden="true" />
            </button>
            {stopped ? (
              <button
                aria-label={t("lavie.artifactRestart")}
                className="lavie-action"
                data-tooltip={t("lavie.artifactRestart")}
                onClick={restart}
                type="button"
              >
                <Play aria-hidden="true" />
              </button>
            ) : (
              <button
                aria-label={t("lavie.artifactStop")}
                className="lavie-action"
                data-tooltip={t("lavie.artifactStop")}
                onClick={() => {
                  setStopped(true);
                  announce(t("lavie.artifactStopped"));
                }}
                type="button"
              >
                <CircleStop aria-hidden="true" />
              </button>
            )}
          </>
        )}
        {shownTab === "preview" && content && previewable && (
          <button
            aria-label={t("lavie.artifactFullscreen")}
            className="lavie-action"
            data-tooltip={t("lavie.artifactFullscreen")}
            onClick={() => setFullscreen(true)}
            type="button"
          >
            <Maximize2 aria-hidden="true" />
          </button>
        )}
        <button
          aria-label={
            copied ? t("lavie.copied") : t("lavie.artifactCopySource")
          }
          className="lavie-action"
          data-state={copied ? "copied" : undefined}
          data-tooltip={
            copied ? t("lavie.copied") : t("lavie.artifactCopySource")
          }
          disabled={!content}
          onClick={() => void copySource()}
          type="button"
        >
          {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
        </button>
        {share && content && !content.streaming && content.valid && (
          <button
            aria-haspopup="dialog"
            className="lavie-pill lavie-artifact-panel__share"
            onClick={(event) =>
              share.open(
                {
                  artifactID: selection.artifactID,
                  kind: "artifact",
                  threadID,
                  title: content.title,
                  version: selection.version,
                },
                event.currentTarget,
              )
            }
            title={t("lavie.shareArtifactHint")}
            type="button"
          >
            <Send aria-hidden="true" />
            <span>{t("lavie.shareArtifact")}</span>
          </button>
        )}
        <Menu>
          <MenuTrigger asChild>
            <button
              className="lavie-pill lavie-artifact-panel__export"
              disabled={!content || streaming}
              type="button"
            >
              <Download aria-hidden="true" />
              {t("lavie.artifactExport")}
              <ChevronDown aria-hidden="true" />
            </button>
          </MenuTrigger>
          <MenuContent align="end" className="lavie-artifact-panel__menu">
            {exportOptions.map((option) => {
              const needsFrame = option.needsFrame && !frameLive;
              const blocked = invalid && option.format !== "source";
              return (
                <MenuItem
                  disabled={needsFrame || blocked}
                  key={option.format + option.extension}
                  onSelect={() => void exportAs(option)}
                >
                  <span>
                    {t("lavie.artifactExportAs", {
                      format: `.${option.extension}`,
                    })}
                  </span>
                  {needsFrame && !blocked && (
                    <span className="lavie-artifact-panel__menu-hint">
                      {t("lavie.artifactExportNeedsPreview")}
                    </span>
                  )}
                </MenuItem>
              );
            })}
          </MenuContent>
        </Menu>
      </div>

      {invalid && (
        <p
          className="lavie-artifact-panel__notice"
          data-tone="warning"
          role="status"
        >
          <TriangleAlert aria-hidden="true" />
          {t("lavie.artifactInvalidNotice")}
        </p>
      )}
      {streaming && (
        <p className="lavie-artifact-panel__notice" role="status">
          {t("lavie.artifactStreaming")}
        </p>
      )}

      <div
        className="lavie-artifact-panel__body"
        data-tab={shownTab}
        id={bodyID}
        role={previewable ? "tabpanel" : undefined}
      >
        {body}
      </div>

      {fullscreen && content && (
        <Dialog onOpenChange={setFullscreen} open>
          <DialogContent
            className="lavie-artifact-fullscreen"
            closeLabel={t("lavie.artifactFullscreenClose")}
          >
            <DialogTitle className="lavie-artifact-fullscreen__title">
              {title}
            </DialogTitle>
            <DialogDescription className="visually-hidden">
              {t("lavie.artifactFullscreenDescription")}
            </DialogDescription>
            <div className="lavie-artifact-fullscreen__body">
              {preview(true)}
            </div>
          </DialogContent>
        </Dialog>
      )}

      {printJob && (
        <LaviePrintFrame
          onDone={printDone}
          title={
            printJob.kind === "quiz" ? printJob.quiz.title : printJob.title
          }
        >
          {printJob.kind === "markdown" && (
            <article className="lavie-artifact-doc">
              <LavieMarkdown text={printJob.source} />
            </article>
          )}
          {printJob.kind === "image" && (
            <img alt={printJob.title} src={printJob.url} />
          )}
          {printJob.kind === "quiz" && <QuizPrint quiz={printJob.quiz} />}
        </LaviePrintFrame>
      )}
    </section>
  );
}

function QuizPrint({ quiz }: { quiz: LavieQuiz }) {
  const { t } = useI18n();
  return (
    <>
      <h1>{quiz.title}</h1>
      {quiz.description.trim() && <p>{quiz.description}</p>}
      <ol>
        {quiz.questions.map((question) => (
          <li key={question.id}>
            <p>
              <strong>{question.prompt}</strong>
            </p>
            {question.options.length > 0 && (
              <ol type="A">
                {question.options.map((option) => (
                  <li key={option.id}>{option.text}</li>
                ))}
              </ol>
            )}
          </li>
        ))}
      </ol>
      <h2>{t("lavie.quizAnswerKey")}</h2>
      <ol>
        {quiz.questions.map((question) => (
          <li key={question.id}>
            {quizAnswerText(question)}
            {question.explanation.trim() ? ` — ${question.explanation}` : ""}
          </li>
        ))}
      </ol>
    </>
  );
}
