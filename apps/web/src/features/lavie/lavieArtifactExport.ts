import type { LavieArtifactType } from "@tutorhub/api-client";
import type { Tokens } from "marked";
import { isTabularLanguage, sourceExtension } from "./lavieArtifactModel";
import { lexLavieMarkdown } from "./lavieMarkdownSyntax";
import { quizAnswerText, type LavieQuiz } from "./lavieQuiz";
import { LAVIE_ATTRIBUTION } from "./lavieSandboxDocument";

/**
 * LAVIE-03B exports. Every file is named `<key>-v<version>.<ext>` and says
 * "Tạo bởi Lavie AI": a comment or footer in text files, a footer band in
 * images, the page footer in PDF / DOCX and a final row in spreadsheets.
 */
export { LAVIE_ATTRIBUTION };

export type LavieExportFormat =
  "source" | "svg" | "png" | "pdf" | "docx" | "xlsx" | "md";

export interface LavieExportOption {
  readonly format: LavieExportFormat;
  readonly extension: string;
  /** Needs the live preview frame (PNG, Mermaid SVG). */
  readonly needsFrame: boolean;
}

export interface LavieExportContext {
  readonly type: LavieArtifactType;
  readonly language?: string;
  readonly source: string;
  /** The last SQL run returned at least one table. */
  readonly hasSqlResult?: boolean;
}

export function lavieExportOptions(
  context: LavieExportContext,
): LavieExportOption[] {
  const { type, language } = context;
  const option = (
    format: LavieExportFormat,
    extension: string,
    needsFrame = false,
  ): LavieExportOption => ({ format, extension, needsFrame });
  const source = option("source", sourceExtension(type, language));
  switch (type) {
    case "html":
      return [source, option("png", "png", true), option("pdf", "pdf", true)];
    case "react":
      return [source, option("png", "png", true)];
    case "svg":
      return [source, option("png", "png", true)];
    case "mermaid":
      return [source, option("svg", "svg", true), option("png", "png", true)];
    case "markdown":
      return [
        source,
        option("pdf", "pdf"),
        option("docx", "docx"),
        ...(firstMarkdownTable(context.source) ? [option("xlsx", "xlsx")] : []),
      ];
    case "quiz":
      return [option("md", "md"), option("pdf", "pdf"), option("docx", "docx")];
    case "code":
      return [
        source,
        ...(isTabularLanguage(language) || context.hasSqlResult
          ? [option("xlsx", "xlsx")]
          : []),
      ];
  }
}

/* ---------- Text files ---------- */

const hashComment = new Set(["py", "sh", "r", "rb", "yaml"]);
const slashComment = new Set([
  "c",
  "cpp",
  "cs",
  "go",
  "java",
  "js",
  "jsx",
  "kt",
  "php",
  "rs",
  "swift",
  "ts",
  "tsx",
]);

function htmlWithFooter(source: string) {
  const footer = `<footer data-lavie-attribution style="margin:24px 0 0;padding:8px 0;border-top:1px solid #ddd;font:12px system-ui,sans-serif;color:#555">${LAVIE_ATTRIBUTION}</footer>`;
  const close = source.toLowerCase().lastIndexOf("</body>");
  const body =
    close >= 0
      ? `${source.slice(0, close)}${footer}\n${source.slice(close)}`
      : `${source}\n${footer}\n`;
  return `<!-- ${LAVIE_ATTRIBUTION} -->\n${body}`;
}

function svgWithComment(source: string) {
  const declaration = /^\s*<\?xml[^>]*\?>/i.exec(source);
  if (!declaration)
    return `<!-- ${LAVIE_ATTRIBUTION} -->\n${source.trimStart()}`;
  const end = declaration.index + declaration[0].length;
  return `${source.slice(0, end)}\n<!-- ${LAVIE_ATTRIBUTION} -->${source.slice(end)}`;
}

