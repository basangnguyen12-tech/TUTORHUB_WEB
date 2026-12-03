/**
 * LAVIE-03B / ADR-0043 §3 / ADR-0049 §5: the Lavie artifact sandbox shell.
 *
 * It is loaded into `<iframe sandbox="allow-scripts" allow=""
 * referrerpolicy="no-referrer">` — as `srcdoc` (opaque origin) by default, or
 * from `VITE_LAVIE_SANDBOX_URL` (`dist/lavie-sandbox.html` on a separate
 * site). The CSP meta below is the first element of `<head>`, so it is in
 * force before any script runs: no fetch / XHR / WebSocket / beacon, no
 * remote script, style, image, font or frame, no forms or base URL.
 *
 * The parent talks to it only through one transferred `MessageChannel`
 * port, and only sends artifact source, a theme, runtime library text and
 * export commands — never a cookie, token or tenant / user / thread ID.
 * Runtime libraries (React 19, Mermaid) arrive as text from the parent and
 * run as `blob:` scripts; nothing is loaded from a CDN.
 *
 * Everything here is a constant `String.raw` source: no value from the app
 * or the artifact is ever interpolated into it, so this module is also
 * imported by `vite.config.ts` to write the static `lavie-sandbox.html`.
 */
export const LAVIE_SANDBOX_PROTOCOL = "tutorhub-lavie-sandbox";
export const LAVIE_SANDBOX_PROTOCOL_VERSION = 1;

/** Exactly the policy of the LAVIE-03B brief, first in every `<head>`. */
export const LAVIE_SANDBOX_CSP =
  "default-src 'none'; connect-src 'none'; form-action 'none'; base-uri 'none'; frame-src 'none'; object-src 'none'; img-src data: blob:; media-src data: blob:; style-src 'unsafe-inline'; font-src data:; script-src 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval' blob:;";

/** Libraries the parent may hand to the shell, by runtime file name. */
export const LAVIE_SANDBOX_RUNTIMES = ["react", "mermaid"] as const;
export type LavieSandboxRuntime = (typeof LAVIE_SANDBOX_RUNTIMES)[number];

/** Footer printed on every exported image. */
export const LAVIE_ATTRIBUTION = "Tạo bởi Lavie AI";

const SHELL_STYLE = String.raw`
:root { color-scheme: light; }
:root[data-theme="dark"] { color-scheme: dark; }
html, body { margin: 0; min-height: 100%; background: Canvas; color: CanvasText; font: 15px/1.5 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
#lavie-root { box-sizing: border-box; min-height: 100vh; }
#lavie-root[data-kind="svg"], #lavie-root[data-kind="mermaid"] { display: flex; align-items: center; justify-content: center; padding: 16px; background: #ffffff; color: #0f172a; }
#lavie-root[data-kind="svg"] img { display: block; max-width: 100%; max-height: calc(100vh - 32px); width: auto; height: auto; min-width: 48px; }
#lavie-root[data-kind="mermaid"] svg { max-width: 100%; height: auto; }
#lavie-root[data-kind="react"] { padding: 16px; }
.lavie-boundary { margin: 16px; padding: 12px 14px; border: 1px solid #fca5a5; border-radius: 10px; background: #fef2f2; color: #7f1d1d; font: 14px/1.5 system-ui, sans-serif; white-space: pre-wrap; }
`;

/** Runs first in every document the shell writes for an HTML artifact. */
const HTML_HOOK = String.raw`(function () {
  var report = window.__lavieReport;
  if (typeof report !== "function") return;
  window.addEventListener("error", function (event) { report(event.message || "Error", event.lineno); });
  window.addEventListener("unhandledrejection", function (event) { report(event.reason, 0); });
})();`;

