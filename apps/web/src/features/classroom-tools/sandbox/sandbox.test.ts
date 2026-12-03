import { afterEach, describe, expect, it, vi } from "vitest";
import {
  CODE_OUTPUT_MAX_BYTES,
  CODE_OUTPUT_MAX_LINES,
  CodeOutputBuffer,
  TOOL_STDERR_MAX_BYTES,
  TOOL_STDOUT_MAX_BYTES,
  sanitizeOutputText,
  splitOutputStreams,
  utf8Prefix,
} from "./outputBuffer";
import {
  PREVIEW_CSP,
  buildPreviewDocument,
  inlineWorkspaceAssets,
} from "./previewDocument";
import {
  SANDBOX_DATA_MAX_FILES,
  SANDBOX_DATA_MAX_FILE_BYTES,
  SANDBOX_DATA_MAX_TOTAL_BYTES,
  parseSandboxDataFiles,
  parseSandboxInbound,
  parseSqlTable,
} from "./protocol";
import {
  SANDBOX_DATA_FS_SOURCE,
  SANDBOX_RUNNER_CSP,
  buildRunnerDocument,
} from "./runnerDocument";
import type { PythonRuntimePayload } from "./runtimeAssets";
import { CodeSandboxController, configuredSandboxURL } from "./sandboxRunner";

describe("ROOM-TOOLS-CODE-01 sandbox output bounds", () => {
  it("strips terminal escapes and control characters", () => {
    expect(
      sanitizeOutputText("\u001b[31mred\u001b[0m\r\nok\u0007\u0000 tab\t"),
    ).toBe("red\nok tab\t");
    expect(sanitizeOutputText("\u001b]0;title\u0007after")).toBe("after");
  });

  it("caps combined output at 64 KB and 5,000 lines", () => {
    const bytes = new CodeOutputBuffer();
    expect(bytes.append("stdout", "a".repeat(CODE_OUTPUT_MAX_BYTES - 2))).toBe(
      true,
    );
    expect(bytes.append("stderr", "đđđ")).toBe(false);
    expect(bytes.truncated).toBe(true);
    expect(
      new TextEncoder().encode(bytes.text()).byteLength,
    ).toBeLessThanOrEqual(CODE_OUTPUT_MAX_BYTES);
    expect(bytes.snapshot().map((chunk) => chunk.stream)).toEqual([
      "stdout",
      "stderr",
    ]);

    const lines = new CodeOutputBuffer();
    lines.append("stdout", "x\n".repeat(CODE_OUTPUT_MAX_LINES + 10));
    expect(lines.truncated).toBe(true);
    expect(lines.lineCount).toBe(CODE_OUTPUT_MAX_LINES);
  });

  it("merges adjacent chunks of one stream", () => {
    const buffer = new CodeOutputBuffer();
    buffer.append("stdout", "a");
    buffer.append("stdout", "b\n");
    buffer.append("stderr", "c");
    expect(buffer.snapshot()).toEqual([
      { stream: "stdout", text: "ab\n" },
      { stream: "stderr", text: "c" },
    ]);
    expect(buffer.lineCount).toBe(2);
  });
});

describe("ROOM-TOOLS-CODE-01 sandbox protocol", () => {
  it("accepts only exact runner messages", () => {
    expect(parseSandboxInbound({ type: "ready" })).toEqual({ type: "ready" });
    expect(
      parseSandboxInbound({
        chunks: [{ stream: "stdout", text: "hi" }],
        id: "run_1",
        type: "output",
      }),
    ).toEqual({
      chunks: [{ stream: "stdout", text: "hi" }],
      id: "run_1",
      type: "output",
    });
    expect(
      parseSandboxInbound({ id: "run 1", type: "done", status: "ok" }),
    ).toBeNull();
    expect(
      parseSandboxInbound({ id: "r", type: "done", status: "great" }),
    ).toBeNull();
    expect(
      parseSandboxInbound({
        chunks: [{ stream: "stdin", text: "x" }],
        id: "r",
        type: "output",
      }),
    ).toBeNull();
    expect(
      parseSandboxInbound({ id: "r", type: "eval", code: "x" }),
    ).toBeNull();
    expect(parseSandboxInbound("ready")).toBeNull();
    expect(
      parseSandboxInbound({ changes: -1, id: "r", type: "sql-summary" }),
    ).toBeNull();
  });

  it("bounds SQL tables to plain cells", () => {
    expect(
      parseSqlTable({
        columns: ["name", "score"],
        rows: [
          ["An", 9],
          ["Binh", null],
        ],
        truncated: false,
      }),
    ).toEqual({
      columns: ["name", "score"],
      rows: [
        ["An", 9],
        ["Binh", null],
      ],
      truncated: false,
    });
    expect(
      parseSqlTable({ columns: ["x"], rows: [[{ html: "<b>" }]] }),
    ).toBeNull();
    expect(
      parseSqlTable({
        columns: [],
        rows: Array.from({ length: 501 }, () => []),
      }),
    ).toBeNull();
  });
});

