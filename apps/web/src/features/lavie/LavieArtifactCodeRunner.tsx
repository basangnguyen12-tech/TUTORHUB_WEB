import { Play, Square } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { useI18n } from "../../app/i18n";
import { formatRunDuration } from "../classroom-tools/codeRun";
import type { CodeOutputChunk } from "../classroom-tools/sandbox/outputBuffer";
import type { SqlResultTable } from "../classroom-tools/sandbox/protocol";
import {
  CODE_RUN_TIMEOUT_MS,
  CodeSandboxController,
  configuredSandboxURL,
  type CodeRunRequest,
  type CodeRunStatus,
} from "../classroom-tools/sandbox/sandboxRunner";
import {
  PYTHON_RUNTIME_MEGABYTES,
  pythonRuntime,
  sqlRuntime,
} from "../classroom-tools/sandbox/runtimeAssets";
import {
  limitOutputLines,
  type LavieRunnableLanguage,
} from "./lavieArtifactModel";

/**
 * LAVIE-03B: "▶ Chạy thử" for Python / SQL code artifacts. It reuses the
 * classroom runner (ROOM-TOOLS-CODE-01): an isolated frame with Pyodide or
 * sql.js served by this app, a 5 s watchdog that tears the frame down, and
 * output bounded to 64 KB — shown here up to 1,000 lines.
 */
type Phase = "idle" | "preparing" | "initializing" | "running" | "finished";

interface RunView {
  phase: Phase;
  output: readonly CodeOutputChunk[];
  tables: readonly SqlResultTable[];
  progress: number | null;
  changes: number | null;
  result: {
    status: CodeRunStatus;
    durationMs: number;
    truncated: boolean;
  } | null;
  runtimeFailed: boolean;
}

const IDLE: RunView = {
  phase: "idle",
  output: [],
  tables: [],
  progress: null,
  changes: null,
  result: null,
  runtimeFailed: false,
};