const SHELL_SOURCE = String.raw`(function () {
  "use strict";
  var PROTOCOL = __PROTOCOL__;
  var VERSION = __VERSION__;
  var CSP = __CSP__;
  var HTML_HOOK = __HTML_HOOK__;
  var BASE_STYLE = __STYLE__;
  var ATTRIBUTION = __ATTRIBUTION__;
  var MAX_TEXT = 2000;
  var MAX_PIXELS = 16000000;
  var port = null;
  var factories = Object.create(null);
  var modules = Object.create(null);
  var runtimes = Object.create(null);
  var current = null;
  var mermaidCount = 0;

  function send(message, transfer) {
    try { if (port) port.postMessage(message, transfer || []); } catch (error) { /* ignore */ }
  }
  function describe(value) {
    var text;
    try { text = value && value.message ? String(value.message) : String(value); } catch (error) { text = "Error"; }
    return text.slice(0, MAX_TEXT);
  }
  function report(value, line) {
    send({ type: "runtime-error", message: describe(value), line: typeof line === "number" && isFinite(line) ? Math.max(0, Math.floor(line)) : 0 });
  }
  window.__lavieReport = report;
  window.addEventListener("error", function (event) { report(event.message || "Error", event.lineno); });
  window.addEventListener("unhandledrejection", function (event) { report(event.reason, 0); });

  /* ---------- CommonJS registry for the React runtime ---------- */
  window.__lavieDefine = function (name, factory) {
    if (typeof name === "string" && typeof factory === "function" && !factories[name]) factories[name] = factory;
  };
  var processShim = { env: { NODE_ENV: "production" } };
  function requireModule(name) {
    if (modules[name]) return modules[name].exports;
    var factory = factories[name];
    if (!factory) throw new Error("Thư viện “" + name + "” không có trong sandbox của Lavie (chỉ có react, react-dom).");
    var module = { exports: {} };
    modules[name] = module;
    factory.call(module.exports, module, module.exports, requireModule, processShim);
    return module.exports;
  }

  function loadRuntime(name, source) {
    if (runtimes[name]) return runtimes[name];
    runtimes[name] = new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(new Blob([source], { type: "text/javascript" }));
      var script = document.createElement("script");
      script.src = url;
      script.onload = function () { URL.revokeObjectURL(url); resolve(); };
      script.onerror = function () { URL.revokeObjectURL(url); reject(new Error("runtime " + name + " failed")); };
      document.head.appendChild(script);
    });
    return runtimes[name];
  }
  function needRuntime(name) {
    return runtimes[name] || Promise.reject(new Error("runtime " + name + " missing"));
  }

  /* ---------- Rendering ---------- */
  function rootFor(kind, theme) {
    document.documentElement.setAttribute("data-theme", theme === "dark" ? "dark" : "light");
    var root = document.getElementById("lavie-root");
    root.setAttribute("data-kind", kind);
    root.textContent = "";
    return root;
  }

  function renderHtml(message) {
    var dark = message.theme === "dark";
    var head = "<!doctype html><html><head>" +
      '<meta http-equiv="Content-Security-Policy" content="' + CSP + '">' +
      '<meta charset="utf-8"><meta name="referrer" content="no-referrer">' +
      '<meta name="viewport" content="width=device-width, initial-scale=1">' +
      "<style>:where(html){color-scheme:" + (dark ? "dark" : "light") + ";background-color:Canvas;color:CanvasText;font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif}</style>" +
      "<script>" + HTML_HOOK + "<\/script></head>";
    current = { kind: "html" };
    document.open();
    document.write(head + message.source);
    document.close();
    send({ type: "rendered" });
  }

  /* SVG images load from data: URLs. Chromium taints a canvas that draws an
     SVG with <foreignObject> loaded from a blob: URL, which would make the
     PNG export fail; a data: URL does not. */
  function svgDataURL(text) {
    return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(text);
  }

  function renderSvg(message) {
    var root = rootFor("svg", message.theme);
    var image = new Image();
    image.alt = "";
    image.decoding = "async";
    image.onload = function () { send({ type: "rendered" }); };
    image.onerror = function () { send({ type: "render-error", message: "invalid-svg" }); };
    image.src = svgDataURL(message.source);
    root.appendChild(image);
    current = { kind: "svg", image: image };
  }

  function renderMermaid(message) {
    var root = rootFor("mermaid", message.theme);
    current = { kind: "mermaid", root: root };
    needRuntime("mermaid").then(function () {
      var mermaid = window.mermaid;
      mermaid.initialize({
        startOnLoad: false,
        securityLevel: "strict",
        htmlLabels: false,
        flowchart: { htmlLabels: false },
        theme: "default",
        fontFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
      });
      mermaidCount += 1;
      return mermaid.render("lavie-mermaid-" + mermaidCount, message.source);
    }).then(function (result) {
      root.innerHTML = result.svg;
      send({ type: "rendered" });
    }, function (error) {
      var stray = document.getElementById("dlavie-mermaid-" + mermaidCount);
      if (stray) stray.remove();
      send({ type: "render-error", message: describe(error) });
    });
  }

  function pickComponent(exported) {
    if (typeof exported === "function") return exported;
    if (!exported || typeof exported !== "object") return null;
    if (typeof exported.default === "function") return exported.default;
    var names = Object.keys(exported);
    for (var index = 0; index < names.length; index += 1) {
      if (typeof exported[names[index]] === "function" && /^[A-Z]/.test(names[index])) return exported[names[index]];
    }
    return null;
  }

  function renderReact(message) {
    var root = rootFor("react", message.theme);
    current = { kind: "react", root: root };
    needRuntime("react").then(function () {
      var React = requireModule("react");
      var client = requireModule("react-dom/client");
      window.React = React;
      var module = { exports: {} };
      var program = new Function("module", "exports", "require", "React", message.source);
      program(module, module.exports, requireModule, React);
      var Component = pickComponent(module.exports);
      if (!Component) throw new Error("Không tìm thấy component React được export (export default function App…).");
      class Boundary extends React.Component {
        constructor(props) { super(props); this.state = { error: null }; }
        static getDerivedStateFromError(error) { return { error: error }; }
        componentDidCatch(error) { report(error, 0); }
        render() {
          if (this.state.error) return React.createElement("div", { className: "lavie-boundary", role: "alert" }, "Component gặp lỗi: " + describe(this.state.error));
          return this.props.children;
        }
      }
      client.createRoot(root).render(React.createElement(Boundary, null, React.createElement(Component)));
      send({ type: "rendered" });
    }).catch(function (error) {
      send({ type: "render-error", message: describe(error) });
    });
  }

  /* ---------- PNG / SVG export (stays inside the sandbox) ---------- */
  function svgText(element) {
    var clone = element.cloneNode(true);
    var box = element.getBoundingClientRect();
    if (!clone.getAttribute("width")) clone.setAttribute("width", String(Math.ceil(box.width) || 800));
    if (!clone.getAttribute("height")) clone.setAttribute("height", String(Math.ceil(box.height) || 600));
    clone.style.maxWidth = "";
    return new XMLSerializer().serializeToString(clone);
  }

  function inlineStyles(source, target) {
    if (source.nodeType !== 1) return;
    var computed = window.getComputedStyle(source);
    var declarations = [];
    for (var index = 0; index < computed.length; index += 1) {
      var name = computed[index];
      declarations.push(name + ":" + computed.getPropertyValue(name));
    }
    target.setAttribute("style", declarations.join(";"));
    var tag = source.tagName;
    if (tag === "INPUT") {
      target.setAttribute("value", source.value);
      if (source.checked) target.setAttribute("checked", "");
    } else if (tag === "TEXTAREA") {
      target.textContent = source.value;
    } else if (tag === "SELECT") {
      var options = target.querySelectorAll("option");
      for (var position = 0; position < options.length; position += 1) {
        if (position === source.selectedIndex) options[position].setAttribute("selected", "");
      }
    } else if (tag === "CANVAS") {
      try {
        var replacement = document.createElement("img");
        replacement.src = source.toDataURL("image/png");
        replacement.setAttribute("style", target.getAttribute("style"));
        target.replaceWith(replacement);
        return;
      } catch (error) { /* tainted: keep the empty canvas */ }
    }
    var sourceChildren = source.children;
    var targetChildren = target.children;
    for (var child = 0; child < sourceChildren.length && child < targetChildren.length; child += 1) {
      inlineStyles(sourceChildren[child], targetChildren[child]);
    }
  }

  function documentSvg() {
    var html = document.documentElement;
    var width = Math.max(320, Math.min(4096, html.scrollWidth));
    var height = Math.max(200, Math.min(4096, html.scrollHeight));
    var clone = document.body.cloneNode(true);
    var scripts = clone.querySelectorAll("script, iframe, object, embed");
    for (var index = 0; index < scripts.length; index += 1) scripts[index].remove();
    inlineStyles(document.body, clone);
    var background = window.getComputedStyle(document.body).backgroundColor;
    if (!background || background === "rgba(0, 0, 0, 0)") background = window.getComputedStyle(html).backgroundColor;
    var wrapper = document.createElement("div");
    wrapper.setAttribute("style", "width:" + width + "px;height:" + height + "px;background:" + (background || "#ffffff"));
    wrapper.appendChild(clone);
    var markup = new XMLSerializer().serializeToString(wrapper);
    return { width: width, height: height, text: '<svg xmlns="http://www.w3.org/2000/svg" width="' + width + '" height="' + height + '"><foreignObject x="0" y="0" width="100%" height="100%">' + markup + "</foreignObject></svg>" };
  }

  function imageFromSvg(text) {
    return new Promise(function (resolve, reject) {
      var image = new Image();
      image.onload = function () { resolve(image); };
      image.onerror = function () { reject(new Error("image")); };
      image.src = svgDataURL(text);
    });
  }

  function paint(image, width, height) {
    var scale = Math.min(2, Math.sqrt(MAX_PIXELS / Math.max(1, width * height)));
    var footer = 36;
    var canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round((height + footer) * scale));
    var context = canvas.getContext("2d");
    context.scale(scale, scale);
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, width, height + footer);
    context.drawImage(image, 0, 0, width, height);
    context.fillStyle = "#f3efff";
    context.fillRect(0, height, width, footer);
    context.fillStyle = "#4c1d95";
    context.font = "600 13px system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";
    context.textBaseline = "middle";
    context.fillText(ATTRIBUTION, 12, height + footer / 2);
    return new Promise(function (resolve, reject) {
      canvas.toBlob(function (blob) {
        if (!blob) { reject(new Error("canvas")); return; }
        blob.arrayBuffer().then(resolve, reject);
      }, "image/png");
    });
  }

  function snapshot() {
    if (!current) return Promise.reject(new Error("nothing rendered"));
    if (current.kind === "svg") {
      var image = current.image;
      var width = image.naturalWidth || image.width || 800;
      var height = image.naturalHeight || image.height || 600;
      var ratio = width < 1024 ? 1024 / width : 1;
      return paint(image, Math.round(width * ratio), Math.round(height * ratio));
    }
    if (current.kind === "mermaid") {
      var svg = current.root.querySelector("svg");
      if (!svg) return Promise.reject(new Error("nothing rendered"));
      var box = svg.getBoundingClientRect();
      return imageFromSvg(svgText(svg)).then(function (image) {
        return paint(image, Math.ceil(box.width) || 800, Math.ceil(box.height) || 600);
      });
    }
    var captured = documentSvg();
    return imageFromSvg(captured.text).then(function (image) {
      return paint(image, captured.width, captured.height);
    });
  }

  /* ---------- Port ---------- */
  function isText(value, max) { return typeof value === "string" && value.length <= max; }
  function isID(value) { return isText(value, 64) && /^[A-Za-z0-9_-]+$/.test(value); }

  function handle(message) {
    if (!message || typeof message !== "object") return;
    if (message.type === "runtime") {
      if ((message.name === "react" || message.name === "mermaid") && isText(message.source, 9000000)) {
        loadRuntime(message.name, message.source).catch(function (error) { send({ type: "render-error", message: describe(error) }); });
      }
      return;
    }
    if (message.type === "render") {
      if (!isText(message.source, 600000)) return;
      if (message.kind === "html") renderHtml(message);
      else if (message.kind === "svg") renderSvg(message);
      else if (message.kind === "mermaid") renderMermaid(message);
      else if (message.kind === "react") renderReact(message);
      return;
    }
    if (message.type === "ping" && isID(message.id)) {
      send({ type: "pong", id: message.id });
      return;
    }
    if (message.type === "snapshot" && isID(message.id)) {
      snapshot().then(function (png) {
        send({ type: "snapshot", id: message.id, png: png }, [png]);
      }, function (error) {
        send({ type: "snapshot-error", id: message.id, message: describe(error) });
      });
      return;
    }
    if (message.type === "svg" && isID(message.id)) {
      var svg = current && current.kind === "mermaid" ? current.root.querySelector("svg") : null;
      if (svg) send({ type: "svg", id: message.id, text: svgText(svg) });
      else send({ type: "snapshot-error", id: message.id, message: "nothing rendered" });
    }
  }

  window.addEventListener("message", function (event) {
    if (port !== null || event.source !== window.parent) return;
    var data = event.data;
    if (!data || data.protocol !== PROTOCOL || data.version !== VERSION || data.type !== "connect") return;
    var candidate = event.ports && event.ports[0];
    if (!candidate) return;
    port = candidate;
    port.onmessage = function (portEvent) { handle(portEvent.data); };
    send({ type: "ready" });
  });
})();`;

