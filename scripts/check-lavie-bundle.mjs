import { gzipSync } from "node:zlib";
import { readdir, readFile, stat } from "node:fs/promises";
import { basename, resolve } from "node:path";
import { pathToFileURL } from "node:url";

/**
 * LAVIE-01B / ADR-0049 §5 bundle guard for the Lavie AI workspace.
 *
 * - The client entry chunk (`assets/index-*.js`) stays within the entry
 *   budget and its static closure contains no Lavie workspace, `marked` or
 *   KaTeX code.
 * - Opening Lavie adds at most `workspaceIncrementalGzipBytes`: the gzip size
 *   of the `LavieWorkspace-*` static closure minus everything already loaded
 *   by then (the entry closure and the Messages page closure, which also
 *   holds the shared `ChatCodeBlock`). KaTeX is not counted because it is
 *   only reached through `import()`.
 * - KaTeX lives in exactly one chunk of its own, outside the entry, the
 *   Messages page and the workspace static closures, and the workspace
 *   references it for its lazy `import()`.
 * - LAVIE-02B: `pdfjs-dist` (PDF text and scanned pages) and the OOXML
 *   reader (.docx/.xlsx) load only when a file is attached: neither is in
 *   the entry, the Messages page or the workspace static closures, the
 *   OOXML reader is one chunk of its own, and the workspace references it.
 * - LAVIE-03B: Lavie runs Mermaid only as the artifact sandbox runtime
 *   (`lavie-sandbox-runtime/mermaid.js`, executed inside the sandbox). The
 *   whiteboard's own lazy Mermaid chunks (Excalidraw) may exist, but none
 *   is in the entry, Messages, workspace or Artifacts panel static
 *   closures. The Word (`docx`) and spreadsheet (`write-excel-file`)
 *   writers are each one lazy chunk of their own, outside those closures,
 *   and the Artifacts panel is not part of the workspace closure. The
 *   sandbox page and its React and Mermaid runtimes are emitted.
 * - LAVIE-04B: the cited class PDF dialog, the class policy dialog, the
 *   share dialog and the shared content viewer are each one lazy chunk of
 *   their own, outside the entry, Messages and workspace static closures,
 *   and referenced by the closure that opens them (the workspace, or the
 *   Messages page for the viewer). The classroom DocumentViewer (and the
 *   pdfjs-dist it renders with) is never in those three closures either.
 * - LAVIE-05B: the 🎧 live voice dialog (WebRTC call, captions, its CSS)
 *   is one lazy chunk of its own, outside the entry, Messages and
 *   workspace static closures, and referenced by the workspace, which
 *   loads it only when "Thoại trực tiếp" is pressed.
 * - LAVIE-06B: the browser `run_python` round (`laviePythonTool`) and the
 *   AI picture lightbox are lazy chunks of their own, referenced by the
 *   workspace. The code sandbox runner (CodeSandboxController, its runner
 *   document and the Pyodide loader) is never in the entry, Messages or
 *   workspace static closures; the Python round reaches it statically.
 * - LAVIE-07B: the learning memory dialog, the mistake notebook and the
 *   "save to notebook" form are lazy chunks of their own, outside the
 *   entry, Messages and workspace static closures, and referenced by the
 *   workspace (the form by the chat inside it).
 *
 * Chunks are recognised by content signatures, not by hashed file names.
 */
export const LAVIE_BUNDLE_BUDGETS = Object.freeze({
  entryRawBytes: 768 * 1024,
  workspaceIncrementalGzipBytes: 90 * 1024,
});

export const KATEX_SIGNATURE = "KaTeX parse error";
export const MARKED_SIGNATURE =
  "marked(): input parameter is undefined or null";
export const LAVIE_SIGNATURE = "lavieMath";
/** A pdfjs-dist runtime message (`getDocument` without a worker port). */
export const PDFJS_SIGNATURE = "Setting up fake worker";
/**
 * `lavieOoxml` reads the workbook relationships part. The spreadsheet
 * writer also names it, so its chunk is not counted as the reader.
 */
export const OOXML_SIGNATURE = "xl/_rels/workbook.xml.rels";
/** Mermaid's own error text (`UnknownDiagramError`). */
export const MERMAID_SIGNATURE =
  "No diagram type detected matching given configuration";
