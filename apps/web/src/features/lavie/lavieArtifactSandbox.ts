import { configuredSandboxURL } from "../classroom-tools/sandbox/sandboxRunner";
import {
  LAVIE_SANDBOX_PROTOCOL,
  LAVIE_SANDBOX_PROTOCOL_VERSION,
  buildLavieSandboxDocument,
  type LavieSandboxRuntime,
} from "./lavieSandboxDocument";

/**
 * LAVIE-03B / ADR-0043 §3: parent side of the artifact sandbox.
 *
 * Every render builds a fresh `<iframe sandbox="allow-scripts" allow=""
 * referrerpolicy="no-referrer">` (never `allow-same-origin`, popups, forms,
 * modals, downloads or top navigation) and talks to it only through one
 * transferred `MessagePort`. What goes in: artifact source, a theme, the
 * React / Mermaid runtime text and export commands. What comes out is
 * checked against a closed schema; nothing else is read from the frame.
 */
export type LavieFrameKind = "html" | "react" | "svg" | "mermaid";
export type LavieFrameTheme = "light" | "dark";

const READY_TIMEOUT_MS = 10_000;
const REQUEST_TIMEOUT_MS = 20_000;
const PING_TIMEOUT_MS = 1_500;
const MAX_MESSAGE_TEXT = 2_000;
const MAX_SVG_TEXT = 5 * 1024 * 1024;
const MAX_PNG_BYTES = 64 * 1024 * 1024;

export type LavieFrameInbound =
  | { type: "ready" }
  | { type: "rendered" }
  | { type: "pong"; id: string }
  | { type: "render-error"; message: string }
  | { type: "runtime-error"; message: string; line: number }
  | { type: "snapshot"; id: string; png: ArrayBuffer }
  | { type: "snapshot-error"; id: string; message: string }
  | { type: "svg"; id: string; text: string };

function shortText(value: unknown): string | null {
  return typeof value === "string" ? value.slice(0, MAX_MESSAGE_TEXT) : null;
}

function requestID(value: unknown): string | null {
  return typeof value === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(value)
    ? value
    : null;
}

/** The only messages the parent accepts from the sandbox. */
export function parseLavieFrameMessage(
  value: unknown,
): LavieFrameInbound | null {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    return null;
  const data = value as Record<string, unknown>;
  switch (data.type) {
    case "ready":
    case "rendered":
      return { type: data.type };
    case "pong": {
      const id = requestID(data.id);
      return id ? { type: "pong", id } : null;
    }
    case "render-error": {
      const message = shortText(data.message);
      return message === null ? null : { type: "render-error", message };
    }
    case "runtime-error": {
      const message = shortText(data.message);
      const line =
        typeof data.line === "number" && Number.isFinite(data.line)
          ? Math.max(0, Math.floor(data.line))
          : 0;
      return message === null ? null : { type: "runtime-error", message, line };
    }
    case "snapshot": {
      const id = requestID(data.id);
      return id &&
        data.png instanceof ArrayBuffer &&
        data.png.byteLength > 0 &&
        data.png.byteLength <= MAX_PNG_BYTES
        ? { type: "snapshot", id, png: data.png }
        : null;
    }
    case "snapshot-error": {
      const id = requestID(data.id);
      const message = shortText(data.message);
      return id && message !== null
        ? { type: "snapshot-error", id, message }
        : null;
    }
    case "svg": {
      const id = requestID(data.id);
      return id &&
        typeof data.text === "string" &&
        data.text.length <= MAX_SVG_TEXT &&
        /^\s*<svg[\s>]/i.test(data.text)
        ? { type: "svg", id, text: data.text }
        : null;
    }
    default:
      return null;
  }
}

/* ---------- Runtime libraries (served by this app, never a CDN) ---------- */

function runtimeBase(): string {
  const base = import.meta.env.BASE_URL || "/";
  return `${base.endsWith("/") ? base : `${base}/`}lavie-sandbox-runtime/`;
}

const runtimeText = new Map<LavieSandboxRuntime, Promise<string>>();