/** The artifact's own source with the attribution in its own syntax. */
export function sourceWithAttribution(
  type: LavieArtifactType,
  source: string,
  language?: string,
): string {
  const extension = sourceExtension(type, language);
  switch (extension) {
    case "html":
      return htmlWithFooter(source);
    case "svg":
    case "xml":
      return svgWithComment(source);
    case "md":
      return `${source.trimEnd()}\n\n---\n\n*${LAVIE_ATTRIBUTION}*\n`;
    case "mmd":
      return `%% ${LAVIE_ATTRIBUTION}\n${source}`;
    case "sql":
      return `-- ${LAVIE_ATTRIBUTION}\n${source}`;
    case "css":
      return `/* ${LAVIE_ATTRIBUTION} */\n${source}`;
    case "tex":
      return `% ${LAVIE_ATTRIBUTION}\n${source}`;
    case "csv":
      return `${source.trimEnd()}\n"${LAVIE_ATTRIBUTION}"\n`;
    case "tsv":
      return `${source.trimEnd()}\n${LAVIE_ATTRIBUTION}\n`;
    // JSON has no comments; the file stays valid data.
    case "json":
      return source;
    default:
      if (hashComment.has(extension))
        return `# ${LAVIE_ATTRIBUTION}\n${source}`;
      if (slashComment.has(extension))
        return `// ${LAVIE_ATTRIBUTION}\n${source}`;
      return `${source.trimEnd()}\n\n${LAVIE_ATTRIBUTION}\n`;
  }
}

const mimeTypes: Readonly<Record<string, string>> = {
  csv: "text/csv",
  html: "text/html",
  json: "application/json",
  md: "text/markdown",
  svg: "image/svg+xml",
  tsv: "text/tab-separated-values",
};

export function textBlob(extension: string, text: string) {
  return new Blob([text], {
    type: `${mimeTypes[extension] ?? "text/plain"};charset=utf-8`,
  });
}

/** Saves a blob through a temporary `<a download>` (no navigation). */
export function downloadLavieBlob(name: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  anchor.rel = "noopener";
  anchor.hidden = true;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
}

/* ---------- Quiz as Markdown ---------- */

export function quizToMarkdown(quiz: LavieQuiz): string {
  const lines = [`# ${quiz.title}`, ""];
  if (quiz.description.trim()) lines.push(quiz.description.trim(), "");
  quiz.questions.forEach((question, index) => {
    lines.push(`**${index + 1}. ${question.prompt}**`, "");
    for (const option of question.options) lines.push(`- ${option.text}`);
    if (question.options.length) lines.push("");
    lines.push(`*Đáp án:* ${quizAnswerText(question)}`, "");
    if (question.explanation.trim())
      lines.push(`*Giải thích:* ${question.explanation.trim()}`, "");
  });
  lines.push("---", "", `*${LAVIE_ATTRIBUTION}*`, "");
  return lines.join("\n");
}

/* ---------- Tables (spreadsheet export) ---------- */

export interface LavieTable {
  readonly columns: readonly string[];
  readonly rows: readonly (readonly (string | number | null)[])[];
}

/** The first Markdown table of a document, as plain text cells. */
export function firstMarkdownTable(markdown: string): LavieTable | null {
  let table: Tokens.Table | null;
  try {
    table =
      (lexLavieMarkdown(markdown).find((token) => token.type === "table") as
        Tokens.Table | undefined) ?? null;
  } catch {
    return null;
  }
  if (!table) return null;
  return {
    columns: table.header.map((cell) => cell.text),
    rows: table.rows.map((row) => row.map((cell) => cell.text)),
  };
}

/** RFC 4180-style parsing of a CSV / TSV artifact. */
export function parseDelimited(
  text: string,
  delimiter: "," | "\t",
): LavieTable {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quoted) {
      if (char === '"' && text[index + 1] === '"') {
        cell += '"';
        index += 1;
      } else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"' && cell === "") quoted = true;
    else if (char === delimiter) {
      row.push(cell);
      cell = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[index + 1] === "\n") index += 1;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += char;
  }
  if (cell !== "" || row.length) {
    row.push(cell);
    rows.push(row);
  }
  const kept = rows.filter((cells) => cells.some((value) => value.trim()));
  const [header = [], ...body] = kept;
  return { columns: header, rows: body };
}