/** A `docx` runtime message (VBA parts need the macros entry point). */
export const DOCX_SIGNATURE = "createMacros from docx/macros";
/** `write-excel-file` prefixes its errors with its own name. */
export const XLSX_WRITER_SIGNATURE = "[write-excel-file]";
/** The `<title>` of the code sandbox runner document (ADR-0043). */
export const CODE_RUNNER_SIGNATURE = "TutorHub code sandbox";
/** A class name only the classroom DocumentViewer renders (its zoom bar). */
export const DOCUMENT_VIEWER_SIGNATURE = "classroom-files-topbar__zoom";
/**
 * LAVIE-04B..07B dialogs that load only when opened: chunk name prefix,
 * label, and the static closure that must reference the lazy chunk.
 */
export const LAVIE_LAZY_DIALOGS = Object.freeze([
  ["LavieClassPdfDialog-", "the cited PDF dialog", "workspace"],
  ["LavieClassPolicyDialog-", "the class policy dialog", "workspace"],
  ["LavieShareDialog-", "the share dialog", "workspace"],
  ["LavieShareViewerDialog-", "the shared content viewer", "messages"],
  ["LavieVoiceModeDialog-", "the live voice dialog", "workspace"],
  ["laviePythonTool-", "the Python tool round", "workspace"],
  ["LavieImageLightbox-", "the AI picture lightbox", "workspace"],
  ["LavieMemoryDialog-", "the learning memory dialog", "workspace"],
  ["LavieMistakeNotebookDialog-", "the mistake notebook", "workspace"],
  ["LavieMistakeCaptureDialog-", "the save-to-notebook form", "workspace"],
]);
/** The sandbox policy, first in the head of `lavie-sandbox.html`. */
export const LAVIE_SANDBOX_CSP_PREFIX =
  "<head><meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; connect-src 'none';";

