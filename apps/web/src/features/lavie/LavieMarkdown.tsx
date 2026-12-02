import type { Token, Tokens } from "marked";
import { Image as ImageIcon } from "lucide-react";
import { createElement, memo, useMemo, useState, type ReactNode } from "react";
import { useI18n } from "../../app/i18n";
import { ChatCodeBlock } from "../chat-format/ChatCodeBlock";
import { LavieMath } from "./LavieMath";
import {
  createStreamingLexer,
  isLavieMathToken,
  lexLavieMarkdown,
  safeImageLinkHref,
  safeLinkHref,
  type LexedBlocks,
} from "./lavieMarkdownSyntax";

/**
 * LAVIE-01B: Markdown → React elements. No HTML string is ever injected:
 * raw HTML in an answer is shown as text, links only open http(s)/mailto in
 * a new tab, and Markdown images are never fetched (a remote image becomes
 * a plain link, so a prompt-injected tracking pixel cannot load).
 */

type Translate = ReturnType<typeof useI18n>["t"];

function inline(tokens: readonly Token[] | undefined, t: Translate): ReactNode {
  return tokens?.map((token, index) => renderInline(token, index, t));
}

function renderInline(token: Token, key: number, t: Translate): ReactNode {
  if (isLavieMathToken(token)) {
    return (
      <LavieMath
        block={false}
        display={token.display}
        expression={token.text}
        key={key}
      />
    );
  }
  switch (token.type) {
    case "text": {
      const text = token as Tokens.Text;
      return text.tokens?.length ? (
        <span key={key}>{inline(text.tokens, t)}</span>
      ) : (
        text.text
      );
    }
    case "escape":
      return (token as Tokens.Escape).text;
    case "strong":
      return (
        <strong key={key}>{inline((token as Tokens.Strong).tokens, t)}</strong>
      );
    case "em":
      return <em key={key}>{inline((token as Tokens.Em).tokens, t)}</em>;
    case "del":
      return <del key={key}>{inline((token as Tokens.Del).tokens, t)}</del>;
    case "codespan":
      return (
        <code className="lavie-md__code" key={key}>
          {(token as Tokens.Codespan).text}
        </code>
      );
    case "br":
      return <br key={key} />;
    case "link": {
      const link = token as Tokens.Link;
      const href = safeLinkHref(link.href);
      const label = link.tokens.length ? inline(link.tokens, t) : link.text;
      return href ? (
        <a
          className="lavie-md__link"
          href={href}
          key={key}
          rel="noopener noreferrer nofollow"
          target="_blank"
        >
          {label}
        </a>
      ) : (
        <span key={key}>{label}</span>
      );
    }
    case "image": {
      const image = token as Tokens.Image;
      const href = safeImageLinkHref(image.href);
      const label = image.text.trim()
        ? t("lavie.imageLink", { alt: image.text.trim() })
        : t("lavie.imageLinkUntitled");
      return href ? (
        <a
          className="lavie-md__link lavie-md__image-link"
          href={href}
          key={key}
          rel="noopener noreferrer nofollow"
          target="_blank"
        >
          <ImageIcon aria-hidden="true" />
          {label}
        </a>
      ) : (
        <span className="lavie-md__image-link" key={key}>
          {label}
        </span>
      );
    }
    case "html":
      // Raw HTML is untrusted model output: shown, never interpreted.
      return token.raw;
    default:
      return token.raw;
  }
}

function TaskMark({ checked }: { checked: boolean }) {
  const { t } = useI18n();
  return (
    <span
      aria-label={checked ? t("lavie.taskDone") : t("lavie.taskOpen")}
      className="lavie-md__task"
      data-checked={checked ? "true" : undefined}
      role="img"
    />
  );
}

function listItemContent(item: Tokens.ListItem, t: Translate) {
  return item.tokens.map((child, index) =>
    child.type === "text" && !item.loose ? (
      <span key={index}>
        {(child as Tokens.Text).tokens?.length
          ? inline((child as Tokens.Text).tokens, t)
          : (child as Tokens.Text).text}
      </span>
    ) : (
      <BlockToken key={index} token={child} />
    ),
  );
}

