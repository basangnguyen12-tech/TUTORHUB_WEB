/**
 * MSG-TEAMS-CODE-ZALO-MENU-01: the Microsoft Teams code block inside the rich
 * composer. A code block is an atomic, non-editable card in the
 * contenteditable field (the node-view pattern of ProseMirror/Tiptap):
 *
 *   div.chat-rich-code[contenteditable=false][data-chat-code][data-chat-code-tag]
 *     div.chat-rich-code__header[data-chat-code-header]   ← React portal
 *     div.chat-rich-code__body
 *       div.chat-rich-code__gutter[aria-hidden]           ← "1\n2\n3"
 *       textarea.chat-rich-code__input[data-chat-code-input]
 *
 * The code lives in a `<textarea>`, so every space, tab and blank line is
 * kept exactly as typed or pasted, Enter always means a new line and paste
 * is always plain text. Nothing here parses HTML.
 */
import type { ChatCodeBlock } from "./chatMarkup";

export const CHAT_CODE_SELECTOR = "[data-chat-code]";
const INPUT_SELECTOR = "[data-chat-code-input]";
const HEADER_SELECTOR = "[data-chat-code-header]";
const GUTTER_SELECTOR = "[data-chat-code-gutter]";

let nextCodeID = 0;

/** The card element that holds `node`, if any. */
export function chatCodeCardOf(node: Node | null): HTMLElement | null {
  const element =
    node?.nodeType === Node.ELEMENT_NODE
      ? (node as Element)
      : (node?.parentElement ?? null);
  return element?.closest<HTMLElement>(CHAT_CODE_SELECTOR) ?? null;
}

/** Not a type guard on purpose: a plain `HTMLElement` may or may not be one. */
export function isChatCodeCard(node: Node | null | undefined): boolean {
  return (
    node?.nodeType === Node.ELEMENT_NODE &&
    (node as Element).hasAttribute("data-chat-code")
  );
}

export function chatCodeInput(card: Element): HTMLTextAreaElement | null {
  return card.querySelector<HTMLTextAreaElement>(INPUT_SELECTOR);
}

export function chatCodeHeader(card: Element): HTMLElement | null {
  return card.querySelector<HTMLElement>(HEADER_SELECTOR);
}

export function chatCodeID(card: HTMLElement): string {
  let id = card.dataset.chatCodeId;
  if (!id) {
    nextCodeID += 1;
    id = `chat-code-${nextCodeID}`;
    card.dataset.chatCodeId = id;
  }
  return id;
}

/** The card's code and fence tag, exactly as the textarea holds them. */
export function readChatCodeCard(card: Element): ChatCodeBlock {
  return {
    tag: card.getAttribute("data-chat-code-tag") ?? "",
    text: chatCodeInput(card)?.value ?? "",
  };
}

export function chatCodeLineCount(text: string): number {
  let count = 1;
  for (const character of text) if (character === "\n") count += 1;
  return count;
}

/** Keeps the line-number gutter and the textarea height in step. */
export function syncChatCodeCard(card: Element) {
  const input = chatCodeInput(card);
  if (!input) return;
  const lines = chatCodeLineCount(input.value);
  if (input.rows !== lines) input.rows = lines;
  const gutter = card.querySelector<HTMLElement>(GUTTER_SELECTOR);
  if (gutter && gutter.dataset.lines !== String(lines)) {
    gutter.dataset.lines = String(lines);
    gutter.textContent = Array.from(
      { length: lines },
      (_, index) => index + 1,
    ).join("\n");
  }
}

export function setChatCodeTag(card: Element, tag: string) {
  card.setAttribute("data-chat-code-tag", tag);
}

/** Builds an empty-headed card; the composer portals its header controls. */
export function createChatCodeCard(
  ownerDocument: Document,
  code: ChatCodeBlock,
): HTMLElement {
  const card = ownerDocument.createElement("div");
  card.className = "chat-rich-code";
  card.setAttribute("contenteditable", "false");
  card.setAttribute("data-chat-code", "");
  setChatCodeTag(card, code.tag);
  chatCodeID(card);

  const header = ownerDocument.createElement("div");
  header.className = "chat-rich-code__header";
  header.setAttribute("data-chat-code-header", "");

  const body = ownerDocument.createElement("div");
  body.className = "chat-rich-code__body";
  const gutter = ownerDocument.createElement("div");
  gutter.className = "chat-rich-code__gutter";
  gutter.setAttribute("aria-hidden", "true");
  gutter.setAttribute("data-chat-code-gutter", "");
  const input = ownerDocument.createElement("textarea");
  input.className = "chat-rich-code__input";
  input.setAttribute("data-chat-code-input", "");
  input.setAttribute("autocapitalize", "off");
  input.setAttribute("autocomplete", "off");
  input.setAttribute("autocorrect", "off");
  input.setAttribute("wrap", "off");
  input.spellcheck = false;
  input.value = code.text;
  body.append(gutter, input);
  card.append(header, body);
  syncChatCodeCard(card);
  return card;
}

/** An empty editor line (`<div><br></div>`, what the browser makes). */
export function createChatEditorLine(ownerDocument: Document): HTMLElement {
  const line = ownerDocument.createElement("div");
  line.append(ownerDocument.createElement("br"));
  return line;
}

/**
 * Every card has an editable line after it, so there is always somewhere to
 * click, arrow or type below a code block (Teams keeps one too).
 */
export function ensureLineAfterChatCode(root: HTMLElement) {
  for (const card of Array.from(
    root.querySelectorAll<HTMLElement>(CHAT_CODE_SELECTOR),
  )) {
    const next = card.nextSibling;
    if (!next || isChatCodeCard(next)) {
      card.after(createChatEditorLine(root.ownerDocument));
    }
  }
}

/** The editor's top-level child that holds `node`. */
export function topLevelChild(root: HTMLElement, node: Node | null) {
  let cursor: Node | null = node;
  while (cursor && cursor.parentNode !== root) cursor = cursor.parentNode;
  return cursor && cursor.parentNode === root ? cursor : null;
}

/** Caret positions inside a code textarea, by line. */
export function chatCodeCaret(input: HTMLTextAreaElement) {
  const { selectionEnd, selectionStart, value } = input;
  const collapsed = selectionStart === selectionEnd;
  return {
    atEnd: collapsed && selectionStart === value.length,
    atStart: collapsed && selectionStart === 0,
    collapsed,
    onFirstLine: collapsed && !value.slice(0, selectionStart).includes("\n"),
    onLastLine: collapsed && !value.slice(selectionEnd).includes("\n"),
  };
}