export async function scanLavieBundle(
  directory,
  budgets = LAVIE_BUNDLE_BUDGETS,
) {
  const assetsDirectory = resolve(directory, "assets");
  const assetNames = (await readdir(assetsDirectory)).filter((name) =>
    name.endsWith(".js"),
  );
  const indexHtml = await readFile(resolve(directory, "index.html"), "utf8");
  const entryMatch = indexHtml.match(
    /<script[^>]+src=["']([^"']*\/assets\/index-[^"']+\.js)["']/i,
  );
  const entryName = entryMatch ? basename(entryMatch[1]) : null;
  const single = (prefix) => {
    const matches = assetNames.filter((name) => name.startsWith(prefix));
    return matches.length === 1 ? matches[0] : null;
  };
  const workspaceName = single("LavieWorkspace-");
  const messagesName = single("ConversationsPage-");
  const issues = [];

  if (!entryName || !assetNames.includes(entryName)) {
    issues.push("client entry chunk is missing");
  }
  if (!workspaceName) {
    issues.push("exactly one lazy LavieWorkspace chunk is required");
  }
  if (!messagesName) {
    issues.push("exactly one ConversationsPage chunk is required");
  }
  if (issues.length > 0) return { issues };

  const sources = new Map();
  const source = async (name) => {
    if (!sources.has(name)) {
      sources.set(
        name,
        await readFile(resolve(assetsDirectory, name), "utf8").catch(() => ""),
      );
    }
    return sources.get(name);
  };
  const withSignature = async (signature) => {
    const names = [];
    for (const name of assetNames) {
      if ((await source(name)).includes(signature)) names.push(name);
    }
    return names;
  };

  const katexChunks = await withSignature(KATEX_SIGNATURE);
  const markedChunks = await withSignature(MARKED_SIGNATURE);
  const lavieChunks = await withSignature(LAVIE_SIGNATURE);
  const pdfjsChunks = await withSignature(PDFJS_SIGNATURE);
  const mermaidChunks = await withSignature(MERMAID_SIGNATURE);
  const docxChunks = await withSignature(DOCX_SIGNATURE);
  const xlsxWriterChunks = await withSignature(XLSX_WRITER_SIGNATURE);
  const ooxmlChunks = (await withSignature(OOXML_SIGNATURE)).filter(
    (name) => !xlsxWriterChunks.includes(name),
  );
  const panelName = single("LavieArtifactPanel-");
  if (katexChunks.length !== 1) {
    issues.push(
      `KaTeX must be in exactly one chunk (found ${katexChunks.length})`,
    );
  }
  if (markedChunks.length !== 1) {
    issues.push(
      `marked must be in exactly one chunk (found ${markedChunks.length})`,
    );
  }
  if (pdfjsChunks.length === 0) {
    // A pdfjs upgrade that drops the message must not pass silently.
    issues.push("pdfjs-dist signature not found in any chunk");
  }
  if (ooxmlChunks.length !== 1) {
    issues.push(
      `the OOXML reader must be in exactly one chunk (found ${ooxmlChunks.length})`,
    );
  }

  for (const [chunks, label] of [
    [docxChunks, "the docx writer"],
    [xlsxWriterChunks, "the spreadsheet writer"],
  ]) {
    if (chunks.length !== 1) {
      issues.push(
        `${label} must be in exactly one lazy chunk (found ${chunks.length})`,
      );
    }
  }
  if (!panelName) {
    issues.push("exactly one lazy LavieArtifactPanel chunk is required");
  }
  const viewerChunks = await withSignature(DOCUMENT_VIEWER_SIGNATURE);
  if (viewerChunks.length === 0) {
    // A viewer rewrite that drops the class name must not pass silently.
    issues.push("DocumentViewer signature not found in any chunk");
  }
  const lazyDialogs = [];
  for (const [prefix, label, owner] of LAVIE_LAZY_DIALOGS) {
    const name = single(prefix);
    if (name) lazyDialogs.push({ label, name, owner });
    else {
      issues.push(`exactly one lazy ${prefix.slice(0, -1)} chunk is required`);
    }
  }
  issues.push(...(await sandboxFileIssues(directory)));

  const entryClosure = await staticClosure(source, entryName);
  const messagesClosure = await staticClosure(source, messagesName);
  const workspaceClosure = await staticClosure(source, workspaceName);
  const panelClosure = panelName
    ? await staticClosure(source, panelName)
    : new Set();
  for (const name of mermaidChunks) {
    if (panelClosure.has(name)) {
      issues.push(`the Artifacts panel statically imports Mermaid (${name})`);
    }
  }
  for (const [chunks, label] of [
    [mermaidChunks, "Mermaid"],
    [docxChunks, "the docx writer"],
    [xlsxWriterChunks, "the spreadsheet writer"],
  ]) {
    for (const name of chunks) {
      if (workspaceClosure.has(name)) {
        issues.push(`Lavie workspace statically imports ${label} (${name})`);
      }
      if ([entryName, messagesName, workspaceName].includes(name)) {
        issues.push(`${label} is bundled into a page chunk (${name})`);
      }
    }
  }
  if (panelName && workspaceClosure.has(panelName)) {
    issues.push("Lavie workspace statically imports the Artifacts panel");
  }
  const pageClosures = [
    [entryClosure, "client entry"],
    [messagesClosure, "Messages page"],
    [workspaceClosure, "Lavie workspace"],
  ];
  for (const name of viewerChunks) {
    for (const [closure, where] of pageClosures) {
      if (closure.has(name)) {
        issues.push(`${where} statically imports the DocumentViewer (${name})`);
      }
    }
  }
  // LAVIE-06B: the code sandbox runner loads only for a Python round.
  const runnerChunks = await withSignature(CODE_RUNNER_SIGNATURE);
  if (runnerChunks.length === 0) {
    issues.push("the code sandbox runner signature was not found in any chunk");
  }
  for (const name of runnerChunks) {
    for (const [closure, where] of pageClosures) {
      if (closure.has(name)) {
        issues.push(
          `${where} statically imports the code sandbox runner (${name})`,
        );
      }
    }
  }
  const pythonTool = lazyDialogs.find(({ name }) =>
    name.startsWith("laviePythonTool-"),
  );
  if (pythonTool && runnerChunks.length > 0) {
    const toolClosure = await staticClosure(source, pythonTool.name);
    if (!runnerChunks.some((name) => toolClosure.has(name))) {
      issues.push(
        "the Python tool round does not reach the code sandbox runner",
      );
    }
  }
  for (const { label, name, owner } of lazyDialogs) {
    for (const [closure, where] of pageClosures) {
      if (closure.has(name)) {
        issues.push(`${where} statically imports ${label} (${name})`);
      }
    }
    const opener = owner === "messages" ? messagesClosure : workspaceClosure;
    let referenced = false;
    for (const chunk of opener) {
      if (chunk !== name && (await source(chunk)).includes(name)) {
        referenced = true;
      }
    }
    if (!referenced) {
      issues.push(
        `${owner === "messages" ? "Messages page" : "Lavie workspace"} does not reference the lazy chunk of ${label}`,
      );
    }
  }
  const katexName = katexChunks[0] ?? null;
  const ooxmlName = ooxmlChunks[0] ?? null;

  const forbiddenInEntry = [
    [workspaceName, "the Lavie workspace"],
    ...lavieChunks.map((name) => [name, "Lavie renderer code"]),
    ...markedChunks.map((name) => [name, "marked"]),
    ...katexChunks.map((name) => [name, "KaTeX"]),
    ...pdfjsChunks.map((name) => [name, "pdfjs-dist"]),
    ...ooxmlChunks.map((name) => [name, "the OOXML reader"]),
    ...mermaidChunks.map((name) => [name, "Mermaid"]),
    ...docxChunks.map((name) => [name, "the docx writer"]),
    ...xlsxWriterChunks.map((name) => [name, "the spreadsheet writer"]),
  ];
  for (const [name, label] of forbiddenInEntry) {
    if (entryClosure.has(name)) {
      issues.push(`client entry statically imports ${label} (${name})`);
    }
    if (messagesClosure.has(name)) {
      issues.push(`Messages page statically imports ${label} (${name})`);
    }
  }
  if (katexName && workspaceClosure.has(katexName)) {
    issues.push("Lavie workspace statically imports KaTeX");
  }
  for (const name of pdfjsChunks) {
    if (workspaceClosure.has(name)) {
      issues.push(`Lavie workspace statically imports pdfjs-dist (${name})`);
    }
  }
  if (ooxmlName && workspaceClosure.has(ooxmlName)) {
    issues.push("Lavie workspace statically imports the OOXML reader");
  }
  if (
    ooxmlName &&
    [entryName, messagesName, workspaceName].includes(ooxmlName)
  ) {
    issues.push("the OOXML reader is bundled into a page chunk");
  }
  if (ooxmlName) {
    let referenced = false;
    for (const name of workspaceClosure) {
      if ((await source(name)).includes(ooxmlName)) referenced = true;
    }
    if (!referenced) {
      issues.push("Lavie workspace does not reference the lazy OOXML chunk");
    }
  }
  if (katexName && (katexName === entryName || katexName === messagesName)) {
    issues.push("KaTeX is bundled into the entry or Messages page chunk");
  }
  if (katexName) {
    let referenced = false;
    for (const name of workspaceClosure) {
      if ((await source(name)).includes(katexName)) referenced = true;
    }
    if (!referenced) {
      issues.push("Lavie workspace does not reference the lazy KaTeX chunk");
    }
  }

  const entryRawBytes = (await stat(resolve(assetsDirectory, entryName))).size;
  enforceBudget(
    issues,
    "entry raw bytes",
    entryRawBytes,
    budgets.entryRawBytes,
  );

  const alreadyLoaded = new Set([...entryClosure, ...messagesClosure]);
  let workspaceIncrementalGzipBytes = 0;
  let workspaceIncrementalRawBytes = 0;
  const incrementalChunks = [];
  for (const name of workspaceClosure) {
    if (alreadyLoaded.has(name) || name === katexName) continue;
    const bytes = Buffer.from(await source(name), "utf8");
    workspaceIncrementalRawBytes += bytes.byteLength;
    workspaceIncrementalGzipBytes += gzipSync(bytes).byteLength;
    incrementalChunks.push(name);
  }
  enforceBudget(
    issues,
    "Lavie workspace incremental gzip bytes",
    workspaceIncrementalGzipBytes,
    budgets.workspaceIncrementalGzipBytes,
  );

  const katexGzipBytes = katexName
    ? gzipSync(Buffer.from(await source(katexName), "utf8")).byteLength
    : 0;

  return {
    codeRunnerChunks: runnerChunks.sort(),
    docxName: docxChunks[0] ?? null,
    documentViewerChunks: viewerChunks.sort(),
    entryName,
    entryRawBytes,
    incrementalChunks: incrementalChunks.sort(),
    issues,
    katexGzipBytes,
    katexName,
    lazyDialogChunks: lazyDialogs.map(({ name }) => name).sort(),
    mermaidChunks: mermaidChunks.sort(),
    ooxmlName,
    panelName,
    pdfjsChunks: pdfjsChunks.sort(),
    workspaceIncrementalGzipBytes,
    workspaceIncrementalRawBytes,
    workspaceName,
    xlsxWriterName: xlsxWriterChunks[0] ?? null,
  };
}

