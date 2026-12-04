import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import {
  CODE_RUNNER_SIGNATURE,
  DOCUMENT_VIEWER_SIGNATURE,
  DOCX_SIGNATURE,
  KATEX_SIGNATURE,
  LAVIE_SANDBOX_CSP_PREFIX,
  LAVIE_SIGNATURE,
  MARKED_SIGNATURE,
  MERMAID_SIGNATURE,
  OOXML_SIGNATURE,
  PDFJS_SIGNATURE,
  XLSX_WRITER_SIGNATURE,
  scanLavieBundle,
} from "./check-lavie-bundle.mjs";

const katex = `const e="${KATEX_SIGNATURE}";export default e;`;
const marked = `const m="${MARKED_SIGNATURE}";export{m as marked};`;
const workspace = `import{marked}from"./marked-1.js";import"./react-1.js";const k=()=>import("./katex-1.js");const o=()=>import("./lavieOoxml-1.js");const p=()=>import("./laviePdfExtract-1.js");const t="${LAVIE_SIGNATURE}";const c=()=>import("./LavieClassPdfDialog-1.js");const q=()=>import("./LavieClassPolicyDialog-1.js");const s=()=>import("./LavieShareDialog-1.js");const l=()=>import("./LavieVoiceModeDialog-1.js");const y=()=>import("./laviePythonTool-1.js");const g=()=>import("./LavieImageLightbox-1.js");const m=()=>import("./LavieMemoryDialog-1.js");const n=()=>import("./LavieMistakeNotebookDialog-1.js");const w=()=>import("./LavieMistakeCaptureDialog-1.js");export{c,g,k,l,m,n,o,p,q,s,t,w,y};`;
const pdfjs = `const w="${PDFJS_SIGNATURE}.";export{w};`;
const ooxml = `const r="${OOXML_SIGNATURE}";export{r};`;
// LAVIE-03B: the Artifacts panel and its lazy writers.
const panel = `import"./react-1.js";const d=()=>import("./lavieExportDocx-1.js");const x=()=>import("./lavieExportXlsx-1.js");export default d;export{x};`;
const docxWriter = `const a="${DOCX_SIGNATURE}";export{a};`;
// The writer names the workbook relationships part too; it is not the reader.
const xlsxWriter = `const e="${XLSX_WRITER_SIGNATURE} When using",p="${OOXML_SIGNATURE}";export{e,p};`;
// LAVIE-04B: lazy dialogs and the classroom DocumentViewer.
const documentViewer = `import"./react-1.js";const z="${DOCUMENT_VIEWER_SIGNATURE}";export{z};`;
const pdfDialog =
  'import"./react-1.js";import"./DocumentViewer-1.js";export default 1;';
const lazyDialog = 'import"./react-1.js";export default 1;';
// LAVIE-06B: the Python round reaches the code sandbox runner statically.
const pythonTool = 'import"./sandboxRunner-1.js";export const r=1;';
const codeRunner = `const t="<title>${CODE_RUNNER_SIGNATURE}</title>";export{t};`;
const messages =
  'import"./react-1.js";import"./ChatCodeBlock-1.js";const w=()=>import("./LavieWorkspace-1.js");const v=()=>import("./LavieShareViewerDialog-1.js");';
const sandboxFiles = {
  "lavie-sandbox.html": `<!doctype html><html lang="vi">${LAVIE_SANDBOX_CSP_PREFIX} frame-src 'none';"></head><body></body></html>`,
  "lavie-sandbox-runtime/mermaid.js": `globalThis.m="${MERMAID_SIGNATURE}";`,
  "lavie-sandbox-runtime/react.js":
    '__lavieDefine("react-dom/client", function () {});',
};

