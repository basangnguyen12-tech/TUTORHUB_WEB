import { describe, expect, it } from "vitest";
import { parseLavieFrameMessage } from "./lavieArtifactSandbox";
import {
  buildLavieSandboxDocument,
  LAVIE_SANDBOX_CSP,
  wrapLavieCommonJsModules,
} from "./lavieSandboxDocument";

describe("sandbox shell document", () => {
  const html = buildLavieSandboxDocument();
  const document = new DOMParser().parseFromString(html, "text/html");

  it("puts the exact CSP first in the head", () => {
    expect(LAVIE_SANDBOX_CSP).toBe(
      "default-src 'none'; connect-src 'none'; form-action 'none'; base-uri 'none'; frame-src 'none'; object-src 'none'; img-src data: blob:; media-src data: blob:; style-src 'unsafe-inline'; font-src data:; script-src 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval' blob:;",
    );
    const first = document.head.firstElementChild;
    expect(first?.tagName).toBe("META");
    expect(first?.getAttribute("http-equiv")).toBe("Content-Security-Policy");
    expect(first?.getAttribute("content")).toBe(LAVIE_SANDBOX_CSP);
    expect(
      document.querySelector('meta[name="referrer"]')?.getAttribute("content"),
    ).toBe("no-referrer");
  });

  it("loads nothing from the network and talks only through a port", () => {
    expect(document.querySelectorAll("script[src], link[href]")).toHaveLength(
      0,
    );
    const script = document.querySelector("script")?.textContent ?? "";
    expect(script).not.toMatch(
      /\bfetch\s*\(|XMLHttpRequest|WebSocket|sendBeacon/,
    );
    // The connect message must come from the parent, with a port.
    expect(script).toContain("event.source !== window.parent");
    expect(script).toContain("event.ports && event.ports[0]");
    // Liveness probe used by the parent to detect a navigated frame.
    expect(script).toContain('message.type === "ping"');
    expect(script).toContain('type: "pong"');
  });

  it("wraps CommonJS modules for the shell registry", () => {
    expect(
      wrapLavieCommonJsModules([{ name: "react", source: "exports.a = 1;" }]),
    ).toBe(
      '__lavieDefine("react", function (module, exports, require, process) {\nexports.a = 1;\n});',
    );
  });
});

describe("parseLavieFrameMessage", () => {
  it("accepts the protocol messages", () => {
    expect(parseLavieFrameMessage({ type: "ready" })).toEqual({
      type: "ready",
    });
    expect(parseLavieFrameMessage({ type: "pong", id: "p-1" })).toEqual({
      type: "pong",
      id: "p-1",
    });
    expect(
      parseLavieFrameMessage({
        type: "runtime-error",
        message: "x",
        line: 3.7,
      }),
    ).toEqual({ type: "runtime-error", message: "x", line: 3 });
    const png = new Uint8Array([1, 2, 3]).buffer;
    expect(parseLavieFrameMessage({ type: "snapshot", id: "s1", png })).toEqual(
      {
        type: "snapshot",
        id: "s1",
        png,
      },
    );
    expect(
      parseLavieFrameMessage({ type: "svg", id: "v1", text: "<svg></svg>" }),
    ).toEqual({ type: "svg", id: "v1", text: "<svg></svg>" });
  });

  it("drops anything else and caps error text", () => {
    for (const value of [
      null,
      "ready",
      [],
      { type: "navigate", url: "https://example.com" },
      { type: "pong", id: "../x" },
      { type: "pong", id: "a".repeat(65) },
      { type: "render-error" },
      { type: "snapshot", id: "s1", png: new ArrayBuffer(0) },
      { type: "snapshot", id: "s1", png: "data:image/png;base64,AAAA" },
      { type: "svg", id: "v1", text: "<script>alert(1)</script>" },
    ]) {
      expect(parseLavieFrameMessage(value), JSON.stringify(value)).toBeNull();
    }
    const long = parseLavieFrameMessage({
      type: "render-error",
      message: "x".repeat(10_000),
    });
    expect(long?.type === "render-error" && long.message.length).toBe(2_000);
  });
});