/** Fetched once per page load; a failure is retried on the next render. */
export function loadLavieRuntime(name: LavieSandboxRuntime): Promise<string> {
  let pending = runtimeText.get(name);
  if (!pending) {
    pending = fetch(`${runtimeBase()}${name}.js`, {
      credentials: "same-origin",
    }).then((response) => {
      if (!response.ok)
        throw new Error(`runtime ${name} failed (${response.status})`);
      return response.text();
    });
    runtimeText.set(name, pending);
    pending.catch(() => {
      if (runtimeText.get(name) === pending) runtimeText.delete(name);
    });
  }
  return pending;
}

const runtimeFor: Partial<Record<LavieFrameKind, LavieSandboxRuntime>> = {
  mermaid: "mermaid",
  react: "react",
};

/** JSX / TypeScript / `import` → CommonJS for the sandbox (lazy chunk). */
export async function compileLavieReact(source: string): Promise<string> {
  const { transform } = await import("sucrase");
  return transform(source, {
    production: true,
    transforms: ["jsx", "typescript", "imports"],
  }).code;
}

export function lavieSandboxURL(): string | null {
  return configuredSandboxURL(import.meta.env.VITE_LAVIE_SANDBOX_URL);
}

export function frameThemeOf(element: Element | null): LavieFrameTheme {
  return element?.closest('[data-theme="dark"]') ? "dark" : "light";
}

/* ---------- One sandboxed frame ---------- */

export interface LavieFrameHandlers {
  onRendered(): void;
  onRenderError(message: string): void;
  onRuntimeError(message: string, line: number): void;
  /** The frame navigated away from the shell and was removed. */
  onEscaped(): void;
}

interface Pending {
  resolve(value: LavieFrameInbound): void;
  reject(error: Error): void;
  timer: number;
}

function newID() {
  const bytes = new Uint8Array(9);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join(
    "",
  );
}

/**
 * Owns at most one iframe inside `host`. `render` replaces it with a fresh
 * one; `dispose` removes it (and every script running in it) at once.
 */
export class LavieArtifactFrame {
  private element: HTMLIFrameElement | null = null;
  private port: MessagePort | null = null;
  private pending = new Map<string, Pending>();
  private generation = 0;

  constructor(
    private readonly host: HTMLElement,
    private readonly options: {
      readonly title: string;
      readonly sandboxURL?: string | null;
      readonly handlers: LavieFrameHandlers;
    },
  ) {}

  get frame(): HTMLIFrameElement | null {
    return this.element;
  }

  async render(
    kind: LavieFrameKind,
    source: string,
    theme: LavieFrameTheme,
  ): Promise<void> {
    this.dispose();
    const generation = ++this.generation;
    const runtimeName = runtimeFor[kind];
    // Runtime text and compiled code are ready before the frame exists.
    const [runtime, code] = await Promise.all([
      runtimeName ? loadLavieRuntime(runtimeName) : Promise.resolve(null),
      kind === "react" ? compileLavieReact(source) : Promise.resolve(source),
    ]);
    if (generation !== this.generation) return;
    const port = await this.open(generation);
    if (!port || generation !== this.generation) return;
    if (runtimeName && runtime !== null)
      port.postMessage({ type: "runtime", name: runtimeName, source: runtime });
    port.postMessage({ type: "render", kind, source: code, theme });
  }

  /** PNG bytes (with the attribution band) of what the frame shows. */
  async snapshot(): Promise<Blob> {
    const reply = await this.request("snapshot");
    if (reply.type !== "snapshot") throw new Error("snapshot failed");
    return new Blob([reply.png], { type: "image/png" });
  }

  /** The rendered Mermaid diagram as SVG text. */
  async svg(): Promise<string> {
    const reply = await this.request("svg");
    if (reply.type !== "svg") throw new Error("svg failed");
    return reply.text;
  }

  dispose(): void {
    this.generation += 1;
    for (const [id, pending] of this.pending) {
      window.clearTimeout(pending.timer);
      pending.reject(new Error("frame closed"));
      this.pending.delete(id);
    }
    if (this.port) {
      this.port.onmessage = null;
      this.port.close();
      this.port = null;
    }
    this.element?.remove();
    this.element = null;
  }

