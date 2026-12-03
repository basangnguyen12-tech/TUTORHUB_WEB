import { Marked, type Token, type TokenizerExtension } from "marked";

/**
 * LAVIE-01B: pure Markdown helpers for Lavie answers. Nothing here produces
 * HTML; `LavieMarkdown.tsx` turns the tokens into React elements.
 */

export interface LavieMathToken {
  type: "lavieMath";
  raw: string;
  text: string;
  display: boolean;
}

function mathToken(raw: string, text: string, display: boolean) {
  const expression = text.trim();
  return expression
    ? ({ type: "lavieMath", raw, text: expression, display } as const)
    : undefined;
}

// `$$ … $$` or `\[ … \]` alone on their lines become a display block.
const blockMath: TokenizerExtension = {
  name: "lavieMathBlock",
  level: "block",
  start(source) {
    const index = source.search(/^ {0,3}(?:\$\$|\\\[)/m);
    return index < 0 ? undefined : index;
  },
  tokenizer(source) {
    const match =
      /^ {0,3}\$\$((?:\\[\s\S]|[^\\$]|\$(?!\$))+?)\$\$[ \t]*(?:\n+|$)/.exec(
        source,
      ) ?? /^ {0,3}\\\[([\s\S]+?)\\\][ \t]*(?:\n+|$)/.exec(source);
    return match ? mathToken(match[0], match[1] ?? "", true) : undefined;
  },
};

/**
 * Inline math. A single `$` opens only before a non-space character and
 * closes only after one, and never right before a digit, so prices such as
 * "$5 và $10" stay text. Code spans are consumed by the lexer before this
 * tokenizer sees their contents, and a formula never reaches across a
 * backtick into a code span that follows it.
 */
const inlineMath: TokenizerExtension = {
  name: "lavieMathInline",
  level: "inline",
  start(source) {
    const index = source.search(/\$|\\\(|\\\[/);
    return index < 0 ? undefined : index;
  },
  tokenizer(source) {
    let match = /^\$\$((?:\\[^`]|[^\\$`]|\$(?!\$))+?)\$\$/.exec(source);
    if (match) return mathToken(match[0], match[1] ?? "", true);
    match = /^\\\[([^`]+?)\\\]/.exec(source);
    if (match) return mathToken(match[0], match[1] ?? "", true);
    match = /^\\\(([^`]+?)\\\)/.exec(source);
    if (match) return mathToken(match[0], match[1] ?? "", false);
    match = /^\$(?=[^\s$])((?:\\[^\n`]|[^\\\n$`])+?)\$(?!\d)/.exec(source);
    if (match && !/\s$/.test(match[1] ?? ""))
      return mathToken(match[0], match[1] ?? "", false);
    return undefined;
  },
};

/**
 * LAVIE-04B: a verified class-document citation. `lavieCitationModel`
 * replaces each server-verified `[[cite:…]]` token with the private-use
 * marker `U+E000 <n> U+E001` (after neutralizing every such character the
 * answer already had), so only those markers become citation tokens.
 */
export interface LavieCiteToken {
  type: "lavieCite";
  raw: string;
  index: number;
}

const LAVIE_CITE_MARK_OPEN = String.fromCharCode(0xe000);
const citeMarkPattern = new RegExp(
  `^${LAVIE_CITE_MARK_OPEN}([0-9]{1,4})${String.fromCharCode(0xe001)}`,
);

const inlineCite: TokenizerExtension = {
  name: "lavieCite",
  level: "inline",
  start(source) {
    const index = source.indexOf(LAVIE_CITE_MARK_OPEN);
    return index < 0 ? undefined : index;
  },
  tokenizer(source) {
    const match = citeMarkPattern.exec(source);
    return match
      ? ({ type: "lavieCite", raw: match[0], index: Number(match[1]) } as const)
      : undefined;
  },
};

const lexerInstance = new Marked({
  async: false,
  breaks: true,
  gfm: true,
  extensions: [blockMath, inlineMath, inlineCite],
});

export function lexLavieMarkdown(source: string): Token[] {
  return lexerInstance.lexer(source);
}

export function isLavieMathToken(
  token: Token,
): token is Token & LavieMathToken {
  return token.type === "lavieMath";
}

export function isLavieCiteToken(
  token: Token,
): token is Token & LavieCiteToken {
  return token.type === "lavieCite";
}

function hasControlOrSpace(value: string) {
  for (const character of value) {
    const code = character.codePointAt(0) ?? 0;
    if (code <= 0x20 || code === 0x7f || /\s/u.test(character)) return true;
  }
  return false;
}

/**
 * Links may only open http(s) pages or a mail client. Relative, protocol-
 * relative, `javascript:`, `vbscript:`, `data:` and `file:` URLs are refused.
 */
export function safeLinkHref(href: string | null | undefined) {
  const candidate = (href ?? "").trim();
  if (!candidate || hasControlOrSpace(candidate)) return null;
  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    return null;
  }
  return url.protocol === "https:" ||
    url.protocol === "http:" ||
    url.protocol === "mailto:"
    ? url.href
    : null;
}

/** An image is never fetched: only an http(s) source becomes a text link. */
export function safeImageLinkHref(href: string | null | undefined) {
  const safe = safeLinkHref(href);
  return safe && !safe.startsWith("mailto:") ? safe : null;
}

const fenceLine = /^ {0,3}(`{3,}|~{3,})/;

function openFence(source: string) {
  let open: string | null = null;
  for (const line of source.split("\n")) {
    const fence = fenceLine.exec(line)?.[1];
    if (!fence) continue;
    if (open === null) open = fence;
    else if (
      fence[0] === open[0] &&
      fence.length >= open.length &&
      line.trim() === fence
    )
      open = null;
  }
  return open;
}

function withoutCodeSpans(text: string) {
  return text.replace(/(`+)[^`]*?\1/g, (span) => " ".repeat(span.length));
}

function countDelimiter(text: string, delimiter: string) {
  let count = 0;
  let index = text.indexOf(delimiter);
  while (index >= 0) {
    count += 1;
    index = text.indexOf(delimiter, index + delimiter.length);
  }
  return count;
}

/** `*` or `_` that can open or close emphasis (not list markers or `2 * 3`). */
function countSingleEmphasis(text: string, marker: "*" | "_") {
  let count = 0;
  for (let index = 0; index < text.length; index += 1) {
    if (text[index] !== marker) continue;
    if (text[index - 1] === marker || text[index + 1] === marker) continue;
    const before = text[index - 1] ?? "\n";
    const after = text[index + 1] ?? "\n";
    const beforeSpace = /\s/.test(before);
    const afterSpace = /\s/.test(after);
    if (beforeSpace && afterSpace) continue;
    if (marker === "*" && before === "\n" && after === " ") continue;
    // Intraword underscores (snake_case) never delimit emphasis.
    if (
      marker === "_" &&
      /[\p{L}\p{N}]/u.test(before) &&
      /[\p{L}\p{N}]/u.test(after)
    )
      continue;
    count += 1;
  }
  return count;
}

/**
 * Temporarily closes Markdown that a stream has opened but not yet closed,
 * so the tail of an answer renders as it will once complete. Written for
 * Lavie (clean-room; see `.tmp/lavie-01b-867d0f3/RESEARCH.md` §3).
 */
export function closeOpenMarkdown(source: string): string {
  if (!source) return source;
  const fence = openFence(source);
  if (fence) return `${source}\n${fence}`;

  // An opener with nothing after it yet ("Định nghĩa **") is dropped for
  // this frame instead of being closed around nothing.
  let text = source.replace(/(^|\s)(?:\*{1,3}|_{1,3}|~~)$/, "$1");

  // A link whose URL is still arriving: close the parenthesis.
  if (/\[[^\]\n]*\]\([^)\s]*$/.test(text)) text += ")";

  const prose = withoutCodeSpans(withoutFencedBlocks(text));
  if (countDelimiter(prose, "$$") % 2 === 1) text += "$$";

  // Balanced code spans are blanked out; a backtick run left over is open.
  const blockStart = text.lastIndexOf("\n\n") + 1;
  const openTick = withoutCodeSpans(text.slice(blockStart))
    .match(/`+/g)
    ?.at(-1);
  if (openTick) text += openTick;
  const tail = withoutCodeSpans(text.slice(blockStart));

  const closers: string[] = [];
  if (countDelimiter(tail, "~~") % 2 === 1) closers.push("~~");
  if (countDelimiter(tail, "**") % 2 === 1) closers.push("**");
  if (countDelimiter(tail, "__") % 2 === 1) closers.push("__");
  if (countSingleEmphasis(tail, "*") % 2 === 1) closers.push("*");
  if (countSingleEmphasis(tail, "_") % 2 === 1) closers.push("_");
  if (!closers.length) return text;
  // Trailing whitespace would stop the closer from being right-flanking.
  return text.replace(/\s+$/, "") + closers.reverse().join("");
}

function withoutFencedBlocks(text: string) {
  const kept: string[] = [];
  let open: string | null = null;
  for (const line of text.split("\n")) {
    const fence = fenceLine.exec(line)?.[1];
    if (open === null && fence) open = fence;
    else if (
      open !== null &&
      fence &&
      fence[0] === open[0] &&
      fence.length >= open.length &&
      line.trim() === fence
    )
      open = null;
    else if (open === null) kept.push(line);
  }
  return kept.join("\n");
}

/**
 * Splits streaming text into a stable prefix (whole blocks that later text
 * can no longer change) and a tail that is re-parsed on every frame. The
 * last two blocks stay in the tail so a list or paragraph that is still
 * growing is never cut in half.
 */
export function splitStableBlocks(tokens: readonly Token[]) {
  const content: number[] = [];
  tokens.forEach((token, index) => {
    if (token.type !== "space") content.push(index);
  });
  if (content.length <= 2) return { stable: [] as Token[], tailRaw: null };
  const cut = content[content.length - 2] ?? 0;
  return {
    stable: tokens.slice(0, cut),
    tailRaw: tokens
      .slice(cut)
      .map((token) => token.raw)
      .join(""),
  };
}

export interface LexedBlocks {
  stable: readonly Token[];
  tail: readonly Token[];
}

/**
 * Re-lexes only the open end of a streaming answer: whole blocks that can no
 * longer change are kept from the previous frame.
 */
export function createStreamingLexer() {
  let prefix = "";
  let stable: Token[] = [];
  return (text: string): LexedBlocks => {
    if (!text.startsWith(prefix)) {
      prefix = "";
      stable = [];
    }
    const rest = text.slice(prefix.length);
    const tokens = lexLavieMarkdown(closeOpenMarkdown(rest));
    const split = splitStableBlocks(tokens);
    const promotedRaw = split.stable.map((token) => token.raw).join("");
    if (split.stable.length && rest.startsWith(promotedRaw)) {
      prefix += promotedRaw;
      stable = [...stable, ...split.stable];
      return { stable, tail: tokens.slice(split.stable.length) };
    }
    return { stable, tail: tokens };
  };
}