async function fixture(files, rootFiles = {}) {
  const directory = await mkdtemp(join(tmpdir(), "tutorhub-lavie-bundle-"));
  const assets = join(directory, "assets");
  await mkdir(assets);
  await mkdir(join(directory, "lavie-sandbox-runtime"));
  for (const [name, source] of Object.entries({
    ...sandboxFiles,
    ...rootFiles,
  })) {
    if (source !== null) await writeFile(join(directory, name), source, "utf8");
  }
  await writeFile(
    join(directory, "index.html"),
    '<script type="module" src="/assets/index-app.js"></script>',
    "utf8",
  );
  const defaults = {
    "index-app.js":
      'import"./react-1.js";const p=()=>import("./ConversationsPage-1.js");',
    "react-1.js": "export const r=1;",
    "ConversationsPage-1.js": messages,
    "ChatCodeBlock-1.js": "export const c=1;",
    "LavieWorkspace-1.js": workspace,
    "marked-1.js": marked,
    "katex-1.js": katex,
    // LAVIE-02B: readers that load only when a file is attached.
    "laviePdfExtract-1.js": 'import"./pdfRuntime-1.js";export const x=1;',
    "pdfRuntime-1.js": pdfjs,
    "lavieOoxml-1.js": ooxml,
    "LavieArtifactPanel-1.js": panel,
    "lavieExportDocx-1.js": docxWriter,
    "lavieExportXlsx-1.js": xlsxWriter,
    "LavieClassPdfDialog-1.js": pdfDialog,
    "DocumentViewer-1.js": documentViewer,
    "LavieClassPolicyDialog-1.js": lazyDialog,
    "LavieShareDialog-1.js": lazyDialog,
    "LavieShareViewerDialog-1.js": lazyDialog,
    // LAVIE-05B: the live voice dialog.
    "LavieVoiceModeDialog-1.js": lazyDialog,
    // LAVIE-06B: the Python round, its runner and the picture lightbox.
    "laviePythonTool-1.js": pythonTool,
    "sandboxRunner-1.js": codeRunner,
    "LavieImageLightbox-1.js": lazyDialog,
    // LAVIE-07B: learning memory, mistake notebook and the capture form.
    "LavieMemoryDialog-1.js": lazyDialog,
    "LavieMistakeNotebookDialog-1.js": lazyDialog,
    "LavieMistakeCaptureDialog-1.js": lazyDialog,
  };
  for (const [name, source] of Object.entries({ ...defaults, ...files })) {
    if (source !== null) await writeFile(join(assets, name), source, "utf8");
  }
  return directory;
}