  private request(type: "snapshot" | "svg"): Promise<LavieFrameInbound> {
    const port = this.port;
    if (!port) return Promise.reject(new Error("no frame"));
    const id = newID();
    return new Promise<LavieFrameInbound>((resolve, reject) => {
      const timer = window.setTimeout(() => {
        this.pending.delete(id);
        reject(new Error("timeout"));
      }, REQUEST_TIMEOUT_MS);
      this.pending.set(id, { resolve, reject, timer });
      port.postMessage({ type, id });
    });
  }

  private settle(id: string, message: LavieFrameInbound) {
    const pending = this.pending.get(id);
    if (!pending) return;
    this.pending.delete(id);
    window.clearTimeout(pending.timer);
    if (message.type === "snapshot-error")
      pending.reject(new Error(message.message));
    else pending.resolve(message);
  }

  private open(generation: number): Promise<MessagePort | null> {
    const iframe = document.createElement("iframe");
    iframe.setAttribute("sandbox", "allow-scripts");
    iframe.setAttribute("allow", "");
    iframe.setAttribute("referrerpolicy", "no-referrer");
    iframe.setAttribute("loading", "eager");
    iframe.className = "lavie-artifact-frame";
    iframe.title = this.options.title;
    const url = this.options.sandboxURL ?? null;
    if (url) iframe.src = url;
    else iframe.srcdoc = buildLavieSandboxDocument();
    this.element = iframe;

    return new Promise<MessagePort | null>((resolve) => {
      let loads = 0;
      let settled = false;
      const finish = (port: MessagePort | null) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        resolve(port);
      };
      const timer = window.setTimeout(() => {
        if (generation !== this.generation) return finish(null);
        this.options.handlers.onRenderError("sandbox-timeout");
        this.dispose();
        finish(null);
      }, READY_TIMEOUT_MS);

      iframe.addEventListener("load", () => {
        if (generation !== this.generation) return;
        loads += 1;
        if (loads === 1) {
          const channel = new MessageChannel();
          const port = channel.port1;
          port.onmessage = (event: MessageEvent<unknown>) => {
            if (generation !== this.generation) return;
            const message = parseLavieFrameMessage(event.data);
            if (!message) return;
            this.receive(message, () => {
              this.port = port;
              finish(port);
            });
          };
          iframe.contentWindow?.postMessage(
            {
              protocol: LAVIE_SANDBOX_PROTOCOL,
              type: "connect",
              version: LAVIE_SANDBOX_PROTOCOL_VERSION,
            },
            "*",
            [channel.port2],
          );
          return;
        }
        // A later load: an HTML document finished writing (same realm, the
        // port still answers) or the frame navigated away (port is dead).
        void this.alive().then((alive) => {
          if (alive || generation !== this.generation) return;
          this.dispose();
          this.options.handlers.onEscaped();
        });
      });
      this.host.replaceChildren(iframe);
    });
  }

  private alive(): Promise<boolean> {
    const port = this.port;
    if (!port) return Promise.resolve(false);
    const id = newID();
    return new Promise<boolean>((resolve) => {
      const timer = window.setTimeout(() => {
        this.pending.delete(id);
        resolve(false);
      }, PING_TIMEOUT_MS);
      this.pending.set(id, {
        resolve: () => resolve(true),
        reject: () => resolve(false),
        timer,
      });
      port.postMessage({ type: "ping", id });
    });
  }

  private receive(message: LavieFrameInbound, onReady: () => void) {
    const { handlers } = this.options;
    switch (message.type) {
      case "ready":
        onReady();
        return;
      case "rendered":
        handlers.onRendered();
        return;
      case "render-error":
        handlers.onRenderError(message.message);
        return;
      case "runtime-error":
        handlers.onRuntimeError(message.message, message.line);
        return;
      case "pong":
      case "snapshot":
      case "snapshot-error":
      case "svg":
        this.settle(message.id, message);
        return;
    }
  }
}