export function LavieArtifactCodeRunner({
  announce,
  language,
  onTables,
  source,
}: {
  announce: (text: string) => void;
  language: LavieRunnableLanguage;
  onTables?: (tables: readonly SqlResultTable[]) => void;
  source: string;
}) {
  const { language: uiLanguage, t } = useI18n();
  const locale = uiLanguage === "vi" ? "vi-VN" : "en-US";
  const stdinID = useId();
  const host = useRef<HTMLDivElement>(null);
  const controller = useRef<CodeSandboxController | null>(null);
  const token = useRef(0);
  const [stdin, setStdin] = useState("");
  const [view, setView] = useState<RunView>(IDLE);

  useEffect(
    () => () => {
      token.current += 1;
      controller.current?.dispose();
      controller.current = null;
    },
    [],
  );

  const busy = view.phase !== "idle" && view.phase !== "finished";

  const ensureController = () => {
    if (controller.current) return controller.current;
    if (!host.current) return null;
    controller.current = new CodeSandboxController(host.current, {
      frameTitle: t("lavie.artifactRunnerFrame"),
      sandboxURL: configuredSandboxURL(import.meta.env.VITE_CODE_SANDBOX_URL),
      timeoutMs: CODE_RUN_TIMEOUT_MS,
    });
    return controller.current;
  };

  const run = async () => {
    if (busy) return;
    const current = ++token.current;
    const still = () => token.current === current;
    setView({ ...IDLE, phase: "preparing", progress: 0 });
    onTables?.([]);
    announce(t("lavie.artifactRunRunning"));
    let runtime: CodeRunRequest["runtime"];
    const onProgress = (fraction: number) => {
      if (still()) setView((value) => ({ ...value, progress: fraction }));
    };
    try {
      runtime =
        language === "python"
          ? { name: "python", payload: await pythonRuntime.load(onProgress) }
          : { name: "sql", payload: await sqlRuntime.load(onProgress) };
    } catch {
      if (!still()) return;
      setView({ ...IDLE, phase: "finished", runtimeFailed: true });
      announce(t("lavie.artifactRunRuntimeError"));
      return;
    }
    const sandbox = still() ? ensureController() : null;
    if (!sandbox) return;
    const tables: SqlResultTable[] = [];
    const result = await sandbox.run(
      { code: source, language, runtime, stdin },
      {
        onOutput: (output) => {
          if (still()) setView((value) => ({ ...value, output }));
        },
        onPhase: (phase) => {
          if (still())
            setView((value) => ({ ...value, phase, progress: null }));
        },
        onSqlSummary: (changes) => {
          if (still()) setView((value) => ({ ...value, changes }));
        },
        onTable: (table) => {
          tables.push(table);
          if (still()) setView((value) => ({ ...value, tables: [...tables] }));
        },
      },
    );
    if (!still()) return;
    setView((value) => ({
      ...value,
      phase: "finished",
      progress: null,
      output: result.output,
      result: {
        durationMs: result.durationMs,
        status: result.status,
        truncated: result.truncated,
      },
    }));
    onTables?.(tables);
    announce(statusText(result.status, result.durationMs));
  };

  const stop = () => controller.current?.stop();

  const statusText = (status: CodeRunStatus, durationMs: number) => {
    switch (status) {
      case "ok":
      case "truncated":
        return t("lavie.artifactRunOk", {
          duration: formatRunDuration(durationMs, locale),
        });
      case "error":
        return t("lavie.artifactRunError");
      case "timeout":
        return t("lavie.artifactRunTimeout", {
          seconds: CODE_RUN_TIMEOUT_MS / 1000,
        });
      case "stopped":
        return t("lavie.artifactRunStopped");
      case "crashed":
        return t("lavie.artifactRunCrashed");
    }
  };

  const limited = limitOutputLines(view.output);
  const truncated =
    limited.cut ||
    view.result?.truncated ||
    view.result?.status === "truncated";

  let status: string;
  if (view.phase === "preparing")
    status =
      view.progress !== null && view.progress > 0
        ? t("lavie.artifactRunPreparing", {
            percent: Math.round(view.progress * 100),
          })
        : t("lavie.artifactRunPreparingFirst", {
            size: language === "python" ? PYTHON_RUNTIME_MEGABYTES : 1,
          });
  else if (view.phase === "initializing" || view.phase === "running")
    status = t("lavie.artifactRunRunning");
  else if (view.runtimeFailed) status = t("lavie.artifactRunRuntimeError");
  else if (view.result)
    status = statusText(view.result.status, view.result.durationMs);
  else status = t("lavie.artifactRunIdle");

  return (
    <section
      aria-label={t("lavie.artifactRunnerLabel")}
      className="lavie-runner"
    >
      <div className="lavie-runner__bar">
        {busy ? (
          <button
            className="lavie-pill lavie-runner__stop"
            onClick={stop}
            type="button"
          >
            <Square aria-hidden="true" />
            {t("lavie.artifactRunStop")}
          </button>
        ) : (
          <button
            className="lavie-pill lavie-pill--primary"
            onClick={() => void run()}
            type="button"
          >
            <Play aria-hidden="true" />
            {t("lavie.artifactRun")}
          </button>
        )}
        <p
          className="lavie-runner__status"
          data-status={view.result?.status}
          role="status"
        >
          {status}
        </p>
      </div>
      <details className="lavie-runner__stdin">
        <summary>{t("lavie.artifactStdin")}</summary>
        <label className="visually-hidden" htmlFor={stdinID}>
          {t("lavie.artifactStdin")}
        </label>
        <textarea
          className="th-field__control"
          disabled={busy}
          id={stdinID}
          onChange={(event) => setStdin(event.target.value)}
          rows={3}
          spellCheck={false}
          value={stdin}
        />
      </details>
      <div
        aria-label={t("lavie.artifactOutput")}
        className="lavie-runner__output"
        role="region"
        tabIndex={0}
      >
        {limited.chunks.length > 0 ? (
          <pre>
            {limited.chunks.map((chunk, index) => (
              <span data-stream={chunk.stream} key={index}>
                {chunk.text}
              </span>
            ))}
          </pre>
        ) : (
          <p className="lavie-runner__empty">
            {view.result ? t("lavie.artifactRunNoOutput") : ""}
          </p>
        )}
        {view.tables.map((table, index) => (
          <div className="lavie-runner__table" key={index}>
            <table>
              <caption>
                {t("lavie.artifactSqlTable", { index: index + 1 })}
              </caption>
              <thead>
                <tr>
                  {table.columns.map((column, columnIndex) => (
                    <th key={columnIndex} scope="col">
                      {column}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {table.rows.map((row, rowIndex) => (
                  <tr key={rowIndex}>
                    {row.map((cell, cellIndex) => (
                      <td key={cellIndex}>{cell === null ? "NULL" : cell}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
        {view.changes !== null && view.changes > 0 && (
          <p className="lavie-runner__note">
            {t("lavie.artifactSqlChanges", { count: view.changes })}
          </p>
        )}
        {truncated && (
          <p className="lavie-runner__note">
            {t("lavie.artifactRunTruncated")}
          </p>
        )}
      </div>
      <div aria-hidden="true" className="lavie-runner__host" ref={host} />
    </section>
  );
}