function scriptLiteral(value: string): string {
  // JSON string, then neutralise "<" so nothing can close the inline script.
  return JSON.stringify(value).replace(/</g, "\\u003c");
}

/** The constant shell (same bytes for `srcdoc` and `lavie-sandbox.html`). */
export function buildLavieSandboxDocument(): string {
  const script = SHELL_SOURCE.replace("__PROTOCOL__", () =>
    JSON.stringify(LAVIE_SANDBOX_PROTOCOL),
  )
    .replace("__VERSION__", () => String(LAVIE_SANDBOX_PROTOCOL_VERSION))
    .replace("__CSP__", () => scriptLiteral(LAVIE_SANDBOX_CSP))
    .replace("__HTML_HOOK__", () => scriptLiteral(HTML_HOOK))
    .replace("__STYLE__", () => scriptLiteral(SHELL_STYLE))
    .replace("__ATTRIBUTION__", () => scriptLiteral(LAVIE_ATTRIBUTION));
  return [
    "<!doctype html>",
    '<html lang="vi">',
    "<head>",
    `<meta http-equiv="Content-Security-Policy" content="${LAVIE_SANDBOX_CSP}">`,
    '<meta charset="utf-8">',
    '<meta name="referrer" content="no-referrer">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    "<title>Lavie artifact sandbox</title>",
    `<style>${SHELL_STYLE}</style>`,
    "</head>",
    "<body>",
    '<div id="lavie-root"></div>',
    `<script>${script}</script>`,
    "</body>",
    "</html>",
  ].join("");
}

/**
 * The React 19 runtime file: each production CommonJS module wrapped as a
 * `__lavieDefine(name, factory)` call (React 19 ships no UMD build). Built
 * by `vite.config.ts` from `node_modules`, for dev and for `vite build`.
 */
export function wrapLavieCommonJsModules(
  modules: readonly { readonly name: string; readonly source: string }[],
): string {
  return modules
    .map(
      ({ name, source }) =>
        `__lavieDefine(${JSON.stringify(name)}, function (module, exports, require, process) {\n${source}\n});`,
    )
    .join("\n");
}
