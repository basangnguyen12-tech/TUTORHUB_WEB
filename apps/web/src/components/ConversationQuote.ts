/**
 * MSG-CLASSIN-TEAMS-01: ClassIn-style reply quotes without a schema change.
 *
 * Historical replies were sent as plain text whose leading block quotes the
 * original:
 *
 *     > <Display name>: <one-line excerpt>
 *
 *     <reply body>
 *
 * MSG-SYNC-01 (ADR-0048 v2 §2) replaces that with `reply_to_message_id`: new
 * replies no longer prepend the quote, and the server projects `reply_to` at
 * read time so a recalled original never leaks. The parser below stays as a
 * read-only fallback for messages sent before that change.
 */

import type {
  MessageContentKind,
  MessageReplyReference,
} from "@tutorhub/api-client";

export const QUOTE_EXCERPT_MAX_CHARACTERS = 90;
const QUOTE_AUTHOR_MAX_CHARACTERS = 80;
const quoteLinePattern = /^>(?: |$)/;

export interface ReplyTarget {
  readonly authorName: string;
  readonly excerpt: string;
  readonly messageID: string;
}

export interface ParsedQuote {
  /** Display name of the quoted author, when the block names one. */
  readonly author: string | null;
  /** Quoted text without the `> ` markers or the author prefix. */
  readonly text: string;
  /** The original quote lines (kept verbatim when the body is edited). */
  readonly raw: string;
}

export interface ParsedQuotedMessage {
  readonly quote: ParsedQuote | null;
  readonly body: string;
}

/** Splits a leading `> …` block from the body of a message. */
export function parseQuotedMessage(content: string): ParsedQuotedMessage {
  if (!content.startsWith(">")) {
    return { quote: null, body: content };
  }
  const lines = content.replaceAll("\r\n", "\n").split("\n");
  const quoted: string[] = [];
  let index = 0;
  while (index < lines.length && quoteLinePattern.test(lines[index] ?? "")) {
    quoted.push(lines[index] ?? "");
    index += 1;
  }
  const body = lines.slice(index).join("\n").replace(/^\n+/, "");
  if (quoted.length === 0 || !body.trim()) {
    return { quote: null, body: content };
  }
  const text = quoted
    .map((line) => line.replace(/^> ?/, ""))
    .join("\n")
    .trim();
  const separator = text.indexOf(": ");
  const candidate = separator > 0 ? text.slice(0, separator).trim() : "";
  const author =
    candidate &&
    !candidate.includes("\n") &&
    [...candidate].length <= QUOTE_AUTHOR_MAX_CHARACTERS
      ? candidate
      : null;
  return {
    quote: {
      author,
      text: author ? text.slice(separator + 2).trim() : text,
      raw: quoted.join("\n"),
    },
    body,
  };
}

function singleLine(value: string) {
  return value.replace(/\s+/g, " ").trim();
}

function truncate(value: string, maximum: number) {
  const characters = [...value];
  return characters.length > maximum
    ? `${characters
        .slice(0, maximum - 1)
        .join("")
        .trimEnd()}…`
    : value;
}

/** A one-line excerpt of a message body (a quoted reply is not nested). */
export function quoteExcerpt(
  content: string,
  maximum = QUOTE_EXCERPT_MAX_CHARACTERS,
): string {
  return truncate(singleLine(parseQuotedMessage(content).body), maximum);
}

/**
 * MSG-SYNC-01: the body (and legacy quote) of an active message. A message
 * with `reply_to` is a reply-by-ID whose content is the body verbatim, even
 * when it starts with "> "; only older messages are parsed for a leading
 * `> Name: excerpt` block.
 */
export function parseMessageQuote(message: {
  readonly content: string;
  readonly reply_to?: MessageReplyReference;
}): ParsedQuotedMessage {
  return message.reply_to
    ? { quote: null, body: message.content }
    : parseQuotedMessage(message.content);
}

/**
 * MSG-SYNC-01: the placeholder for an original or newest message that has no
 * text of its own (cards); attachments are labelled by each caller.
 */
export function contentKindPlaceholderKey(
  kind: MessageContentKind | undefined,
) {
  switch (kind) {
    case "sticker":
      return "conversations.lastMessageSticker" as const;
    case "contact_card":
      return "conversations.lastMessageContactCard" as const;
    case "instant_class":
      return "conversations.lastMessageInstantClass" as const;
    case "poll":
      return "conversations.lastMessagePoll" as const;
    case "lavie_share":
      return "conversations.lastMessageLavieShare" as const;
    default:
      return null;
  }
}