/** Headings step down inside the chat: the page owns h1 and the thread h2. */
function headingTag(depth: number): "h3" | "h4" | "h5" | "h6" {
  if (depth <= 1) return "h3";
  if (depth === 2) return "h4";
  return depth === 3 ? "h5" : "h6";
}

function TableBlock({ table }: { table: Tokens.Table }) {
  const { t } = useI18n();
  return (
    <div
      aria-label={t("lavie.tableLabel")}
      className="lavie-md__table"
      role="region"
      tabIndex={0}
    >
      <table>
        <thead>
          <tr>
            {table.header.map((cell, index) => (
              <th key={index} style={{ textAlign: cell.align ?? undefined }}>
                {inline(cell.tokens, t)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((row, rowIndex) => (
            <tr key={rowIndex}>
              {row.map((cell, index) => (
                <td key={index} style={{ textAlign: cell.align ?? undefined }}>
                  {inline(cell.tokens, t)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function BlockTokenView({ token }: { token: Token }) {
  const { t } = useI18n();
  if (isLavieMathToken(token)) {
    return <LavieMath block display={token.display} expression={token.text} />;
  }
  switch (token.type) {
    case "space":
    case "def":
      return null;
    case "paragraph":
      return <p>{inline((token as Tokens.Paragraph).tokens, t)}</p>;
    case "text": {
      const text = token as Tokens.Text;
      return <p>{text.tokens?.length ? inline(text.tokens, t) : text.text}</p>;
    }
    case "heading": {
      const heading = token as Tokens.Heading;
      return createElement(
        headingTag(heading.depth),
        { className: "lavie-md__heading" },
        inline(heading.tokens, t),
      );
    }
    case "code": {
      const code = token as Tokens.Code;
      return (
        <ChatCodeBlock
          code={code.text}
          tag={(code.lang ?? "").trim().split(/\s+/)[0] ?? ""}
        />
      );
    }
    case "blockquote":
      return (
        <blockquote className="lavie-md__quote">
          {(token as Tokens.Blockquote).tokens.map((child, index) => (
            <BlockToken key={index} token={child} />
          ))}
        </blockquote>
      );
    case "list": {
      const list = token as Tokens.List;
      const items = list.items.map((item, index) => (
        <li data-task={item.task ? "true" : undefined} key={index}>
          {item.task && <TaskMark checked={item.checked === true} />}
          {listItemContent(item, t)}
        </li>
      ));
      return list.ordered ? (
        <ol
          start={
            typeof list.start === "number" && list.start !== 1
              ? list.start
              : undefined
          }
        >
          {items}
        </ol>
      ) : (
        <ul>{items}</ul>
      );
    }
    case "table":
      return <TableBlock table={token as Tokens.Table} />;
    case "hr":
      return <hr />;
    case "html":
      return <p className="lavie-md__raw">{token.raw}</p>;
    default:
      return token.raw.trim() ? <p>{token.raw}</p> : null;
  }
}

/** Closed blocks never change: their `raw` text is the whole identity. */
const BlockToken = memo(
  BlockTokenView,
  (previous, next) =>
    previous.token === next.token || previous.token.raw === next.token.raw,
);

export const LavieMarkdown = memo(function LavieMarkdown({
  streaming = false,
  text,
}: {
  streaming?: boolean;
  text: string;
}) {
  const [streamLexer] = useState(createStreamingLexer);
  const blocks = useMemo<LexedBlocks>(
    () =>
      streaming
        ? streamLexer(text)
        : { stable: lexLavieMarkdown(text), tail: [] },
    [streamLexer, streaming, text],
  );
  // One key space for stable and tail blocks: a block promoted out of the
  // tail keeps its element (and its rendered math or code) as is.
  return (
    <div className="lavie-md">
      {[...blocks.stable, ...blocks.tail].map((token, index) => (
        <BlockToken key={index} token={token} />
      ))}
    </div>
  );
});
