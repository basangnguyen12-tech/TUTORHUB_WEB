import { Menu, MenuContent, MenuItem, MenuTrigger } from "@tutorhub/ui";
import {
  BarChart3,
  ChevronDown,
  ClipboardList,
  MessageSquareText,
  MoreHorizontal,
  PinOff,
} from "lucide-react";
import { useId, useState } from "react";
import { useI18n } from "../../app/i18n";
import { useMenuAfterClose } from "./useMenuAfterClose";
import "./chatActions.css";

export interface ChatPinnedEntry {
  readonly authorName: string;
  readonly excerpt: string;
  readonly kind: "message" | "poll";
  readonly messageID: string;
}

/**
 * MSG-ACTIONS-ZALO-01 (Zalo ref f87873d3): the pinned strip under the thread
 * header. It shows the latest pin; "+N pinned ▾" unfolds the others in place
 * and "…" offers Unpin and the Board.
 *
 * MSG-SYNC-03 (ADR-0048 v2 D5): pins are shared server state (GET …/pins,
 * `pinned_at` newest first, at most 10). Everyone sees the strip; Unpin is
 * there only for members who may pin.
 */
export function ChatPinnedBanner({
  entries,
  onJump,
  onOpenBoard,
  onUnpin,
}: {
  /** Most recently pinned first. */
  entries: readonly ChatPinnedEntry[];
  onJump: (messageID: string) => void;
  onOpenBoard: () => void;
  /** Absent when the viewer may not unpin for everyone. */
  onUnpin?: (messageID: string) => void;
}) {
  const { t } = useI18n();
  const [expanded, setExpanded] = useState(false);
  const listID = useId();
  const after = useMenuAfterClose();
  const [first, ...rest] = entries;
  if (!first) return null;

  const kindLabel = (entry: ChatPinnedEntry) =>
    t(
      entry.kind === "poll"
        ? "chatActions.pinnedPoll"
        : "chatActions.pinnedMessage",
    );
  const icon = (entry: ChatPinnedEntry) =>
    entry.kind === "poll" ? (
      <BarChart3 aria-hidden="true" />
    ) : (
      <MessageSquareText aria-hidden="true" />
    );
  const jumpLabel = (entry: ChatPinnedEntry) =>
    t("chatActions.pinnedJump", {
      kind: kindLabel(entry).toLocaleLowerCase(),
      name: entry.authorName,
    });

  return (
    <section
      aria-label={t("chatActions.pinnedBanner")}
      className="conversation-pinned"
    >
      <div className="conversation-pinned__main">
        <button
          className="conversation-pinned__jump"
          title={jumpLabel(first)}
          onClick={() => onJump(first.messageID)}
          type="button"
        >
          <span className="conversation-pinned__icon">{icon(first)}</span>
          <span className="conversation-pinned__text">
            <strong>{kindLabel(first)}</strong>
            <span>
              {first.authorName}: {first.excerpt}
            </span>
          </span>
        </button>
        {rest.length > 0 && (
          <button
            aria-controls={listID}
            aria-expanded={expanded}
            className="conversation-pinned__more"
            onClick={() => setExpanded((value) => !value)}
            title={t("chatActions.pinnedMoreLabel", { count: rest.length })}
            type="button"
          >
            <span>{t("chatActions.pinnedMore", { count: rest.length })}</span>
            <ChevronDown aria-hidden="true" />
          </button>
        )}
        <Menu>
          <MenuTrigger asChild>
            <button
              aria-label={t("chatActions.pinnedOptions")}
              className="conversation-pinned__options"
              type="button"
            >
              <MoreHorizontal aria-hidden="true" />
            </button>
          </MenuTrigger>
          <MenuContent
            align="end"
            className="conversation-message-menu"
            onCloseAutoFocus={after.onCloseAutoFocus}
          >
            {onUnpin && (
              <MenuItem
                className="conversation-message-menu__item"
                onSelect={() =>
                  after.schedule(() => {
                    onUnpin(first.messageID);
                    return false;
                  })
                }
              >
                <span
                  aria-hidden="true"
                  className="conversation-message-menu__icon"
                >
                  <PinOff />
                </span>
                <span>{t("chatActions.unpin")}</span>
              </MenuItem>
            )}
            <MenuItem
              className="conversation-message-menu__item"
              onSelect={() =>
                after.schedule(() => {
                  window.setTimeout(onOpenBoard, 0);
                  return false;
                })
              }
            >
              <span
                aria-hidden="true"
                className="conversation-message-menu__icon"
              >
                <ClipboardList />
              </span>
              <span>{t("chatActions.openBoard")}</span>
            </MenuItem>
          </MenuContent>
        </Menu>
      </div>
      {rest.length > 0 && (
        <ul
          className="conversation-pinned__list"
          hidden={!expanded}
          id={listID}
        >
          {rest.map((entry) => (
            <li key={entry.messageID}>
              <button
                className="conversation-pinned__jump"
                onClick={() => onJump(entry.messageID)}
                title={jumpLabel(entry)}
                type="button"
              >
                <span className="conversation-pinned__icon">{icon(entry)}</span>
                <span className="conversation-pinned__text">
                  <strong>{kindLabel(entry)}</strong>
                  <span>
                    {entry.authorName}: {entry.excerpt}
                  </span>
                </span>
              </button>
              {onUnpin && (
                <button
                  aria-label={t("chatActions.unpinFrom", {
                    name: entry.authorName,
                  })}
                  className="conversation-pinned__unpin"
                  onClick={() => onUnpin(entry.messageID)}
                  title={t("chatActions.unpin")}
                  type="button"
                >
                  <PinOff aria-hidden="true" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