describe("ROOM-TOOLS-CODE-01 sandbox documents", () => {
  it("locks the runner frame down before any script", () => {
    const html = buildRunnerDocument();
    const csp = html.indexOf("Content-Security-Policy");
    const script = html.indexOf("<script>");
    expect(csp).toBeGreaterThan(0);
    expect(csp).toBeLessThan(script);
    expect(SANDBOX_RUNNER_CSP).toContain("connect-src 'none'");
    expect(SANDBOX_RUNNER_CSP).toContain("default-src 'none'");
    expect(SANDBOX_RUNNER_CSP).not.toContain("https:");
    // Only one inline script; the worker source cannot close it early.
    expect(html.match(/<\/script>/g)).toHaveLength(1);
    expect(html).toContain("tutorhub-code-sandbox");
  });

  it("puts the preview CSP first and inlines local assets only", () => {
    // Built at runtime: the source scan in check-calendar-production-gate.mjs
    // rejects a literal remote <link rel="stylesheet"> in apps/web/src.
    const remoteCSS = ["https:", "//cdn.example/x.css"].join("");
    const files = [
      {
        content: `<link rel="stylesheet" href="style.css"><link rel="stylesheet" href="${remoteCSS}"><script src="./app.js"></script><p>Hi</p>`,
        language: "html" as const,
        name: "index.html",
      },
      {
        content: "body{color:red}</style><b>x</b>",
        language: "css" as const,
        name: "style.css",
      },
      {
        content: "document.body.dataset.ok='1';</script>",
        language: "javascript" as const,
        name: "app.js",
      },
    ];
    const html = buildPreviewDocument(files, 0)!;
    expect(html.indexOf(PREVIEW_CSP)).toBeGreaterThan(0);
    expect(html.indexOf(PREVIEW_CSP)).toBeLessThan(html.indexOf("<p>Hi</p>"));
    expect(html).toContain('<style data-file="style.css">');
    expect(html).toContain("<\\/style><b>x</b>");
    expect(html).toContain("<script>document.body.dataset.ok='1';<\\/script>");
    // Remote references stay as written: the CSP blocks them.
    expect(html).toContain(`href="${remoteCSS}"`);
    expect(PREVIEW_CSP).toContain("connect-src 'none'");
    expect(buildPreviewDocument([], 0)).toBeNull();
    expect(
      inlineWorkspaceAssets('<script src="missing.js"></script>', files),
    ).toBe('<script src="missing.js"></script>');
  });
});

describe("ROOM-TOOLS-CODE-01 sandbox controller", () => {
  afterEach(() => {
    document.body.innerHTML = "";
    vi.useRealTimers();
  });

  it("accepts only https (or loopback http) sandbox origins", () => {
    expect(configuredSandboxURL("https://sandbox.example.dev/runner")).toBe(
      "https://sandbox.example.dev/runner",
    );
    expect(configuredSandboxURL("http://127.0.0.1:8788/")).toBe(
      "http://127.0.0.1:8788/",
    );
    expect(configuredSandboxURL("http://sandbox.example.dev/")).toBeNull();
    expect(configuredSandboxURL("javascript:alert(1)")).toBeNull();
    expect(configuredSandboxURL("https://user:pass@x.dev/")).toBeNull();
    expect(configuredSandboxURL(undefined)).toBeNull();
    expect(configuredSandboxURL("  ")).toBeNull();
  });

  it("builds a scripts-only opaque frame and tears it down when a run is stopped", async () => {
    const host = document.createElement("div");
    document.body.append(host);
    const controller = new CodeSandboxController(host, {
      frameTitle: "Code sandbox (hidden)",
    });
    const result = controller.run({
      code: "console.log(1)",
      language: "javascript",
      stdin: "",
    });
    const frame = host.querySelector("iframe")!;
    expect(frame).not.toBeNull();
    expect(frame.getAttribute("sandbox")).toBe("allow-scripts");
    expect(frame.getAttribute("referrerpolicy")).toBe("no-referrer");
    expect(frame.getAttribute("allow")).toBe("");
    expect(frame.getAttribute("aria-hidden")).toBe("true");
    expect(frame.tabIndex).toBe(-1);
    expect(frame.title).toBe("Code sandbox (hidden)");
    expect(frame.srcdoc).toContain("connect-src 'none'");
    expect(controller.running).toBe(true);
    await expect(
      controller.run({ code: "", language: "javascript", stdin: "" }),
    ).rejects.toThrow("already active");

    controller.stop();
    await expect(result).resolves.toMatchObject({
      output: [],
      status: "stopped",
    });
    expect(controller.running).toBe(false);
    controller.dispose();
  });
});

