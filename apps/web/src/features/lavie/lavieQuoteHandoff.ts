/**
 * LAVIE-02B / FR-LAVIE-09: "✨ Hỏi Lavie AI" hands a message over to Lavie.
 * The excerpt stays in this module's memory only — never in localStorage,
 * sessionStorage or `history.state`; the navigation carries an opaque nonce
 * that the Lavie page drops from history on arrival, so Back or Reload never
 * brings the quote back.
 * Tiny on purpose: it lives in the Messages page chunk.
 */

export interface LavieQuoteDraft {
  conversationID: string;
  messageID: string;
  kind: "text" | "code";
  /** Short local preview; the server snapshots the message itself. */
  excerpt: string;
}

export const LAVIE_QUOTE_STATE_KEY = "lavieQuote";
const PREVIEW_LIMIT = 600;

const staged = new Map<string, LavieQuoteDraft>();

/** Like the server: a message that is one fenced block is a code quote. */
export function lavieQuoteKind(content: string): "text" | "code" {
  const body = content.trim();
  const newline = body.indexOf("\n");
  if (newline < 0) return "text";
  const opening = body.slice(0, newline);
  const fence = /^`{3,}/.exec(opening)?.[0];
  if (!fence) return "text";
  const close = body.indexOf(`\n${fence}`, newline);
  if (close < 0) return "text";
  return body.slice(close + 1 + fence.length).trim() === "" ? "code" : "text";
}

/** The code inside a single fenced block, or the text as it is. */
export function lavieQuoteBody(content: string) {
  const body = content.trim();
  if (lavieQuoteKind(body) !== "code") return body;
  const newline = body.indexOf("\n");
  const fence = /^`{3,}/.exec(body)?.[0] ?? "```";
  return body.slice(newline + 1, body.lastIndexOf(`\n${fence}`));
}

export function clipQuotePreview(text: string) {
  const characters = Array.from(text.trim());
  return characters.length <= PREVIEW_LIMIT
    ? characters.join("")
    : `${characters.slice(0, PREVIEW_LIMIT).join("").trimEnd()}…`;
}

/** Stages a quote; returns the nonce for the navigation state. */
export function stageLavieQuote(draft: LavieQuoteDraft) {
  const nonce = crypto.randomUUID();
  staged.clear();
  staged.set(nonce, { ...draft, excerpt: clipQuotePreview(draft.excerpt) });
  return nonce;
}

/**
 * The staged quote named by a navigation `state`, if it is still staged.
 * A lookup only (safe during render); the page then drops the nonce from
 * history and calls `forgetLavieQuote` once the quote is sent or removed.
 */
export function readLavieQuote(state: unknown): LavieQuoteDraft | null {
  if (typeof state !== "object" || state === null) return null;
  const nonce: unknown = Reflect.get(state, LAVIE_QUOTE_STATE_KEY);
  if (typeof nonce !== "string") return null;
  return staged.get(nonce) ?? null;
}

/** True when `state` still carries a quote nonce. */
export function hasLavieQuoteNonce(state: unknown) {
  return (
    typeof state === "object" &&
    state !== null &&
    typeof Reflect.get(state, LAVIE_QUOTE_STATE_KEY) === "string"
  );
}

/** The quote was sent or removed: nothing stays in memory. */
export function forgetLavieQuote() {
  staged.clear();
}
