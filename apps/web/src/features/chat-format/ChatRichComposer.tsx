import {
  Menu,
  MenuContent,
  MenuItem,
  MenuRadioGroup,
  MenuRadioItem,
  MenuTrigger,
} from "@tutorhub/ui";
import {
  ALargeSmall,
  AlignCenter,
  AlignLeft,
  AlignRight,
  Baseline,
  Bold,
  ChevronDown,
  Italic,
  List,
  ListOrdered,
  MoreHorizontal,
  Redo2,
  RemoveFormatting,
  SquareCode,
  Strikethrough,
  Underline,
  Undo2,
  type LucideIcon,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type ClipboardEvent,
  type DragEvent,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import { useI18n, type TranslationKey } from "../../app/i18n";
import {
  CHAT_CODE_SELECTOR,
  chatCodeCardOf,
  chatCodeCaret,
  chatCodeHeader,
  chatCodeID,
  chatCodeInput,
  createChatCodeCard,
  createChatEditorLine,
  ensureLineAfterChatCode,
  isChatCodeCard,
  setChatCodeTag,
  syncChatCodeCard,
  topLevelChild,
} from "./chatCodeEditor";
import {
  CHAT_CODE_LANGUAGES,
  chatCodeLanguageForTag,
  chatCodeLanguageLabel,
} from "./chatCodeLanguages";
import {
  CHAT_COLOR_SWATCHES,
  CHAT_DEFAULT_COLOR_SWATCH,
  CHAT_FONT_SIZE_VALUES,
  type ChatCaretFormat,
  chatEditorNodesText,
  groupChatEditorLines,
  isChatEditorEmpty,
  readChatCaretFormat,
  readChatEditor,
  writeChatEditor,
} from "./chatEditorDom";
import {
  CHAT_TEXT_COLORS,
  type ChatAlign,
  type ChatTextColor,
  type ChatTextSize,
  isChatTextColor,
  isChatTextSize,
  parseChatMarkup,
  serializeChatDocument,
} from "./chatMarkup";
import "./chatFormat.css";

/** Imperative API the composers use for focus, mentions and emoji. */
export interface ChatRichEditorHandle {
  clear(): void;
  focus(options?: { atEnd?: boolean }): void;
  /** Inserts at the caret; `focus: false` keeps focus where it is. */
  insertText(text: string, options?: { focus?: boolean }): void;
}

export interface ChatRichComposerProps {
  ariaDescribedBy?: string;
  ariaInvalid?: boolean;
  ariaLabel: string;
  disabled?: boolean;
  /** The contenteditable element (for focus return and the emoji picker). */
  editorRef: RefObject<HTMLDivElement | null>;
  handleRef?: Ref<ChatRichEditorHandle>;
  id: string;
  /** Markup shown when the editor mounts; later changes are ignored. */
  initialMarkup: string;
  /** Extra class for the portalled menus (theme tokens). */
  menuClassName?: string;
  onChange: (markup: string) => void;
  /** Escape in the editor; return true when handled. */
  onEscape?: () => boolean;
  onPasteFiles?: (files: File[]) => void;
  onSubmit: () => void;
  placeholder: string;
  /** Classroom chat sends on Enter; Messages sends on Ctrl/⌘+Enter. */
  submitOnEnter: boolean;
  toolbarOpen: boolean;
  variant: "conversation" | "classroom";
}

type FormatCommand =
  | "bold"
  | "italic"
  | "underline"
  | "strikeThrough"
  | "insertOrderedList"
  | "insertUnorderedList"
  | "justifyLeft"
  | "justifyCenter"
  | "justifyRight"
  | "insertParagraph"
  | "removeFormat"
  | "undo"
  | "redo";

const DEFAULT_CARET: ChatCaretFormat = {
  align: "left",
  kind: "text",
  style: {},
};

const COLOR_LABEL: Readonly<Record<ChatTextColor, TranslationKey>> = {
  blue: "chatFormat.colorBlue",
  gray: "chatFormat.colorGray",
  green: "chatFormat.colorGreen",
  orange: "chatFormat.colorOrange",
  purple: "chatFormat.colorPurple",
  red: "chatFormat.colorRed",
};

const SIZE_OPTIONS: readonly {
  label: TranslationKey;
  value: ChatTextSize | "normal";
}[] = [
  { label: "chatFormat.sizeSmall", value: "small" },
  { label: "chatFormat.sizeNormal", value: "normal" },
  { label: "chatFormat.sizeLarge", value: "large" },
  { label: "chatFormat.sizeHuge", value: "huge" },
];

const ALIGN_OPTIONS: readonly {
  command: FormatCommand;
  icon: LucideIcon;
  key: string;
  label: TranslationKey;
  value: ChatAlign;
}[] = [
  {
    command: "justifyLeft",
    icon: AlignLeft,
    key: "L",
    label: "chatFormat.alignLeft",
    value: "left",
  },
  {
    command: "justifyCenter",
    icon: AlignCenter,
    key: "E",
    label: "chatFormat.alignCenter",
    value: "center",
  },
  {
    command: "justifyRight",
    icon: AlignRight,
    key: "R",
    label: "chatFormat.alignRight",
    value: "right",
  },
];

function isApplePlatform() {
  if (typeof navigator === "undefined") return false;
  const platform =
    (navigator as Navigator & { userAgentData?: { platform?: string } })
      .userAgentData?.platform ?? navigator.platform;
  return /mac|iphone|ipad/i.test(platform);
}

/** Visible and ARIA shortcut text for a modifier chord ("Ctrl+Shift+7"). */
function shortcut(keys: string, shift = false) {
  const apple = isApplePlatform();
  return {
    aria: `${apple ? "Meta" : "Control"}+${shift ? "Shift+" : ""}${keys}`,
    label: `${apple ? "⌘" : "Ctrl"}+${shift ? "Shift+" : ""}${keys}`,
  };
}

/**
 * `document.execCommand` is deprecated but remains the only editing API
 * that keeps the browser's own undo stack; every browser still ships it.
 */
function execute(command: string, value?: string) {
  try {
    return document.execCommand(command, false, value);
  } catch {
    return false;
  }
}

function sameCaret(left: ChatCaretFormat, right: ChatCaretFormat) {
  return JSON.stringify(left) === JSON.stringify(right);
}

function rangeInside(element: HTMLElement, range: Range | null | undefined) {
  return Boolean(range && element.contains(range.commonAncestorContainer));
}

/** A range the text editor can use: inside the field, outside code cards. */
function textRangeInside(
  element: HTMLElement,
  range: Range | null | undefined,
) {
  return (
    rangeInside(element, range) &&
    chatCodeCardOf((range as Range).commonAncestorContainer) === null
  );
}

function isCodeInput(
  target: EventTarget | null,
): target is HTMLTextAreaElement {
  return (
    target instanceof HTMLTextAreaElement &&
    target.hasAttribute("data-chat-code-input")
  );
}

/** Puts a collapsed caret at the start or end of a line's text. */
function caretRangeIn(node: Node, atEnd: boolean): Range {
  let cursor: Node = node;
  while (cursor.nodeType === Node.ELEMENT_NODE && !isChatCodeCard(cursor)) {
    const child: ChildNode | null = atEnd
      ? cursor.lastChild
      : cursor.firstChild;
    if (!child || child.nodeName === "BR") break;
    cursor = child;
  }
  const range = (node.ownerDocument ?? document).createRange();
  if (cursor.nodeType === Node.TEXT_NODE) {
    const offset = atEnd ? (cursor.nodeValue ?? "").length : 0;
    range.setStart(cursor, offset);
  } else {
    range.selectNodeContents(cursor);
    range.collapse(!atEnd);
  }
  range.collapse(true);
  return range;
}

/** Whether a collapsed caret sits on the first/last visual line of a block. */
function caretOnEdgeLine(range: Range, block: Element, edge: "top" | "bottom") {
  const caret = range.getBoundingClientRect?.();
  const box = block.getBoundingClientRect?.();
  if (!caret || !box || caret.height === 0) return true;
  return edge === "top"
    ? caret.top - box.top < caret.height * 0.75
    : box.bottom - caret.bottom < caret.height * 0.75;
}

interface CodeBlockEntry {
  card: HTMLElement;
  header: HTMLElement;
  id: string;
  tag: string;
}

function sameCodeBlocks(left: CodeBlockEntry[], right: CodeBlockEntry[]) {
  return (
    left.length === right.length &&
    left.every((entry, index) => {
      const other = right[index];
      return (
        other !== undefined &&
        other.id === entry.id &&
        other.tag === entry.tag &&
        other.header === entry.header &&
        other.card === entry.card
      );
    })
  );
}

/** Formatting items the toolbar greys out while the caret is in code. */
const FORMAT_ITEMS = new Set([
  "size",
  "bold",
  "italic",
  "underline",
  "strike",
  "color",
  "align",
  "numbered",
  "bulleted",
  "clear",
]);

/**
 * MSG-RICH-COMPOSE-01: the "Format text" composer (Gmail compose + Zoom
 * chat). A contenteditable field edited with the browser's own commands,
 * read back into chat markup on every change; an APG toolbar on top. Paste
 * and drop only ever insert plain text.
 *
 * MSG-TEAMS-CODE-ZALO-MENU-01: Microsoft Teams code blocks (`Ctrl+Shift+B`)
 * are atomic cards in the field (see `chatCodeEditor.ts`) whose header
 * controls are React portals: a language picker and a "…" menu.
 */
export function ChatRichComposer({
  ariaDescribedBy,
  ariaInvalid,
  ariaLabel,
  disabled = false,
  editorRef,
  handleRef,
  id,
  initialMarkup,
  menuClassName,
  onChange,
  onEscape,
  onPasteFiles,
  onSubmit,
  placeholder,
  submitOnEnter,
  toolbarOpen,
  variant,
}: ChatRichComposerProps) {
  const { t } = useI18n();
  const savedRange = useRef<Range | null>(null);
  const [initial] = useState(initialMarkup);
  const [empty, setEmpty] = useState(() => initialMarkup.trim().length === 0);
  const [caret, setCaret] = useState<ChatCaretFormat>(DEFAULT_CARET);
  const [codeBlocks, setCodeBlocks] = useState<CodeBlockEntry[]>([]);
  // The code block the caret was last in, while the caret is still there
  // (the toolbar keeps that context when focus moves onto it).
  const codeTarget = useRef<HTMLTextAreaElement | null>(null);
  const [codeActive, setCodeActive] = useState(false);
  const pendingMenuFocus = useRef<(() => void) | null>(null);
  const toolbarID = useId();
  const codeHintID = useId();

  const setCodeContext = useCallback((input: HTMLTextAreaElement | null) => {
    codeTarget.current = input;
    setCodeActive(input !== null);
  }, []);

  const activeCodeInput = () => {
    const input = codeTarget.current;
    return input?.isConnected ? input : null;
  };

  const codeInputLabel = useCallback(
    (tag: string) =>
      t("chatFormat.codeInput", {
        language: chatCodeLanguageLabel(tag) || t("chatFormat.codeBlock"),
      }),
    [t],
  );

  /** Finds the code cards in the field and keeps their portals in step. */
  const syncCode = useCallback(() => {
    const element = editorRef.current;
    if (!element) return;
    const seen = new Set<string>();
    const next: CodeBlockEntry[] = [];
    for (const card of Array.from(
      element.querySelectorAll<HTMLElement>(CHAT_CODE_SELECTOR),
    )) {
      let cardID = chatCodeID(card);
      if (seen.has(cardID)) {
        // A copy of a card (undo, drag) gets its own portal.
        delete card.dataset.chatCodeId;
        cardID = chatCodeID(card);
      }
      seen.add(cardID);
      const header = chatCodeHeader(card);
      const input = chatCodeInput(card);
      if (!header || !input) continue;
      syncChatCodeCard(card);
      const tag = card.getAttribute("data-chat-code-tag") ?? "";
      const label = codeInputLabel(tag);
      if (input.getAttribute("aria-label") !== label) {
        input.setAttribute("aria-label", label);
      }
      if (input.getAttribute("aria-describedby") !== codeHintID) {
        input.setAttribute("aria-describedby", codeHintID);
      }
      input.disabled = disabled;
      next.push({ card, header, id: cardID, tag });
    }
    setCodeBlocks((current) =>
      sameCodeBlocks(current, next) ? current : next,
    );
    if (codeTarget.current && !codeTarget.current.isConnected) {
      setCodeContext(null);
    }
  }, [codeHintID, codeInputLabel, disabled, editorRef, setCodeContext]);

  useLayoutEffect(() => {
    const element = editorRef.current;
    if (element) writeChatEditor(element, parseChatMarkup(initial));
    syncCode();
    // Only the first markup seeds the field; later syncs follow the DOM.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editorRef, initial]);

  useLayoutEffect(() => {
    syncCode();
  }, [syncCode]);

  useEffect(() => {
    const onSelectionChange = () => {
      const element = editorRef.current;
      const selection = document.getSelection();
      if (!element || !selection || selection.rangeCount === 0) return;
      const range = selection.getRangeAt(0);
      if (!textRangeInside(element, range)) return;
      savedRange.current = range.cloneRange();
      if (document.activeElement === element && codeTarget.current) {
        setCodeContext(null);
      }
      const next = readChatCaretFormat(selection.focusNode, element);
      setCaret((current) => (sameCaret(current, next) ? current : next));
    };
    document.addEventListener("selectionchange", onSelectionChange);
    return () =>
      document.removeEventListener("selectionchange", onSelectionChange);
  }, [editorRef, setCodeContext]);

  const refreshCaret = () => {
    const element = editorRef.current;
    const selection = document.getSelection();
    if (!element || !selection || selection.rangeCount === 0) return;
    if (!textRangeInside(element, selection.getRangeAt(0))) return;
    const next = readChatCaretFormat(selection.focusNode, element);
    setCaret((current) => (sameCaret(current, next) ? current : next));
  };

  const emitChange = () => {
    const element = editorRef.current;
    if (!element) return;
    onChange(serializeChatDocument(readChatEditor(element)));
    setEmpty(isChatEditorEmpty(element));
    syncCode();
  };

  const selectRange = (range: Range) => {
    const selection = document.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    savedRange.current = range.cloneRange();
  };

  const placeCaretAtEnd = (element: HTMLElement) => {
    const range = document.createRange();
    range.selectNodeContents(element);
    range.collapse(false);
    selectRange(range);
  };

  /** Focuses the field and puts back the selection the toolbar borrowed. */
  const restoreSelection = () => {
    const element = editorRef.current;
    if (!element) return false;
    const selection = document.getSelection();
    if (!selection) return false;
    // Already editing: the live caret wins over the saved one (selectionchange
    // fires late, so the saved range can trail fast typing).
    if (
      document.activeElement === element &&
      selection.rangeCount > 0 &&
      textRangeInside(element, selection.getRangeAt(0))
    ) {
      return true;
    }
    element.focus({ preventScroll: true });
    if (textRangeInside(element, savedRange.current)) {
      selection.removeAllRanges();
      selection.addRange(savedRange.current as Range);
    } else if (
      selection.rangeCount === 0 ||
      !textRangeInside(element, selection.getRangeAt(0))
    ) {
      placeCaretAtEnd(element);
    }
    return true;
  };

  /* ---------- Code blocks (Microsoft Teams) ---------- */

  const focusCode = (card: Element, where: "start" | "end") => {
    const input = chatCodeInput(card);
    if (!input || input.disabled) return;
    input.focus({ preventScroll: false });
    const position = where === "start" ? 0 : input.value.length;
    input.setSelectionRange(position, position);
    setCodeContext(input);
  };

  /** Moves the caret out of a card to the line above or below it. */
  const leaveCode = (card: HTMLElement, side: "before" | "after") => {
    const element = editorRef.current;
    if (!element) return;
    let target: Node | null =
      side === "before" ? card.previousSibling : card.nextSibling;
    if (!target || isChatCodeCard(target)) {
      const line = createChatEditorLine(document);
      if (side === "before") card.before(line);
      else card.after(line);
      target = line;
    }
    element.focus({ preventScroll: true });
    selectRange(caretRangeIn(target, side === "before"));
    setCodeContext(null);
    refreshCaret();
  };

  /** Deletes a card; the caret lands on the line above (or below). */
  const removeCode = (card: HTMLElement) => {
    const element = editorRef.current;
    if (!element) return;
    const previous = card.previousSibling;
    const next = card.nextSibling;
    card.remove();
    let target: Node | null = previous ?? next;
    if (!target) {
      target = createChatEditorLine(document);
      element.append(target);
    }
    setCodeContext(null);
    emitChange();
    pendingMenuFocus.current = () => {
      element.focus({ preventScroll: true });
      selectRange(caretRangeIn(target as Node, previous !== null));
    };
  };

  /** "Convert to plain text": one editor line per code line. */
  const codeToText = (card: HTMLElement) => {
    const element = editorRef.current;
    const input = chatCodeInput(card);
    if (!element || !input) return;
    let last: HTMLElement | null = null;
    for (const text of input.value.replace(/\r\n?/gu, "\n").split("\n")) {
      const line = document.createElement("div");
      if (text) line.append(document.createTextNode(text));
      else line.append(document.createElement("br"));
      card.before(line);
      last = line;
    }
    card.remove();
    setCodeContext(null);
    emitChange();
    const target = last;
    pendingMenuFocus.current = () => {
      element.focus({ preventScroll: true });
      if (target) selectRange(caretRangeIn(target, true));
    };
  };

  /**
   * Teams' code block button outside code: the lines the selection (or the
   * caret) touches become one code block; an empty line becomes an empty
   * block ready for typing.
   */
  const wrapInCode = () => {
    const element = editorRef.current;
    if (!element || !restoreSelection()) return;
    groupChatEditorLines(element);
    const selection = document.getSelection();
    const range =
      selection && selection.rangeCount > 0 ? selection.getRangeAt(0) : null;
    let units: ChildNode[] = [];
    if (range && textRangeInside(element, range)) {
      units = Array.from(element.childNodes).filter((child) =>
        range.intersectsNode(child),
      );
      // A selection that ends at the very start of a line leaves it out.
      const last = units[units.length - 1];
      if (!range.collapsed && last && units.length > 1) {
        const head = document.createRange();
        head.setStart(last, 0);
        head.setEnd(range.endContainer, range.endOffset);
        if (head.toString() === "") units.pop();
      }
      if (units.length === 0) {
        const at =
          range.startContainer === element
            ? (element.childNodes[range.startOffset - 1] ??
              element.childNodes[range.startOffset] ??
              null)
            : topLevelChild(element, range.startContainer);
        if (at) units = [at as ChildNode];
      }
    }
    units = units.filter((unit) => !isChatCodeCard(unit));
    const card = createChatCodeCard(document, {
      tag: "",
      text: chatEditorNodesText(units),
    });
    const first = units[0];
    if (first) first.before(card);
    else element.append(card);
    for (const unit of units) unit.remove();
    ensureLineAfterChatCode(element);
    emitChange();
    focusCode(card, "end");
  };

  const toggleCode = () => {
    if (disabled) return;
    const input = activeCodeInput();
    const card = input ? chatCodeCardOf(input) : null;
    if (card) {
      codeToText(card);
      const focus = pendingMenuFocus.current;
      pendingMenuFocus.current = null;
      focus?.();
      return;
    }
    wrapInCode();
  };

  const setCodeLanguage = (card: HTMLElement, tag: string) => {
    setChatCodeTag(card, tag);
    emitChange();
    pendingMenuFocus.current = () => focusCode(card, "end");
  };

  const onCodeKeyDown = (
    event: KeyboardEvent<HTMLDivElement>,
    input: HTMLTextAreaElement,
  ) => {
    const card = chatCodeCardOf(input);
    if (!card) return;
    const modifier = event.ctrlKey || event.metaKey;
    const position = chatCodeCaret(input);
    if (event.key === "Enter") {
      if (modifier) {
        event.preventDefault();
        onSubmit();
        return;
      }
      // Teams: Enter on the empty last line leaves the block; any other
      // Enter is a new code line (never a send, even in the room chat).
      if (
        !event.shiftKey &&
        !event.altKey &&
        position.atEnd &&
        input.value.endsWith("\n")
      ) {
        event.preventDefault();
        if (!execute("delete")) input.value = input.value.slice(0, -1);
        leaveCode(card, "after");
        emitChange();
      }
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      leaveCode(card, "after");
      return;
    }
    if (event.key === "F10" && event.altKey) {
      event.preventDefault();
      document
        .getElementById(toolbarID)
        ?.querySelector<HTMLElement>('[tabindex="0"]')
        ?.focus();
      return;
    }
    if (modifier && event.shiftKey && event.code === "KeyB") {
      event.preventDefault();
      toggleCode();
      return;
    }
    if (event.shiftKey || event.altKey || modifier) return;
    if (
      (event.key === "ArrowUp" && position.onFirstLine) ||
      (event.key === "ArrowLeft" && position.atStart)
    ) {
      event.preventDefault();
      leaveCode(card, "before");
    } else if (
      (event.key === "ArrowDown" && position.onLastLine) ||
      (event.key === "ArrowRight" && position.atEnd)
    ) {
      event.preventDefault();
      leaveCode(card, "after");
    } else if (event.key === "Backspace" && input.value === "") {
      event.preventDefault();
      removeCode(card);
      const focus = pendingMenuFocus.current;
      pendingMenuFocus.current = null;
      focus?.();
    }
  };

  /** Arrow/Backspace/Delete next to a card step into it (Teams). */
  const stepIntoCode = (event: KeyboardEvent<HTMLDivElement>) => {
    const element = editorRef.current;
    const selection = document.getSelection();
    if (!element || !selection || selection.rangeCount === 0) return false;
    const range = selection.getRangeAt(0);
    if (!range.collapsed || !textRangeInside(element, range)) return false;
    const block =
      range.startContainer === element
        ? (element.childNodes[range.startOffset] ?? null)
        : topLevelChild(element, range.startContainer);
    if (!block) return false;
    const down = event.key === "ArrowDown" || event.key === "Delete";
    const neighbour = down ? block.nextSibling : block.previousSibling;
    if (!isChatCodeCard(neighbour)) return false;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      if (
        block.nodeType === Node.ELEMENT_NODE &&
        !caretOnEdgeLine(range, block as Element, down ? "bottom" : "top")
      ) {
        return false;
      }
    } else {
      const edge = document.createRange();
      edge.selectNodeContents(block);
      if (down) edge.setStart(range.endContainer, range.endOffset);
      else edge.setEnd(range.startContainer, range.startOffset);
      if (edge.toString().replace(/[\u200b\ufeff]/gu, "") !== "") return false;
      const blank =
        (block.textContent ?? "").replace(/[\u200b\ufeff]/gu, "") === "" &&
        !(block as Element).querySelector?.("li");
      if (blank && event.key === "Backspace") {
        block.parentNode?.removeChild(block);
        emitChange();
      }
    }
    event.preventDefault();
    focusCode(neighbour as HTMLElement, down ? "start" : "end");
    return true;
  };

  const runCommand = (
    command: FormatCommand | "fontSize" | "foreColor",
    value?: string,
  ) => {
    if (disabled) return;
    const input = activeCodeInput();
    if (input) {
      // Inside code only history applies, to the code's own undo stack.
      if (command !== "undo" && command !== "redo") return;
      if (document.activeElement !== input)
        input.focus({ preventScroll: true });
      execute(command);
      emitChange();
      return;
    }
    if (!restoreSelection()) return;
    execute("styleWithCSS", "false");
    execute(command, value);
    emitChange();
    refreshCaret();
  };

  /** Inserts text without `execCommand` (focus stays where it is). */
  const insertAtRange = (text: string) => {
    const element = editorRef.current;
    if (!element) return;
    let range = textRangeInside(element, savedRange.current)
      ? (savedRange.current as Range)
      : null;
    if (!range) {
      range = document.createRange();
      range.selectNodeContents(element);
      range.collapse(false);
    }
    range.deleteContents();
    const node = document.createTextNode(text);
    range.insertNode(node);
    range.setStartAfter(node);
    range.collapse(true);
    savedRange.current = range.cloneRange();
    if (document.activeElement === element) {
      const selection = document.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
    }
  };

  const insertPlainText = (text: string) => {
    const lines = text.replace(/\r\n?/gu, "\n").split("\n");
    lines.forEach((line, index) => {
      if (index > 0 && !execute("insertParagraph")) insertAtRange("\n");
      if (line && !execute("insertText", line)) insertAtRange(line);
    });
  };

  /** Mentions and emoji typed while the caret is in code land in the code. */
  const insertIntoCode = (input: HTMLTextAreaElement, text: string) => {
    if (document.activeElement === input && execute("insertText", text)) {
      return;
    }
    input.setRangeText(text, input.selectionStart, input.selectionEnd, "end");
  };

  useImperativeHandle(handleRef, () => ({
    clear() {
      const element = editorRef.current;
      if (!element) return;
      element.replaceChildren();
      savedRange.current = null;
      setCodeContext(null);
      setCodeBlocks([]);
      setEmpty(true);
      setCaret(DEFAULT_CARET);
    },
    focus(options) {
      const element = editorRef.current;
      if (!element) return;
      const input = activeCodeInput();
      if (input && !options?.atEnd) {
        input.focus({ preventScroll: true });
        return;
      }
      element.focus({ preventScroll: true });
      if (options?.atEnd) placeCaretAtEnd(element);
    },
    insertText(text, options) {
      const element = editorRef.current;
      if (!element || disabled || !text) return;
      const input = activeCodeInput();
      if (input) {
        insertIntoCode(input, text);
      } else if (
        options?.focus !== false ||
        document.activeElement === element
      ) {
        restoreSelection();
        if (!execute("insertText", text)) insertAtRange(text);
      } else {
        insertAtRange(text);
      }
      emitChange();
    },
  }));

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    // IME composition (Vietnamese Telex/VNI): never act mid-word.
    if (event.nativeEvent.isComposing || event.keyCode === 229) return;
    if (isCodeInput(event.target)) {
      onCodeKeyDown(event, event.target);
      return;
    }
    const modifier = event.ctrlKey || event.metaKey;
    if (event.key === "Enter") {
      if (modifier || (submitOnEnter && !event.shiftKey && !event.altKey)) {
        event.preventDefault();
        onSubmit();
        return;
      }
      if (event.shiftKey) {
        // A new paragraph (or list item) rather than a soft break, so the
        // markup keeps one line per visible line.
        event.preventDefault();
        runCommand("insertParagraph");
      }
      return;
    }
    if (event.key === "Escape") {
      if (onEscape?.()) event.preventDefault();
      return;
    }
    if (event.key === "F10" && event.altKey) {
      event.preventDefault();
      document
        .getElementById(toolbarID)
        ?.querySelector<HTMLElement>('[tabindex="0"]')
        ?.focus();
      return;
    }
    if (
      !modifier &&
      !event.shiftKey &&
      !event.altKey &&
      ["ArrowDown", "ArrowUp", "Backspace", "Delete"].includes(event.key) &&
      stepIntoCode(event)
    ) {
      return;
    }
    if (!modifier || event.altKey) return;
    if (event.shiftKey && event.code === "KeyB") {
      // Teams' code block shortcut (Ctrl+Shift+B / ⌘+Shift+B).
      event.preventDefault();
      toggleCode();
      return;
    }
    let command: FormatCommand | null = null;
    if (!event.shiftKey) {
      const key = event.key.toLowerCase();
      if (key === "b") command = "bold";
      else if (key === "i") command = "italic";
      else if (key === "u") command = "underline";
      else if (key === "\\") command = "removeFormat";
    } else {
      const byCode: Readonly<Record<string, FormatCommand>> = {
        Digit7: "insertOrderedList",
        Digit8: "insertUnorderedList",
        KeyE: "justifyCenter",
        KeyL: "justifyLeft",
        KeyR: "justifyRight",
        KeyX: "strikeThrough",
      };
      command = byCode[event.code] ?? null;
    }
    if (command) {
      event.preventDefault();
      runCommand(command);
    }
  };

  const onPaste = (event: ClipboardEvent<HTMLDivElement>) => {
    const files = Array.from(event.clipboardData.files);
    if (isCodeInput(event.target)) {
      // The textarea pastes plain text itself, every space kept.
      if (files.length > 0) {
        event.preventDefault();
        onPasteFiles?.(files);
      }
      return;
    }
    const text = event.clipboardData.getData("text/plain");
    event.preventDefault();
    if (files.length > 0) onPasteFiles?.(files);
    if (text) {
      insertPlainText(text);
      emitChange();
    }
  };

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    if (Array.from(event.dataTransfer.types).includes("Files")) {
      // Files bubble to the composer's own drop handler (when it has one).
      if (!onPasteFiles) event.preventDefault();
      return;
    }
    // A code textarea takes dropped text as plain text by itself.
    if (isCodeInput(event.target)) return;
    event.preventDefault();
    const text = event.dataTransfer.getData("text/plain");
    if (!text) return;
    const caretAt = (
      document as Document & {
        caretRangeFromPoint?: (x: number, y: number) => Range | null;
      }
    ).caretRangeFromPoint?.(event.clientX, event.clientY);
    const element = editorRef.current;
    if (element && caretAt && textRangeInside(element, caretAt)) {
      savedRange.current = caretAt;
    }
    restoreSelection();
    insertPlainText(text);
    emitChange();
  };

  /** A click on a card's gutter or padding puts the caret in its code. */
  const onMouseDown = (event: MouseEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    const card = chatCodeCardOf(target);
    if (
      !card ||
      isCodeInput(target) ||
      target.closest("[data-chat-code-header]")
    ) {
      return;
    }
    event.preventDefault();
    focusCode(card, "end");
  };

  const menuClasses = ["chat-format-menu", menuClassName]
    .filter(Boolean)
    .join(" ");

  return (
    <div
      className="chat-rich"
      data-toolbar={toolbarOpen ? "open" : undefined}
      data-variant={variant}
    >
      {toolbarOpen && (
        <ChatFormatToolbar
          caret={caret}
          codeActive={codeActive}
          disabled={disabled}
          id={toolbarID}
          menuClassName={menuClassName}
          onCode={toggleCode}
          onCommand={runCommand}
          onReturnFocus={() => {
            const input = activeCodeInput();
            if (input) input.focus({ preventScroll: true });
            else restoreSelection();
          }}
          t={t}
          variant={variant}
        />
      )}
      <div
        aria-describedby={ariaDescribedBy}
        aria-disabled={disabled || undefined}
        aria-invalid={ariaInvalid || undefined}
        aria-label={ariaLabel}
        aria-multiline="true"
        aria-placeholder={placeholder}
        className="chat-rich__editor"
        contentEditable={!disabled}
        data-empty={empty ? "true" : undefined}
        data-placeholder={placeholder}
        id={id}
        onBlur={(event) => {
          if (isCodeInput(event.target)) return;
          const selection = document.getSelection();
          const element = editorRef.current;
          if (element && selection && selection.rangeCount > 0) {
            const range = selection.getRangeAt(0);
            if (textRangeInside(element, range))
              savedRange.current = range.cloneRange();
          }
        }}
        onDrop={onDrop}
        onFocus={(event) => {
          if (isCodeInput(event.target)) {
            setCodeContext(event.target);
            return;
          }
          execute("defaultParagraphSeparator", "div");
          if (event.target === editorRef.current) setCodeContext(null);
        }}
        onInput={emitChange}
        onKeyDown={onKeyDown}
        onKeyUp={refreshCaret}
        onMouseDown={onMouseDown}
        onMouseUp={refreshCaret}
        onPaste={onPaste}
        ref={editorRef}
        role="textbox"
        suppressContentEditableWarning
        tabIndex={disabled ? -1 : 0}
      />
      <span className="chat-rich__sr" id={codeHintID}>
        {t("chatFormat.codeHint", {
          send: shortcut("Enter").label,
        })}
      </span>
      {codeBlocks.map((block) =>
        createPortal(
          <ChatCodeBlockHeader
            disabled={disabled}
            menuClassName={menuClasses}
            onCloseMenu={() => {
              const focus = pendingMenuFocus.current;
              pendingMenuFocus.current = null;
              if (focus) focus();
              else if (block.card.isConnected) focusCode(block.card, "end");
            }}
            onLanguage={(tag) => setCodeLanguage(block.card, tag)}
            onRemove={() => removeCode(block.card)}
            onToText={() => codeToText(block.card)}
            tag={block.tag}
            t={t}
            variant={variant}
          />,
          block.header,
          block.id,
        ),
      )}
    </div>
  );
}

