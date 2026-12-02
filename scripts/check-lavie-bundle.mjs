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

  const entryClosure = await staticClosure(source, entryName);
  const messagesClosure = await staticClosure(source, messagesName);
  const workspaceClosure = await staticClosure(source, workspaceName);
  const katexName = katexChunks[0] ?? null;

  const forbiddenInEntry = [
    [workspaceName, "the Lavie workspace"],
    ...lavieChunks.map((name) => [name, "Lavie renderer code"]),
    ...markedChunks.map((name) => [name, "marked"]),
    ...katexChunks.map((name) => [name, "KaTeX"]),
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
    entryName,
    entryRawBytes,
    incrementalChunks: incrementalChunks.sort(),
    issues,
    katexGzipBytes,
    katexName,
    workspaceIncrementalGzipBytes,
    workspaceIncrementalRawBytes,
    workspaceName,
  };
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
      })}).`,
    );
  }
}
