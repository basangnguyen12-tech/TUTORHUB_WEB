import { ChevronDown, LoaderCircle, SquareTerminal } from "lucide-react";
import { useI18n, type TranslationKey } from "../../app/i18n";
import type { LavieToolView, LavieToolViewState } from "./lavieToolViews";

/**
 * LAVIE-06B: the Python rounds of an answer, as collapsible cards. Live
 * rounds come from the run; saved ones from `tool_executions`. A saved
 * round is only shown — nothing here ever runs code again.
 */

const titles: Record<LavieToolViewState, TranslationKey> = {
  running: "lavie.toolRunning",
  completed: "lavie.toolCompleted",
  error: "lavie.toolError",
  timed_out: "lavie.toolTimedOut",
  cancelled: "lavie.toolError",
};

function ToolCard({ tool }: { tool: LavieToolView }) {
  const { language, t } = useI18n();
  const running = tool.state === "running";
  const seconds =
    tool.durationMs === null
      ? null
      : new Intl.NumberFormat(language === "vi" ? "vi-VN" : "en-US", {
          maximumFractionDigits: 2,
        }).format(tool.durationMs / 1000);
  return (
    <details className="lavie-tool" data-state={tool.state}>
      <summary className="lavie-tool__summary">
        {running ? (
          <LoaderCircle aria-hidden="true" className="lavie-tool__spinner" />
        ) : (
          <SquareTerminal aria-hidden="true" className="lavie-tool__icon" />
        )}
        <span className="lavie-tool__heading">
          <span className="lavie-tool__title">{t(titles[tool.state])}</span>
          {/* In the summary, so the purpose shows while the card is shut. */}
          {running && tool.purpose && (
            <span className="lavie-tool__purpose-live">{tool.purpose}</span>
          )}
        </span>
        <span className="lavie-tool__meta">
          {t("lavie.toolRound", { round: tool.round })}
          {seconds !== null && !running
            ? ` · ${t("lavie.toolDuration", { seconds })}`
            : ""}
        </span>
        <ChevronDown aria-hidden="true" className="lavie-tool__chevron" />
      </summary>
      <div className="lavie-tool__body">
        {tool.purpose && (
          <p className="lavie-tool__purpose">
            <strong>{t("lavie.toolPurpose")}:</strong> {tool.purpose}
          </p>
        )}
        <p className="lavie-tool__label">{t("lavie.toolCode")}</p>
        <pre className="lavie-tool__code" tabIndex={0}>
          <code>{tool.code}</code>
        </pre>
        {!running && (
          <>
            <p className="lavie-tool__label">{t("lavie.toolStdout")}</p>
            {tool.stdout ? (
              <pre className="lavie-tool__output" tabIndex={0}>
                {tool.stdout}
              </pre>
            ) : (
              <p className="lavie-tool__empty">{t("lavie.toolNoOutput")}</p>
            )}
            {tool.stderr && (
              <>
                <p className="lavie-tool__label">{t("lavie.toolStderr")}</p>
                <pre
                  className="lavie-tool__output lavie-tool__output--error"
                  tabIndex={0}
                >
                  {tool.stderr}
                </pre>
              </>
            )}
            {tool.truncated && (
              <p className="lavie-tool__note">{t("lavie.toolTruncated")}</p>
            )}
            {tool.state === "cancelled" && (
              <p className="lavie-tool__note">{t("lavie.toolCancelled")}</p>
            )}
            {tool.submitFailed && (
              <p className="lavie-tool__note" data-kind="error">
                {t("lavie.toolSubmitFailed")}
              </p>
            )}
          </>
        )}
      </div>
    </details>
  );
}

export function LavieToolExecutions({
  live = false,
  tools,
}: {
  /** Rounds of the answer being written: their progress is announced. */
  live?: boolean;
  tools: readonly LavieToolView[];
}) {
  const { t } = useI18n();
  if (tools.length === 0) return null;
  const latest = tools[tools.length - 1];
  return (
    <div
      aria-label={t("lavie.toolsLabel")}
      className="lavie-tools"
      role="group"
    >
      {tools.map((tool) => (
        <ToolCard key={tool.key} tool={tool} />
      ))}
      {live && latest && (
        <p className="visually-hidden" role="status">
          {t(titles[latest.state])}
        </p>
      )}
    </div>
  );
}