type Translate = ReturnType<typeof useI18n>["t"];

/** The Teams card header: `[<>] Plain Text ▾` on the left, `…` on the right. */
function ChatCodeBlockHeader({
  disabled,
  menuClassName,
  onCloseMenu,
  onLanguage,
  onRemove,
  onToText,
  tag,
  t,
  variant,
}: {
  disabled: boolean;
  menuClassName: string;
  onCloseMenu: () => void;
  onLanguage: (tag: string) => void;
  onRemove: () => void;
  onToText: () => void;
  tag: string;
  t: Translate;
  variant: "conversation" | "classroom";
}) {
  const language = chatCodeLanguageForTag(tag);
  const label = chatCodeLanguageLabel(tag) || t("chatFormat.codeBlock");
  const menuProps = {
    className: menuClassName,
    "data-theme": variant === "classroom" ? "dark" : undefined,
    "data-variant": variant,
    onCloseAutoFocus: (event: Event) => {
      event.preventDefault();
      onCloseMenu();
    },
  };
  return (
    <>
      <Menu>
        <MenuTrigger asChild disabled={disabled}>
          <button
            aria-label={t("chatFormat.codeLanguage", { language: label })}
            className="chat-rich-code__language"
            type="button"
          >
            <SquareCode aria-hidden="true" />
            <span>{label}</span>
            <ChevronDown aria-hidden="true" />
          </button>
        </MenuTrigger>
        <MenuContent
          {...menuProps}
          align="start"
          className={`${menuClassName} chat-code-language-menu`}
          side="top"
        >
          <MenuRadioGroup
            onValueChange={(value) => {
              const next = CHAT_CODE_LANGUAGES.find(
                (item) => item.id === value,
              );
              if (next) onLanguage(next.fence);
            }}
            value={language?.id ?? ""}
          >
            {CHAT_CODE_LANGUAGES.map((item) => (
              <MenuRadioItem key={item.id} value={item.id}>
                {item.label}
              </MenuRadioItem>
            ))}
          </MenuRadioGroup>
        </MenuContent>
      </Menu>
      <Menu>
        <MenuTrigger asChild disabled={disabled}>
          <button
            aria-label={t("chatFormat.codeOptions")}
            className="chat-rich-code__more"
            type="button"
          >
            <MoreHorizontal aria-hidden="true" />
          </button>
        </MenuTrigger>
        <MenuContent {...menuProps} align="end" side="top">
          <MenuItem onSelect={onToText}>{t("chatFormat.codeToText")}</MenuItem>
          <MenuItem onSelect={onRemove} tone="danger">
            {t("chatFormat.codeRemove")}
          </MenuItem>
        </MenuContent>
      </Menu>
    </>
  );
}