/** The sandbox shell and its runtime files, as `vite build` emits them. */
async function sandboxFileIssues(directory) {
  const issues = [];
  const read = (path) =>
    readFile(resolve(directory, path), "utf8").catch(() => null);
  const page = await read("lavie-sandbox.html");
  if (page === null) issues.push("lavie-sandbox.html is missing");
  else if (!page.includes(LAVIE_SANDBOX_CSP_PREFIX)) {
    issues.push("lavie-sandbox.html must start its head with the sandbox CSP");
  }
  const mermaid = await read("lavie-sandbox-runtime/mermaid.js");
  if (mermaid === null || !mermaid.includes(MERMAID_SIGNATURE)) {
    issues.push("the sandbox Mermaid runtime is missing");
  }
  const react = await read("lavie-sandbox-runtime/react.js");
  if (react === null || !react.includes('__lavieDefine("react-dom/client"')) {
    issues.push("the sandbox React runtime is missing");
  }
  return issues;
}

async function staticClosure(source, rootName) {
  const visited = new Set();
  const pending = [rootName];
  while (pending.length > 0) {
    const name = pending.pop();
    if (!name || visited.has(name)) continue;
    visited.add(name);
    for (const specifier of staticImportSpecifiers(await source(name))) {
      const dependency = basename(specifier.split("?")[0]);
      if (dependency.endsWith(".js") && !visited.has(dependency)) {
        pending.push(dependency);
      }
    }
  }
  return visited;
}

