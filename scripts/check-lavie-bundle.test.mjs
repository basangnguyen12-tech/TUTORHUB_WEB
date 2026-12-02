import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import {
  KATEX_SIGNATURE,
  LAVIE_SIGNATURE,
  MARKED_SIGNATURE,
  OOXML_SIGNATURE,
  PDFJS_SIGNATURE,
  scanLavieBundle,
} from "./check-lavie-bundle.mjs";

const katex = `const e="${KATEX_SIGNATURE}";export default e;`;
const marked = `const m="${MARKED_SIGNATURE}";export{m as marked};`;
const workspace = `import{marked}from"./marked-1.js";import"./react-1.js";const k=()=>import("./katex-1.js");const o=()=>import("./lavieOoxml-1.js");const p=()=>import("./laviePdfExtract-1.js");const t="${LAVIE_SIGNATURE}";export{k,o,p,t};`;
const pdfjs = `const w="${PDFJS_SIGNATURE}.";export{w};`;
const ooxml = `const r="${OOXML_SIGNATURE}";export{r};`;

async function fixture(files) {
  const directory = await mkdtemp(join(tmpdir(), "tutorhub-lavie-bundle-"));
  const assets = join(directory, "assets");
  await mkdir(assets);
  await writeFile(
    join(directory, "index.html"),
    '<script type="module" src="/assets/index-app.js"></script>',
    "utf8",
  );
  const defaults = {
    "index-app.js":
      'import"./react-1.js";const p=()=>import("./ConversationsPage-1.js");',
    "react-1.js": "export const r=1;",
    "ConversationsPage-1.js":
      'import"./react-1.js";import"./ChatCodeBlock-1.js";const w=()=>import("./LavieWorkspace-1.js");',
    "ChatCodeBlock-1.js": "export const c=1;",
    "LavieWorkspace-1.js": workspace,
    "marked-1.js": marked,
    "katex-1.js": katex,
    // LAVIE-02B: readers that load only when a file is attached.
    "laviePdfExtract-1.js": 'import"./pdfRuntime-1.js";export const x=1;',
    "pdfRuntime-1.js": pdfjs,
    "lavieOoxml-1.js": ooxml,
  };
  for (const [name, source] of Object.entries({ ...defaults, ...files })) {
    if (source !== null) await writeFile(join(assets, name), source, "utf8");
  }
  return directory;
}

async function withFixture(files, check, budgets) {
  const directory = await fixture(files);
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
  });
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
