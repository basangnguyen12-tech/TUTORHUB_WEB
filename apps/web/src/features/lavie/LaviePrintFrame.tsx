import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { LAVIE_ATTRIBUTION } from "./lavieSandboxDocument";

/**
 * LAVIE-03B "Xuất PDF": the document is rendered by React into a hidden,
 * script-less frame (`sandbox="allow-same-origin allow-modals"`, no
 * `allow-scripts`) and printed by the browser on A4 with the attribution in
 * the page footer. No PDF library is shipped.
 */
const PRINT_CSP =
  "default-src 'none'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:";

const PRINT_STYLE = `
@page { size: A4; margin: 16mm 14mm 20mm; }
html, body { background: #fff !important; color: #111 !important; }
body { margin: 0; font: 11pt/1.55 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
.lavie-print { padding-bottom: 12mm; }
.lavie-print img { display: block; max-width: 100%; height: auto; margin: 0 auto; }
.lavie-print__footer { position: fixed; left: 0; right: 0; bottom: 0; padding-top: 2mm; border-top: 0.3mm solid #ccc; text-align: center; font-size: 9pt; color: #555; }
.lavie-print h1 { font-size: 18pt; margin: 0 0 6mm; }
.lavie-print ol { padding-left: 6mm; }
.lavie-print li { break-inside: avoid; margin-bottom: 4mm; }
`;

export function LaviePrintFrame({
  children,
  onDone,
  title,
}: {
  children: ReactNode;
  onDone: (printed: boolean) => void;
  title: string;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [body, setBody] = useState<HTMLElement | null>(null);

  const prepare = () => {
    const doc = frame.current?.contentDocument;
    if (!doc) {
      onDone(false);
      return;
    }
    const meta = doc.createElement("meta");
    meta.httpEquiv = "Content-Security-Policy";
    meta.content = PRINT_CSP;
    doc.head.replaceChildren(meta);
    // The app's own stylesheets (Markdown, KaTeX), then the print rules.
    for (const node of document.querySelectorAll(
      'link[rel="stylesheet"], style',
    ))
      doc.head.append(doc.importNode(node, true));
    const style = doc.createElement("style");
    style.textContent = PRINT_STYLE;
    doc.head.append(style);
    doc.title = title;
    setBody(doc.body);
  };

  useEffect(() => {
    if (!body) return undefined;
    const view = frame.current?.contentWindow;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      if (cancelled) return;
      let printed: boolean;
      try {
        view?.focus();
        view?.print();
        printed = true;
      } catch {
        printed = false;
      }
      onDone(printed);
    }, 250);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [body, onDone]);

  return (
    <>
      <iframe
        aria-hidden="true"
        className="lavie-print-frame"
        onLoad={prepare}
        ref={frame}
        sandbox="allow-same-origin allow-modals"
        srcDoc='<!doctype html><html lang="vi"><head></head><body></body></html>'
        tabIndex={-1}
        title={title}
      />
      {body &&
        createPortal(
          <div className="lavie-print">
            {children}
            <footer className="lavie-print__footer">{LAVIE_ATTRIBUTION}</footer>
          </div>,
          body,
        )}
    </>
  );
}