async function withFixture(files, check, budgets, rootFiles) {
  const directory = await fixture(files, rootFiles);
  try {
    await check(await scanLavieBundle(directory, budgets));
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

test("accepts a lazy Lavie workspace with its own KaTeX chunk", async () => {
  await withFixture({}, (result) => {
    assert.deepEqual(result.issues, []);
    assert.deepEqual(result.incrementalChunks, [
      "LavieWorkspace-1.js",
      "marked-1.js",
    ]);
    assert.equal(result.katexName, "katex-1.js");
    assert.equal(result.ooxmlName, "lavieOoxml-1.js");
    assert.deepEqual(result.pdfjsChunks, ["pdfRuntime-1.js"]);
    assert.ok(result.workspaceIncrementalGzipBytes > 0);
    assert.equal(result.panelName, "LavieArtifactPanel-1.js");
    assert.equal(result.docxName, "lavieExportDocx-1.js");
    assert.equal(result.xlsxWriterName, "lavieExportXlsx-1.js");
    assert.deepEqual(result.mermaidChunks, []);
    assert.deepEqual(result.documentViewerChunks, ["DocumentViewer-1.js"]);
    assert.deepEqual(result.lazyDialogChunks, [
      "LavieClassPdfDialog-1.js",
      "LavieClassPolicyDialog-1.js",
      "LavieImageLightbox-1.js",
      "LavieMemoryDialog-1.js",
      "LavieMistakeCaptureDialog-1.js",
      "LavieMistakeNotebookDialog-1.js",
      "LavieShareDialog-1.js",
      "LavieShareViewerDialog-1.js",
      "LavieVoiceModeDialog-1.js",
      "laviePythonTool-1.js",
    ]);
    assert.deepEqual(result.codeRunnerChunks, ["sandboxRunner-1.js"]);
  });
});

test("LAVIE-06B: the Python round and its sandbox runner stay lazy", async () => {
  // The workspace importing the round statically pulls the runner in.
  await withFixture(
    {
      "LavieWorkspace-1.js": workspace.replace(
        'const y=()=>import("./laviePythonTool-1.js");',
        'import"./laviePythonTool-1.js";',
      ),
    },
    (result) => {
      const issues = result.issues.join("\n");
      assert.match(
        issues,
        /Lavie workspace statically imports the Python tool round \(laviePythonTool-1\.js\)/,
      );
      assert.match(
        issues,
        /Lavie workspace statically imports the code sandbox runner \(sandboxRunner-1\.js\)/,
      );
    },
  );
  // A runner merged into the Messages page or the entry is refused too.
  await withFixture(
    {
      "ConversationsPage-1.js": messages.replace(
        'import"./react-1.js";',
        'import"./react-1.js";import"./sandboxRunner-1.js";',
      ),
    },
    (result) => {
      assert.match(
        result.issues.join("\n"),
        /Messages page statically imports the code sandbox runner/,
      );
    },
  );
  await withFixture(
    {
      "index-app.js":
        'import"./react-1.js";import"./sandboxRunner-1.js";const p=()=>import("./ConversationsPage-1.js");',
    },
    (result) => {
      assert.match(
        result.issues.join("\n"),
        /client entry statically imports the code sandbox runner/,
      );
    },
  );
  // The workspace must still load the round on demand.
  await withFixture(
    {
      "LavieWorkspace-1.js": workspace.replace(
        'const y=()=>import("./laviePythonTool-1.js");',
        "",
      ),
    },
    (result) => {
      assert.match(
        result.issues.join("\n"),
        /Lavie workspace does not reference the lazy chunk of the Python tool round/,
      );
    },
  );
  // A round that no longer reaches the runner, or a runner that is gone.
  await withFixture(
    { "laviePythonTool-1.js": "export const r=1;" },
    (result) => {
      assert.match(
        result.issues.join("\n"),
        /the Python tool round does not reach the code sandbox runner/,
      );
    },
  );
  await withFixture({ "sandboxRunner-1.js": "export const t=1;" }, (result) => {
    assert.match(
      result.issues.join("\n"),
      /the code sandbox runner signature was not found in any chunk/,
    );
  });
});

test("LAVIE-06B: the AI picture lightbox stays a lazy chunk of its own", async () => {
  await withFixture(
    {
      "LavieWorkspace-1.js": workspace.replace(
        'const g=()=>import("./LavieImageLightbox-1.js");',
        'import"./LavieImageLightbox-1.js";',
      ),
    },
    (result) => {
      assert.match(
        result.issues.join("\n"),
        /Lavie workspace statically imports the AI picture lightbox \(LavieImageLightbox-1\.js\)/,
      );
    },
  );
  await withFixture({ "LavieImageLightbox-1.js": null }, (result) => {
    assert.match(
      result.issues.join("\n"),
      /exactly one lazy LavieImageLightbox chunk is required/,
    );
  });
});

test("LAVIE-07B: the memory, notebook and capture dialogs stay lazy", async () => {
  for (const [binding, name, label] of [
    ["m", "LavieMemoryDialog", "the learning memory dialog"],
    ["n", "LavieMistakeNotebookDialog", "the mistake notebook"],
    ["w", "LavieMistakeCaptureDialog", "the save-to-notebook form"],
  ]) {
    await withFixture(
      {
        "LavieWorkspace-1.js": workspace.replace(
          `const ${binding}=()=>import("./${name}-1.js");`,
          `import"./${name}-1.js";`,
        ),
      },
      (result) => {
        assert.match(
          result.issues.join("\n"),
          new RegExp(
            `Lavie workspace statically imports ${label} \\(${name}-1\\.js\\)`,
          ),
        );
      },
    );
    await withFixture({ [`${name}-1.js`]: null }, (result) => {
      assert.match(
        result.issues.join("\n"),
        new RegExp(`exactly one lazy ${name} chunk is required`),
      );
    });
  }
});

test("LAVIE-05B: the live voice dialog stays a lazy chunk of its own", async () => {
  await withFixture(
    {
      "LavieWorkspace-1.js": workspace.replace(
        'const l=()=>import("./LavieVoiceModeDialog-1.js");',
        'import"./LavieVoiceModeDialog-1.js";',
      ),
    },
    (result) => {
      assert.match(
        result.issues.join("\n"),
        /Lavie workspace statically imports the live voice dialog \(LavieVoiceModeDialog-1\.js\)/,
      );
    },
  );
  await withFixture(
    {
      "index-app.js":
        'import"./react-1.js";import"./LavieVoiceModeDialog-1.js";const p=()=>import("./ConversationsPage-1.js");',
    },
    (result) => {
      assert.match(
        result.issues.join("\n"),
        /client entry statically imports the live voice dialog/,
      );
    },
  );
  await withFixture(
    {
      "LavieWorkspace-1.js": workspace.replace(
        'const l=()=>import("./LavieVoiceModeDialog-1.js");',
        "",
      ),
    },
    (result) => {
      assert.match(
        result.issues.join("\n"),
        /Lavie workspace does not reference the lazy chunk of the live voice dialog/,
      );
    },
  );
  await withFixture({ "LavieVoiceModeDialog-1.js": null }, (result) => {
    assert.match(
      result.issues.join("\n"),
      /exactly one lazy LavieVoiceModeDialog chunk is required/,
    );
  });
});

test("LAVIE-04B: the cited PDF viewer and the Lavie dialogs stay lazy", async () => {
  await withFixture(
    {
      "LavieWorkspace-1.js": workspace.replace(
        'const c=()=>import("./LavieClassPdfDialog-1.js");',
        'import"./LavieClassPdfDialog-1.js";',
      ),
    },
    (result) => {
      const issues = result.issues.join("\n");
      assert.match(
        issues,
        /Lavie workspace statically imports the cited PDF dialog \(LavieClassPdfDialog-1\.js\)/,
      );
      assert.match(
        issues,
        /Lavie workspace statically imports the DocumentViewer \(DocumentViewer-1\.js\)/,
      );
    },
  );
  await withFixture(
    {
      "ConversationsPage-1.js": messages.replace(
        'import"./react-1.js";',
        'import"./react-1.js";import"./DocumentViewer-1.js";',
      ),
    },
    (result) => {
      assert.match(
        result.issues.join("\n"),
        /Messages page statically imports the DocumentViewer/,
      );
    },
  );
  await withFixture(
    {
      "index-app.js": `import"./react-1.js";const z="${DOCUMENT_VIEWER_SIGNATURE}";const p=()=>import("./ConversationsPage-1.js");`,
    },
    (result) => {
      assert.match(
        result.issues.join("\n"),
        /client entry statically imports the DocumentViewer \(index-app\.js\)/,
      );
    },
  );
  await withFixture(
    {
      "ConversationsPage-1.js": messages.replace(
        'const v=()=>import("./LavieShareViewerDialog-1.js");',
        'import"./LavieShareViewerDialog-1.js";',
      ),
    },
    (result) => {
      assert.match(
        result.issues.join("\n"),
        /Messages page statically imports the shared content viewer/,
      );
    },
  );
  await withFixture(
    {
      "LavieWorkspace-1.js": workspace.replace(
        'const q=()=>import("./LavieClassPolicyDialog-1.js");',
        "",
      ),
      "ConversationsPage-1.js": messages.replace(
        'const v=()=>import("./LavieShareViewerDialog-1.js");',
        "",
      ),
    },
    (result) => {
      const issues = result.issues.join("\n");
      assert.match(
        issues,
        /Lavie workspace does not reference the lazy chunk of the class policy dialog/,
      );
      assert.match(
        issues,
        /Messages page does not reference the lazy chunk of the shared content viewer/,
      );
    },
  );
  await withFixture({ "LavieShareDialog-1.js": null }, (result) => {
    assert.match(
      result.issues.join("\n"),
      /exactly one lazy LavieShareDialog chunk is required/,
    );
  });
  await withFixture(
    { "DocumentViewer-1.js": 'import"./react-1.js";export const z=1;' },
    (result) => {
      assert.match(
        result.issues.join("\n"),
        /DocumentViewer signature not found in any chunk/,
      );
    },
  );
});

test("LAVIE-03B: Mermaid stays out of the Lavie closures", async () => {
  const mermaid = `const m="${MERMAID_SIGNATURE}";export{m};`;
  // The whiteboard's own lazy Mermaid chunk is allowed.
  await withFixture(
    {
      "LazyWhiteboardEngine-1.js": 'const m=()=>import("./mermaid-0.js");',
      "mermaid-0.js": mermaid,
    },
    (result) => {
      assert.deepEqual(result.issues, []);
      assert.deepEqual(result.mermaidChunks, ["mermaid-0.js"]);
    },
  );
  await withFixture(
    {
      "LavieWorkspace-1.js": workspace.replace(
        'import"./react-1.js";',
        'import"./react-1.js";import"./mermaid-1.js";',
      ),
      "mermaid-1.js": mermaid,
    },
    (result) => {
      assert.match(
        result.issues.join("\n"),
        /Lavie workspace statically imports Mermaid \(mermaid-1\.js\)/,
      );
    },
  );
  await withFixture(
    {
      "LavieArtifactPanel-1.js": `import"./mermaid-2.js";${panel}`,
      "mermaid-2.js": mermaid,
    },
    (result) => {
      assert.match(
        result.issues.join("\n"),
        /the Artifacts panel statically imports Mermaid \(mermaid-2\.js\)/,
      );
    },
  );
  await withFixture(
    {
      "index-app.js":
        'import"./react-1.js";import"./mermaid-3.js";const p=()=>import("./ConversationsPage-1.js");',
      "mermaid-3.js": mermaid,
    },
    (result) => {
      assert.match(
        result.issues.join("\n"),
        /client entry statically imports Mermaid \(mermaid-3\.js\)/,
      );
    },
  );
});

test("LAVIE-03B: docx and write-excel-file stay in lazy chunks of their own", async () => {
  await withFixture(
    {
      "LavieWorkspace-1.js": workspace.replace(
        'import"./react-1.js";',
        'import"./react-1.js";import"./lavieExportDocx-1.js";',
      ),
    },
    (result) => {
      assert.match(
        result.issues.join("\n"),
        /Lavie workspace statically imports the docx writer/,
      );
    },
  );
  await withFixture(
    {
      "ConversationsPage-1.js":
        'import"./react-1.js";import"./lavieExportXlsx-1.js";const w=()=>import("./LavieWorkspace-1.js");',
    },
    (result) => {
      assert.match(
        result.issues.join("\n"),
        /Messages page statically imports the spreadsheet writer/,
      );
    },
  );
  await withFixture(
    { "LavieArtifactPanel-1.js": `${panel}const z="${DOCX_SIGNATURE}";` },
    (result) => {
      assert.match(
        result.issues.join("\n"),
        /the docx writer must be in exactly one lazy chunk \(found 2\)/,
      );
    },
  );
  await withFixture(
    {
      "LavieWorkspace-1.js": workspace.replace(
        'import"./react-1.js";',
        'import"./react-1.js";import"./LavieArtifactPanel-1.js";',
      ),
    },
    (result) => {
      assert.match(
        result.issues.join("\n"),
        /Lavie workspace statically imports the Artifacts panel/,
      );
    },
  );
});

test("LAVIE-03B: requires the sandbox page and its runtime files", async () => {
  await withFixture(
    {},
    (result) => {
      const issues = result.issues.join("\n");
      assert.match(
        issues,
        /lavie-sandbox\.html must start its head with the sandbox CSP/,
      );
      assert.match(issues, /the sandbox Mermaid runtime is missing/);
      assert.match(issues, /the sandbox React runtime is missing/);
    },
    undefined,
    {
      "lavie-sandbox.html": "<!doctype html><html><head></head></html>",
      "lavie-sandbox-runtime/mermaid.js": null,
      "lavie-sandbox-runtime/react.js": "export {};",
    },
  );
});

test("rejects pdfjs-dist reachable from the workspace, the entry or Messages", async () => {
  await withFixture(
    {
      "LavieWorkspace-1.js": workspace.replace(
        'const p=()=>import("./laviePdfExtract-1.js");',
        'import"./laviePdfExtract-1.js";',
      ),
    },
    (result) => {
      assert.match(
        result.issues.join("\n"),
        /Lavie workspace statically imports pdfjs-dist \(pdfRuntime-1\.js\)/,
      );
    },
  );
  await withFixture(
    {
      "ConversationsPage-1.js":
        'import"./react-1.js";import"./pdfRuntime-1.js";const w=()=>import("./LavieWorkspace-1.js");',
    },
    (result) => {
      assert.match(
        result.issues.join("\n"),
        /Messages page statically imports pdfjs-dist/,
      );
    },
  );
});

test("keeps the OOXML reader in one lazy chunk referenced by the workspace", async () => {
  await withFixture(
    {
      "LavieWorkspace-1.js": workspace.replace(
        'const o=()=>import("./lavieOoxml-1.js");',
        'import"./lavieOoxml-1.js";',
      ),
    },
    (result) => {
      assert.match(
        result.issues.join("\n"),
        /Lavie workspace statically imports the OOXML reader/,
      );
    },
  );
  await withFixture(
    {
      "LavieWorkspace-1.js": workspace.replace(
        'const o=()=>import("./lavieOoxml-1.js");',
        "",
      ),
    },
    (result) => {
      assert.match(
        result.issues.join("\n"),
        /does not reference the lazy OOXML chunk/,
      );
    },
  );
  await withFixture(
    { "index-app.js": `import"./react-1.js";const r="${OOXML_SIGNATURE}";` },
    (result) => {
      const issues = result.issues.join("\n");
      assert.match(
        issues,
        /OOXML reader must be in exactly one chunk \(found 2\)/,
      );
      assert.match(issues, /client entry statically imports the OOXML reader/);
    },
  );
});

test("fails when the pdfjs-dist signature disappears", async () => {
  await withFixture({ "pdfRuntime-1.js": "export const w=1;" }, (result) => {
    assert.match(
      result.issues.join("\n"),
      /pdfjs-dist signature not found in any chunk/,
    );
  });
});

test("rejects an entry that statically imports the workspace", async () => {
  await withFixture(
    { "index-app.js": 'import"./react-1.js";import"./LavieWorkspace-1.js";' },
    (result) => {
      assert.match(
        result.issues.join("\n"),
        /client entry statically imports the Lavie workspace/,
      );
    },
  );
});

test("rejects KaTeX or marked reachable from the Messages page", async () => {
  await withFixture(
    {
      "ConversationsPage-1.js":
        'import"./react-1.js";import"./katex-1.js";import"./marked-1.js";',
    },
    (result) => {
      const issues = result.issues.join("\n");
      assert.match(issues, /Messages page statically imports KaTeX/);
      assert.match(issues, /Messages page statically imports marked/);
    },
  );
});

test("rejects KaTeX merged into the entry or a static workspace import", async () => {
  await withFixture(
    {
      "index-app.js": `import"./react-1.js";const e="${KATEX_SIGNATURE}";`,
      "katex-1.js": null,
    },
    (result) => {
      assert.match(
        result.issues.join("\n"),
        /client entry statically imports KaTeX/,
      );
    },
  );
  await withFixture(
    {
      "LavieWorkspace-1.js": `import"./katex-1.js";import"./marked-1.js";const t="${LAVIE_SIGNATURE}";`,
    },
    (result) => {
      assert.match(
        result.issues.join("\n"),
        /Lavie workspace statically imports KaTeX/,
      );
    },
  );
});

test("requires the workspace to reference the lazy KaTeX chunk", async () => {
  await withFixture(
    {
      "LavieWorkspace-1.js": `import"./marked-1.js";const t="${LAVIE_SIGNATURE}";`,
    },
    (result) => {
      assert.match(
        result.issues.join("\n"),
        /does not reference the lazy KaTeX chunk/,
      );
    },
  );
});

test("enforces the entry and workspace budgets", async () => {
  await withFixture(
    {},
    (result) => {
      const issues = result.issues.join("\n");
      assert.match(issues, /entry raw bytes exceeds 10 bytes/);
      assert.match(
        issues,
        /Lavie workspace incremental gzip bytes exceeds 10 bytes/,
      );
    },
    { entryRawBytes: 10, workspaceIncrementalGzipBytes: 10 },
  );
});

test("requires exactly one workspace chunk", async () => {
  await withFixture({ "LavieWorkspace-1.js": null }, (result) => {
    assert.deepEqual(result.issues, [
      "exactly one lazy LavieWorkspace chunk is required",
    ]);
  });
});