function ToolbarButton({
  ariaKeyShortcuts,
  children,
  disabled,
  itemID,
  label,
  onActivate,
  pressed,
  tabIndex,
  tooltip,
}: {
  ariaKeyShortcuts?: string;
  children: ReactNode;
  disabled: boolean;
  itemID: string;
  label: string;
  onActivate: () => void;
  pressed?: boolean;
  tabIndex: number;
  tooltip: string;
}) {
  return (
    <button
      aria-keyshortcuts={ariaKeyShortcuts}
      aria-label={label}
      aria-pressed={pressed}
      className="chat-rich-toolbar__button"
      data-toolbar-item={itemID}
      data-tooltip={tooltip}
      disabled={disabled}
      onClick={onActivate}
      // Keep the editor's focus and selection while clicking.
      onMouseDown={(event) => event.preventDefault()}
      tabIndex={tabIndex}
      type="button"
    >
      {children}
    </button>
  );
}

function ChatFormatToolbar({
  caret,
  codeActive,
  disabled,
  id,
  menuClassName,
  onCode,
  onCommand,
  onReturnFocus,
  t,
  variant,
}: {
  caret: ChatCaretFormat;
  /** The caret is in a code block: formatting is greyed out (Teams). */
  codeActive: boolean;
  disabled: boolean;
  id: string;
  menuClassName?: string;
  onCode: () => void;
  onCommand: (
    command: FormatCommand | "fontSize" | "foreColor",
    value?: string,
  ) => void;
  onReturnFocus: () => void;
  t: Translate;
  variant: "conversation" | "classroom";
}) {
  const toolbar = useRef<HTMLDivElement>(null);
  const [current, setCurrent] = useState("bold");
  const formatDisabled = disabled || codeActive;

  // Roving tabindex (APG toolbar): one tab stop, arrows move between items.
  // While formatting is greyed out the code block button holds the stop.
  const tabStop = codeActive && FORMAT_ITEMS.has(current) ? "code" : current;
  const tabFor = (itemID: string) => (itemID === tabStop ? 0 : -1);

  const visibleItems = () =>
    Array.from(
      toolbar.current?.querySelectorAll<HTMLElement>("[data-toolbar-item]") ??
        [],
    ).filter(
      (item) =>
        !(item as HTMLButtonElement).disabled &&
        window.getComputedStyle(item).display !== "none",
    );

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const items = visibleItems();
    const index = items.findIndex((item) => item === document.activeElement);
    let next: HTMLElement | undefined;
    if (event.key === "ArrowRight") next = items[(index + 1) % items.length];
    else if (event.key === "ArrowLeft")
      next = items[(index - 1 + items.length) % items.length];
    else if (event.key === "Home") next = items[0];
    else if (event.key === "End") next = items[items.length - 1];
    else if (event.key === "Escape") {
      event.preventDefault();
      onReturnFocus();
      return;
    }
    if (!next) return;
    event.preventDefault();
    setCurrent(next.dataset.toolbarItem ?? "bold");
    next.focus();
  };

  const tip = (label: string, keys?: { label: string }) =>
    keys
      ? t("chatFormat.withShortcut", { label, shortcut: keys.label })
      : label;

  const undo = shortcut("Z");
  const redo = isApplePlatform() ? shortcut("Z", true) : shortcut("Y");
  const bold = shortcut("B");
  const italic = shortcut("I");
  const underline = shortcut("U");
  const strike = shortcut("X", true);
  const numbered = shortcut("7", true);
  const bulleted = shortcut("8", true);
  const clear = shortcut("\\");
  const code = shortcut("B", true);
  const alignOption =
    ALIGN_OPTIONS.find((option) => option.value === caret.align) ??
    ALIGN_OPTIONS[0];
  const AlignIcon = alignOption?.icon ?? AlignLeft;
  const color = caret.style.color;
  const size = caret.style.size ?? "normal";
  const menuClasses = ["chat-format-menu", menuClassName]
    .filter(Boolean)
    .join(" ");
  const menuProps = {
    align: "start" as const,
    className: menuClasses,
    // The room panel is always dark; its portalled menus follow.
    "data-theme": variant === "classroom" ? "dark" : undefined,
    "data-variant": variant,
    onCloseAutoFocus: (event: Event) => {
      event.preventDefault();
      onReturnFocus();
    },
    side: "top" as const,
  };

  return (
    <div
      aria-label={t("chatFormat.toolbar")}
      className="chat-rich-toolbar"
      id={id}
      onFocus={(event) => {
        const itemID = (event.target as HTMLElement).dataset.toolbarItem;
        if (itemID) setCurrent(itemID);
      }}
      onKeyDown={onKeyDown}
      ref={toolbar}
      role="toolbar"
    >
      <span className="chat-rich-toolbar__group chat-rich-toolbar__group--history">
        <ToolbarButton
          ariaKeyShortcuts={undo.aria}
          disabled={disabled}
          itemID="undo"
          tabIndex={tabFor("undo")}
          label={t("chatFormat.undo")}
          onActivate={() => onCommand("undo")}
          tooltip={tip(t("chatFormat.undo"), undo)}
        >
          <Undo2 aria-hidden="true" />
        </ToolbarButton>
        <ToolbarButton
          ariaKeyShortcuts={redo.aria}
          disabled={disabled}
          itemID="redo"
          tabIndex={tabFor("redo")}
          label={t("chatFormat.redo")}
          onActivate={() => onCommand("redo")}
          tooltip={tip(t("chatFormat.redo"), redo)}
        >
          <Redo2 aria-hidden="true" />
        </ToolbarButton>
      </span>
      <span className="chat-rich-toolbar__group">
        <Menu>
          <MenuTrigger asChild disabled={formatDisabled}>
            <button
              aria-label={t("chatFormat.size")}
              className="chat-rich-toolbar__button chat-rich-toolbar__button--menu"
              data-toolbar-item="size"
              data-tooltip={t("chatFormat.size")}
              tabIndex={tabFor("size")}
              type="button"
            >
              <ALargeSmall aria-hidden="true" />
              <ChevronDown
                aria-hidden="true"
                className="chat-rich-toolbar__chevron"
              />
            </button>
          </MenuTrigger>
          <MenuContent {...menuProps}>
            <MenuRadioGroup
              onValueChange={(value) => {
                if (value === "normal" || isChatTextSize(value)) {
                  onCommand("fontSize", CHAT_FONT_SIZE_VALUES[value]);
                }
              }}
              value={size}
            >
              {SIZE_OPTIONS.map((option) => (
                <MenuRadioItem key={option.value} value={option.value}>
                  <span
                    className={`chat-format-menu__size chat-fmt-size--${option.value}`}
                  >
                    {t(option.label)}
                  </span>
                </MenuRadioItem>
              ))}
            </MenuRadioGroup>
          </MenuContent>
        </Menu>
      </span>
      <span className="chat-rich-toolbar__group">
        <ToolbarButton
          ariaKeyShortcuts={bold.aria}
          disabled={formatDisabled}
          itemID="bold"
          tabIndex={tabFor("bold")}
          label={t("chatFormat.bold")}
          onActivate={() => onCommand("bold")}
          pressed={caret.style.bold === true}
          tooltip={tip(t("chatFormat.bold"), bold)}
        >
          <Bold aria-hidden="true" />
        </ToolbarButton>
        <ToolbarButton
          ariaKeyShortcuts={italic.aria}
          disabled={formatDisabled}
          itemID="italic"
          tabIndex={tabFor("italic")}
          label={t("chatFormat.italic")}
          onActivate={() => onCommand("italic")}
          pressed={caret.style.italic === true}
          tooltip={tip(t("chatFormat.italic"), italic)}
        >
          <Italic aria-hidden="true" />
        </ToolbarButton>
        <ToolbarButton
          ariaKeyShortcuts={underline.aria}
          disabled={formatDisabled}
          itemID="underline"
          tabIndex={tabFor("underline")}
          label={t("chatFormat.underline")}
          onActivate={() => onCommand("underline")}
          pressed={caret.style.underline === true}
          tooltip={tip(t("chatFormat.underline"), underline)}
        >
          <Underline aria-hidden="true" />
        </ToolbarButton>
        <ToolbarButton
          ariaKeyShortcuts={strike.aria}
          disabled={formatDisabled}
          itemID="strike"
          tabIndex={tabFor("strike")}
          label={t("chatFormat.strike")}
          onActivate={() => onCommand("strikeThrough")}
          pressed={caret.style.strike === true}
          tooltip={tip(t("chatFormat.strike"), strike)}
        >
          <Strikethrough aria-hidden="true" />
        </ToolbarButton>
        <Menu>
          <MenuTrigger asChild disabled={formatDisabled}>
            <button
              aria-label={t("chatFormat.color")}
              className="chat-rich-toolbar__button chat-rich-toolbar__button--menu"
              data-toolbar-item="color"
              data-tooltip={t("chatFormat.color")}
              tabIndex={tabFor("color")}
              type="button"
            >
              <span className="chat-rich-toolbar__color" data-color={color}>
                <Baseline aria-hidden="true" />
              </span>
              <ChevronDown
                aria-hidden="true"
                className="chat-rich-toolbar__chevron"
              />
            </button>
          </MenuTrigger>
          <MenuContent {...menuProps}>
            <MenuRadioGroup
              onValueChange={(value) =>
                onCommand(
                  "foreColor",
                  isChatTextColor(value)
                    ? CHAT_COLOR_SWATCHES[value]
                    : CHAT_DEFAULT_COLOR_SWATCH,
                )
              }
              value={color ?? "default"}
            >
              <MenuRadioItem value="default">
                <span aria-hidden="true" className="chat-format-menu__swatch" />
                {t("chatFormat.colorDefault")}
              </MenuRadioItem>
              {CHAT_TEXT_COLORS.map((name) => (
                <MenuRadioItem key={name} value={name}>
                  <span
                    aria-hidden="true"
                    className="chat-format-menu__swatch"
                    data-color={name}
                  />
                  {t(COLOR_LABEL[name])}
                </MenuRadioItem>
              ))}
            </MenuRadioGroup>
          </MenuContent>
        </Menu>
      </span>
      <span className="chat-rich-toolbar__group">
        <Menu>
          <MenuTrigger asChild disabled={formatDisabled}>
            <button
              aria-label={t("chatFormat.align")}
              className="chat-rich-toolbar__button chat-rich-toolbar__button--menu"
              data-toolbar-item="align"
              data-tooltip={t("chatFormat.align")}
              tabIndex={tabFor("align")}
              type="button"
            >
              <AlignIcon aria-hidden="true" />
              <ChevronDown
                aria-hidden="true"
                className="chat-rich-toolbar__chevron"
              />
            </button>
          </MenuTrigger>
          <MenuContent {...menuProps}>
            <MenuRadioGroup
              onValueChange={(value) => {
                const option = ALIGN_OPTIONS.find(
                  (item) => item.value === value,
                );
                if (option) onCommand(option.command);
              }}
              value={caret.align}
            >
              {ALIGN_OPTIONS.map((option) => {
                const Icon = option.icon;
                return (
                  <MenuRadioItem key={option.value} value={option.value}>
                    <Icon
                      aria-hidden="true"
                      className="chat-format-menu__icon"
                    />
                    <span className="chat-format-menu__label">
                      {t(option.label)}
                    </span>
                    <span className="chat-format-menu__shortcut">
                      {shortcut(option.key, true).label}
                    </span>
                  </MenuRadioItem>
                );
              })}
            </MenuRadioGroup>
          </MenuContent>
        </Menu>
        <ToolbarButton
          ariaKeyShortcuts={numbered.aria}
          disabled={formatDisabled}
          itemID="numbered"
          tabIndex={tabFor("numbered")}
          label={t("chatFormat.numbered")}
          onActivate={() => onCommand("insertOrderedList")}
          pressed={caret.kind === "number"}
          tooltip={tip(t("chatFormat.numbered"), numbered)}
        >
          <ListOrdered aria-hidden="true" />
        </ToolbarButton>
        <ToolbarButton
          ariaKeyShortcuts={bulleted.aria}
          disabled={formatDisabled}
          itemID="bulleted"
          tabIndex={tabFor("bulleted")}
          label={t("chatFormat.bulleted")}
          onActivate={() => onCommand("insertUnorderedList")}
          pressed={caret.kind === "bullet"}
          tooltip={tip(t("chatFormat.bulleted"), bulleted)}
        >
          <List aria-hidden="true" />
        </ToolbarButton>
      </span>
      <span className="chat-rich-toolbar__group">
        <ToolbarButton
          ariaKeyShortcuts={code.aria}
          disabled={disabled}
          itemID="code"
          tabIndex={tabFor("code")}
          label={t("chatFormat.codeBlock")}
          onActivate={onCode}
          pressed={codeActive}
          tooltip={tip(t("chatFormat.codeBlock"), code)}
        >
          <SquareCode aria-hidden="true" />
        </ToolbarButton>
        <ToolbarButton
          ariaKeyShortcuts={clear.aria}
          disabled={formatDisabled}
          itemID="clear"
          tabIndex={tabFor("clear")}
          label={t("chatFormat.clear")}
          onActivate={() => onCommand("removeFormat")}
          tooltip={tip(t("chatFormat.clear"), clear)}
        >
          <RemoveFormatting aria-hidden="true" />
        </ToolbarButton>
      </span>
    </div>
  );
}
