import { Check, Copy, SquareCode } from "lucide-react";
import { Fragment, useEffect, useId, useRef, useState } from "react";
import { useI18n } from "../../app/i18n";
import type { ChatCodeToken } from "../classroom-tools/chatCodeHighlight";
import type { CodeFileLanguage } from "../classroom-tools/codeLanguages";
import {
  chatCodeLanguageForTag,
  chatCodeLanguageLabel,
} from "./chatCodeLanguages";

/**
 * MSG-TEAMS-CODE-ZALO-MENU-01: syntax colours load on demand, like the room
 * chat's code cards (ROOM-TOOLS-CODE-03B). This file only holds the
 * `import()` and a small token cache; the tokenizer and every language
 * parser are their own chunks, so the client entry gains 0 bytes of them.
 * Until they arrive (or when they fail) the card shows the same code as
 * plain monospace text, so nothing shifts.
 */
const HIGHLIGHT_MAX_CHARACTERS = 4_000;
const HIGHLIGHT_CACHE_LIMIT = 64;
const COPIED_FEEDBACK_MS = 2_000;
const highlightCache = new Map<string, readonly ChatCodeToken[]>();
let highlightModule: Promise<
  typeof import("../classroom-tools/chatCodeHighlight")
> | null = null;

function loadHighlight() {
  highlightModule ??= import("../classroom-tools/chatCodeHighlight").catch(
    (error: unknown) => {
      highlightModule = null;
      throw error;
    },
  );
  return highlightModule;
}

function rememberTokens(key: string, tokens: readonly ChatCodeToken[]) {
  highlightCache.delete(key);
  highlightCache.set(key, tokens);
  if (highlightCache.size > HIGHLIGHT_CACHE_LIMIT) {
    const oldest = highlightCache.keys().next().value;
    if (oldest !== undefined) highlightCache.delete(oldest);
  }
}

function useCodeTokens(
  code: string,
  language: CodeFileLanguage | null,
): readonly ChatCodeToken[] | null {
  const key =
    language !== null &&
    code.length > 0 &&
    code.length <= HIGHLIGHT_MAX_CHARACTERS
      ? `${language}\u0000${code}`
      : null;
  const [loaded, setLoaded] = useState<{
    readonly key: string;
    readonly tokens: readonly ChatCodeToken[];
  } | null>(null);
  useEffect(() => {
    if (key === null || language === null || highlightCache.has(key)) {
      return undefined;
    }
    let active = true;
    loadHighlight()
      .then((module) => module.highlightChatCode(code, language))
      .then(
        (tokens) => {
          if (!tokens) return;
          rememberTokens(key, tokens);
          if (active) setLoaded({ key, tokens });
        },
        () => undefined, // Plain text stays: colour is an enhancement.
      );
    return () => {
      active = false;
    };
  }, [code, key, language]);
  if (key === null) return null;
  return (
    highlightCache.get(key) ?? (loaded?.key === key ? loaded.tokens : null)
  );
}

/**
 * A Microsoft Teams code card inside a message bubble: the language and a
 * Copy button on top, a line-number gutter beside the code, horizontal
 * scrolling for long lines. Pure React text nodes — no HTML is injected.
 */
export function ChatCodeBlock({ code, tag }: { code: string; tag: string }) {
  const { t } = useI18n();
  const labelID = useId();
  const language = chatCodeLanguageForTag(tag);
  const label = chatCodeLanguageLabel(tag) || t("chatFormat.codeBlock");
  const tokens = useCodeTokens(code, language?.highlight ?? null);
  const lineCount = code.split("\n").length;
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">(
    "idle",
  );
  const resetTimer = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (resetTimer.current !== null) window.clearTimeout(resetTimer.current);
    },
    [],
  );

  const copy = async () => {
    let next: "copied" | "failed" = "copied";
    try {
      await navigator.clipboard.writeText(code);
    } catch {
      next = "failed";
    }
    setCopyState(next);
    if (resetTimer.current !== null) window.clearTimeout(resetTimer.current);
    resetTimer.current = window.setTimeout(() => {
      resetTimer.current = null;
      setCopyState("idle");
    }, COPIED_FEEDBACK_MS);
  };

  const gutter = Array.from(
    { length: lineCount },
    (_, index) => index + 1,
  ).join("\n");

  return (
    <figure
      aria-labelledby={labelID}
      className="chat-code"
      data-language={language?.id ?? (tag || undefined)}
    >
      <figcaption className="chat-code__header">
        <span className="chat-code__language">
          <SquareCode aria-hidden="true" />
          <span aria-hidden="true">{label}</span>
          <span className="chat-code__sr" id={labelID}>
            {t("chatFormat.codeCardLabel", {
              count: lineCount,
              language: label,
            })}
          </span>
        </span>
        <button
          className="chat-code__copy"
          data-state={copyState === "idle" ? undefined : copyState}
          onClick={() => void copy()}
          type="button"
        >
          {copyState === "copied" ? (
            <Check aria-hidden="true" />
          ) : (
            <Copy aria-hidden="true" />
          )}
          <span>
            {copyState === "copied"
              ? t("chatFormat.codeCopied")
              : copyState === "failed"
                ? t("chatFormat.codeCopyFailed")
                : t("chatFormat.codeCopy")}
          </span>
        </button>
        <span aria-live="polite" className="chat-code__sr">
          {copyState === "copied"
            ? t("chatFormat.codeCopied")
            : copyState === "failed"
              ? t("chatFormat.codeCopyFailed")
              : ""}
        </span>
      </figcaption>
      {/* Long lines scroll sideways; the region is focusable so keyboard
          users can scroll it too. */}
      <div
        aria-labelledby={labelID}
        className="chat-code__scroll"
        role="group"
        tabIndex={0}
      >
        <span aria-hidden="true" className="chat-code__gutter">
          {gutter}
        </span>
        <pre className="chat-code__pre">
          <code data-highlighted={tokens ? "true" : undefined}>
            {tokens
              ? tokens.map((piece, index) =>
                  piece.token ? (
                    <span
                      className="chat-code__token"
                      data-token={piece.token}
                      key={index}
                    >
                      {piece.text}
                    </span>
                  ) : (
                    <Fragment key={index}>{piece.text}</Fragment>
                  ),
                )
              : code}
          </code>
        </pre>
      </div>
    </figure>
  );
}