/**
 * MSG-SYNC-03: the text of a server excerpt (reply quote, list preview,
 * pinned strip). A poll's excerpt is its question, which reads as one line
 * "[Poll] Question"; every other kind is returned as it came, so callers
 * can still drop a legacy quote block before collapsing it.
 */
export function contentKindExcerpt(
  kind: MessageContentKind | undefined,
  plainExcerpt: string,
  pollPrefix: string,
): string {
  if (kind !== "poll") return plainExcerpt;
  const question = singleLine(plainExcerpt);
  return question ? `${pollPrefix} ${question}` : "";
}

/** A loaded message a historical `> Name: excerpt` quote may point at. */
export interface LegacyQuoteCandidate {
  readonly authorName: string;
  /** The message content (chat markup); empty for tombstones and cards. */
  readonly content: string;
  readonly id: string;
  readonly sequence: number;
  readonly state: string;
}

/** NFC, one line, case-insensitive: how quote text is compared. */
function foldQuoteText(value: string) {
  return singleLine(value.normalize("NFC")).toLocaleLowerCase();
}

/**
 * MSG-SYNC-05C: best-effort original of a reply sent before MSG-SYNC-01
 * (a leading `> Name: excerpt` block, no `reply_to`). The nearest earlier
 * *active* loaded message whose author is that name and whose text starts
 * with the excerpt (its "…" cut removed; raw markup or plain text) wins.
 * A quote without an author, a recalled or removed original, or one that
 * is not loaded yields null and the quote stays a static block — so this
 * never reveals anything the reply does not already show.
 */
export function findLegacyQuoteOriginal(
  candidates: readonly LegacyQuoteCandidate[],
  reply: { readonly sequence: number },
  quote: ParsedQuote,
  toPlainText: (markup: string) => string,
): string | null {
  if (!quote.author) return null;
  const author = foldQuoteText(quote.author);
  const prefix = foldQuoteText(quote.text).replace(/…$/u, "").trimEnd();
  if (!author || !prefix) return null;
  let best: LegacyQuoteCandidate | null = null;
  for (const candidate of candidates) {
    if (
      candidate.state !== "active" ||
      candidate.sequence >= reply.sequence ||
      (best !== null && candidate.sequence <= best.sequence) ||
      foldQuoteText(candidate.authorName) !== author
    ) {
      continue;
    }
    const body = parseQuotedMessage(candidate.content).body;
    if (
      [foldQuoteText(body), foldQuoteText(toPlainText(body))].some(
        (text) => text.length > 0 && text.startsWith(prefix),
      )
    ) {
      best = candidate;
    }
  }
  return best?.id ?? null;
}

/** Re-attaches the verbatim quote block after the body was edited. */
export function rebuildQuotedContent(quote: ParsedQuote | null, body: string) {
  return quote ? `${quote.raw}\n\n${body}` : body;
}

/** MSG-SYNC-01: what the quote of a reply-by-ID message may show. */
export type ReplyQuoteView =
  | {
      readonly author: string;
      readonly excerpt: string;
      readonly kind: "active";
      readonly messageID: string;
    }
  | {
      readonly kind: "hidden" | "moderated" | "recalled";
      readonly messageID: string;
    };

/**
 * A recalled or moderated original shows only its state (the server sends
 * zero characters of it); an original this viewer deleted for themselves
 * says so; otherwise the original's current author and a clean one-line
 * excerpt (markup stripped, nested quotes dropped, 90 characters).
 */
export function replyQuoteView(
  reference: MessageReplyReference,
  hidden: ReadonlySet<string>,
  toPlainText: (markup: string) => string,
  fallbackExcerpt: string,
  /** MSG-SYNC-03: a quoted poll reads "[Poll] Question". */
  pollPrefix?: string,
): ReplyQuoteView {
  const messageID = reference.message_id;
  if (
    reference.state === "recalled" ||
    reference.state === "moderated" ||
    reference.state === "hidden"
  ) {
    return { kind: reference.state, messageID };
  }
  if (hidden.has(messageID)) {
    return { kind: "hidden", messageID };
  }
  const plain = toPlainText(reference.excerpt ?? "");
  return {
    author: reference.author?.display_name ?? "",
    excerpt:
      quoteExcerpt(
        pollPrefix !== undefined
          ? contentKindExcerpt(reference.kind, plain, pollPrefix)
          : plain,
      ) || fallbackExcerpt,
    kind: "active",
    messageID,
  };
}