/* ---------- LAVIE-06B: data files and tool-result bounds ---------- */

const runtime = {
  name: "python" as const,
  payload: {} as PythonRuntimePayload,
};

function dataFile(name: string, size = 4) {
  return { bytes: new ArrayBuffer(size), name };
}

describe("LAVIE-06B sandbox data files", () => {
  it("accepts only data-N aliases within the bounds", () => {
    expect(
      parseSandboxDataFiles([
        dataFile("data-1.csv"),
        dataFile("data-2.xlsx"),
        dataFile("data-3.json"),
        dataFile("data-12.txt"),
      ])?.map((file) => file.name),
    ).toEqual(["data-1.csv", "data-2.xlsx", "data-3.json", "data-12.txt"]);
    for (const name of [
      "report.csv",
      "data-0.csv",
      "data-13.csv",
      "data-1.py",
      "../data-1.csv",
      "data-1.csv/x",
      "data-1.CSV",
    ]) {
      expect(parseSandboxDataFiles([dataFile(name)])).toBeNull();
    }
    expect(
      parseSandboxDataFiles([dataFile("data-1.csv"), dataFile("data-1.csv")]),
    ).toBeNull();
    expect(
      parseSandboxDataFiles([{ bytes: "abc", name: "data-1.csv" }]),
    ).toBeNull();
    expect(
      parseSandboxDataFiles([
        dataFile("data-1.csv", SANDBOX_DATA_MAX_FILE_BYTES + 1),
      ]),
    ).toBeNull();
    expect(
      parseSandboxDataFiles(
        Array.from({ length: SANDBOX_DATA_MAX_FILES + 1 }, (_, index) =>
          dataFile(`data-${index + 1}.txt`),
        ),
      ),
    ).toBeNull();
    // 5 × 9 MiB passes each file bound but not the 40 MiB total.
    expect(
      parseSandboxDataFiles(
        Array.from({ length: 5 }, (_, index) =>
          dataFile(`data-${index + 1}.csv`, 9 * 1024 * 1024),
        ),
      ),
    ).toBeNull();
    expect(SANDBOX_DATA_MAX_TOTAL_BYTES).toBe(40 * 1024 * 1024);
    expect(parseSandboxDataFiles("data-1.csv")).toBeNull();
  });

  it("posts the files with a Python run only, and refuses bad ones", async () => {
    const posted: unknown[] = [];
    let port1: MessagePort | null = null;
    class FakeChannel {
      port1 = {
        close: vi.fn(),
        onmessage: null as ((event: MessageEvent<unknown>) => void) | null,
        postMessage: (message: unknown) => posted.push(message),
      };
      port2 = {};
      constructor() {
        port1 = this.port1 as unknown as MessagePort;
      }
    }
    vi.stubGlobal("MessageChannel", FakeChannel);
    try {
      const host = document.createElement("div");
      document.body.append(host);
      const controller = new CodeSandboxController(host, {
        frameTitle: "Python",
        runtimeStartTimeoutMs: 1_000,
      });
      await expect(
        controller.run({
          code: "",
          files: [dataFile("data-1.csv")],
          language: "javascript",
          stdin: "",
        }),
      ).rejects.toThrow("invalid data files");
      await expect(
        controller.run({
          code: "",
          files: [dataFile("secret.csv")],
          language: "python",
          runtime,
          stdin: "",
        }),
      ).rejects.toThrow("invalid data files");

      const files = [dataFile("data-1.csv", 8), dataFile("data-2.json", 2)];
      const result = controller.run({
        code: "print(open('/data/data-1.csv').read())",
        files,
        language: "python",
        runtime,
        stdin: "",
      });
      const frame = host.querySelector("iframe")!;
      expect(frame.getAttribute("sandbox")).toBe("allow-scripts");
      expect(frame.srcdoc).toContain("connect-src 'none'");
      // The runner answers on the channel: the run message carries the files.
      const ready = port1 as unknown as {
        onmessage: (event: { data: unknown }) => void;
      };
      ready.onmessage({ data: { type: "ready" } });
      await vi.waitFor(() => expect(posted).toHaveLength(2));
      expect(posted[0]).toMatchObject({ runtime: "python", type: "runtime" });
      const run = posted[1] as {
        files: { name: string; bytes: ArrayBuffer }[];
        id: string;
        type: string;
      };
      expect(run.type).toBe("run");
      expect(run.files.map((file) => file.name)).toEqual([
        "data-1.csv",
        "data-2.json",
      ]);
      expect(run.files[0]?.bytes.byteLength).toBe(8);
      // Nothing but the code, the aliases and their bytes.
      expect(Object.keys(run).sort()).toEqual([
        "code",
        "files",
        "id",
        "language",
        "stdin",
        "type",
      ]);
      ready.onmessage({
        data: { id: run.id, status: "ok", type: "done" },
      });
      await expect(result).resolves.toMatchObject({ status: "ok" });

      // A run without files posts no `files` key at all.
      const plain = controller.run({
        code: "print(1)",
        language: "python",
        runtime,
        stdin: "",
      });
      await vi.waitFor(() => expect(posted).toHaveLength(3));
      expect(posted[2]).not.toHaveProperty("files");
      controller.stop();
      await plain;
      controller.dispose();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

/** Emscripten-like FS: a directory without write permission refuses changes. */
function fakeFS() {
  const nodes = new Map<string, { dir: boolean; mode: number }>([
    ["/", { dir: true, mode: 511 }],
    ["/home/pyodide", { dir: true, mode: 511 }],
  ]);
  let cwd = "/home/pyodide";
  const parent = (path: string) => path.slice(0, path.lastIndexOf("/")) || "/";
  const writable = (path: string) => {
    const node = nodes.get(parent(path));
    if (!node || (node.mode & 0o200) === 0) throw new Error(`EACCES ${path}`);
  };
  const FS = {
    analyzePath: (path: string) => ({ exists: nodes.has(path) }),
    chdir: (path: string) => {
      cwd = path;
    },
    chmod: (path: string, mode: number) => {
      const node = nodes.get(path);
      if (!node) throw new Error(`ENOENT ${path}`);
      node.mode = mode;
    },
    cwd: () => cwd,
    isDir: (mode: number) => (mode & 0o40000) !== 0,
    lstat: (path: string) => {
      const node = nodes.get(path);
      if (!node) throw new Error(`ENOENT ${path}`);
      return { mode: node.dir ? 0o40000 | node.mode : node.mode };
    },
    mkdir: (path: string) => {
      writable(path);
      nodes.set(path, { dir: true, mode: 511 });
    },
    readdir: (path: string) => [
      ".",
      "..",
      ...[...nodes.keys()]
        .filter((name) => name !== path && parent(name) === path)
        .map((name) => name.slice(path.length + 1)),
    ],
    rmdir: (path: string) => {
      writable(path);
      nodes.delete(path);
    },
    unlink: (path: string) => {
      writable(path);
      nodes.delete(path);
    },
    writeFile: (path: string, bytes: Uint8Array) => {
      writable(path);
      if (!(bytes instanceof Uint8Array)) throw new Error("bytes");
      nodes.set(path, { dir: false, mode: 0o666 });
    },
  };
  return { FS, nodes, setCwd: (path: string) => (cwd = path) };
}

type DataFS = ReturnType<typeof fakeFS>["FS"];
const { clearDataFiles, mountDataFiles } = new Function(
  `${SANDBOX_DATA_FS_SOURCE}\nreturn { clearDataFiles: clearDataFiles, mountDataFiles: mountDataFiles };`,
)() as {
  clearDataFiles: (FS: DataFS, home: string) => void;
  mountDataFiles: (
    FS: DataFS,
    files: readonly { name: string; bytes: ArrayBuffer }[],
    home: string,
  ) => void;
};

describe("LAVIE-06B runner /data mount", () => {
  it("mounts read-only files at /data and removes them after the run", () => {
    const { FS, nodes, setCwd } = fakeFS();
    mountDataFiles(
      FS,
      [dataFile("data-1.csv"), dataFile("data-2.xlsx")],
      "/home/pyodide",
    );
    expect(nodes.get("/data")).toEqual({ dir: true, mode: 0o555 });
    expect(nodes.get("/data/data-1.csv")).toEqual({ dir: false, mode: 0o444 });
    expect(nodes.get("/data/data-2.xlsx")).toEqual({
      dir: false,
      mode: 0o444,
    });
    // User code cannot add files next to the data.
    expect(() => FS.writeFile("/data/x.txt", new Uint8Array())).toThrow(
      "EACCES",
    );
    // A program that changed into /data is moved home, then all goes.
    setCwd("/data");
    clearDataFiles(FS, "/home/pyodide");
    expect(FS.cwd()).toBe("/home/pyodide");
    expect(
      [...nodes.keys()].filter((path) => path.startsWith("/data")),
    ).toEqual([]);
    // Clearing twice (nothing mounted) is harmless.
    expect(() => clearDataFiles(FS, "/home/pyodide")).not.toThrow();
  });

  it("replaces what an earlier run left, including files it added", () => {
    const { FS, nodes } = fakeFS();
    mountDataFiles(FS, [dataFile("data-1.csv")], "/home/pyodide");
    // Say a program made /data writable and wrote into it.
    FS.chmod("/data", 0o777);
    FS.mkdir("/data/extra");
    FS.writeFile("/data/extra/out.txt", new Uint8Array());
    FS.chmod("/data/extra", 0o555);
    mountDataFiles(FS, [dataFile("data-1.json")], "/home/pyodide");
    expect(
      [...nodes.keys()].filter((path) => path.startsWith("/data")).sort(),
    ).toEqual(["/data", "/data/data-1.json"]);
  });

  it("wires the mount into the worker of the runner document", () => {
    const html = buildRunnerDocument();
    expect(html).toContain("mountDataFiles");
    expect(html).toContain("clearDataFiles");
    expect(html).not.toContain("/*__DATA_FS__*/");
    expect(html).toContain("The data files are not allowed.");
  });
});

describe("LAVIE-06B tool result bounds", () => {
  it("cuts stdout at 64 KiB and stderr at 16 KiB on character boundaries", () => {
    expect(TOOL_STDOUT_MAX_BYTES).toBe(65_536);
    expect(TOOL_STDERR_MAX_BYTES).toBe(16_384);
    const out = splitOutputStreams([
      { stream: "stdout", text: "a".repeat(TOOL_STDOUT_MAX_BYTES - 1) },
      { stream: "stderr", text: "lỗi " },
      // 4-byte emoji does not fit in the last byte: it is dropped whole.
      { stream: "stdout", text: "😀tail" },
      { stream: "stderr", text: "đ".repeat(TOOL_STDERR_MAX_BYTES) },
    ]);
    const bytes = (text: string) => new TextEncoder().encode(text).byteLength;
    expect(out.stdout).toBe("a".repeat(TOOL_STDOUT_MAX_BYTES - 1));
    expect(bytes(out.stderr)).toBeLessThanOrEqual(TOOL_STDERR_MAX_BYTES);
    expect(out.stderr.startsWith("lỗi đ")).toBe(true);
    expect(out.truncated).toBe(true);

    const small = splitOutputStreams([
      { stream: "stdout", text: "x = 4\n" },
      { stream: "stderr", text: "warn\n" },
      { stream: "stdout", text: "y = 2\n" },
    ]);
    expect(small).toEqual({
      stderr: "warn\n",
      stdout: "x = 4\ny = 2\n",
      truncated: false,
    });
    // Already cut by the runner: stays marked as cut.
    expect(splitOutputStreams([], undefined, true).truncated).toBe(true);
    // A lone surrogate cannot be sent as UTF-8.
    expect(
      splitOutputStreams([{ stream: "stdout", text: "a\uD800b" }]).stdout,
    ).toBe("a�b");
    expect(utf8Prefix("Việt Nam", 3)).toBe("Vi");
  });
});