export function staticImportSpecifiers(source) {
  return [
    ...[...source.matchAll(/\bimport\s*["']([^"']+)["']/g)].map(
      (match) => match[1],
    ),
    ...[
      ...source.matchAll(
        /\b(?:import|export)\s*[^"'()]*?\bfrom\s*["']([^"']+)["']/g,
      ),
    ].map((match) => match[1]),
  ];
}

function enforceBudget(issues, label, actual, budget) {
  if (actual > budget) {
    issues.push(`${label} exceeds ${budget} bytes (${actual})`);
  }
}

const isMain =
  process.argv[1] &&
  pathToFileURL(resolve(process.argv[1])).href === import.meta.url;
if (isMain) {
  const bundleDirectory = resolve(process.cwd(), "apps", "web", "dist");
  try {
    if (!(await stat(bundleDirectory)).isDirectory()) {
      throw new Error("not a directory");
    }
  } catch {
    console.error(
      `Client bundle not found: ${bundleDirectory}. Run the web build first.`,
    );
    process.exit(1);
  }
  const result = await scanLavieBundle(bundleDirectory);
  if (result.issues.length > 0) {
    console.error(result.issues.join("\n"));
    process.exitCode = 1;
  } else {
    console.log(
      `Lavie bundle check passed (${JSON.stringify({
        entryRawBytes: result.entryRawBytes,
        workspaceIncrementalGzipBytes: result.workspaceIncrementalGzipBytes,
        workspaceIncrementalRawBytes: result.workspaceIncrementalRawBytes,
        katexGzipBytes: result.katexGzipBytes,
        incrementalChunks: result.incrementalChunks,
        ooxmlChunk: result.ooxmlName,
        pdfjsChunks: result.pdfjsChunks,
        artifactPanelChunk: result.panelName,
        docxChunk: result.docxName,
        spreadsheetChunk: result.xlsxWriterName,
        mermaidAssetChunks: result.mermaidChunks.length,
        documentViewerChunks: result.documentViewerChunks,
        lazyDialogChunks: result.lazyDialogChunks,
        codeRunnerChunks: result.codeRunnerChunks,
      })}).`,
    );
  }
}
