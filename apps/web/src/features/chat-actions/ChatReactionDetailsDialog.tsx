import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@tutorhub/ui";
import {
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { useI18n } from "../../app/i18n";
import {
  chatReactionEmoji,
  chatReactionLabelKeys,
  type ChatReactionCount,
  type ChatReactionKey,
  type ChatReactionSummary,
} from "./chatReactions";
import "./chatActions.css";

type Tab = "all" | ChatReactionKey;

/**
 * MSG-REACT-ZALO-02: Zalo's "Biểu cảm" sheet behind the reaction badge — a
 * tab for all reactions and one per emoji, each listing who reacted and how
 * many times. The viewer can take their own reactions back from here too.
 */
export function ChatReactionDetailsDialog({
  authorName,
  avatar,
  nameFor,
  onClear,
  onClose,
  returnFocus,
  summary,
}: {
  /** Author of the message the reactions are on. */
  authorName: string;
  avatar: (userID: string) => ReactNode;
  nameFor: (userID: string) => string;
  /** Takes back the viewer's reactions; shown only when they reacted. */
  onClear: () => void;
  onClose: () => void;
  /** Where focus goes when the dialog closes (it has no Radix trigger). */
  returnFocus?: () => void;
  summary: ChatReactionSummary;
}) {
  const { t } = useI18n();
  const [tab, setTab] = useState<Tab>("all");
  const tabList = useRef<HTMLDivElement>(null);
  const baseID = useId();
  // A tab whose reactions were all taken back falls back to "All".
  const current: Tab =
    tab === "all" || summary.keys.includes(tab) ? tab : "all";
  const tabs: { count: number; key: Tab }[] = [
    { count: summary.total, key: "all" },
    ...summary.counts.map((item) => ({ count: item.count, key: item.key })),
  ];
  const tabID = (key: Tab) => `${baseID}-tab-${key}`;
  const panelID = `${baseID}-panel`;

  const rows = summary.people.flatMap((person) => {
    const counts: readonly ChatReactionCount[] =
      current === "all"
        ? person.counts
        : person.counts.filter((item) => item.key === current);
    return counts.length > 0 ? [{ counts, person }] : [];
  });

  const describe = (counts: readonly ChatReactionCount[]) =>
    counts
      .map((item) =>
        t("chatActions.reactionItem", {
          count: item.count,
          reaction: t(chatReactionLabelKeys[item.key]),
        }),
      )
      .join(", ");

  const onTabKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const keys = tabs.map((item) => item.key);
    const index = keys.indexOf(current);
    let next = -1;
    if (event.key === "ArrowDown" || event.key === "ArrowRight") {
      next = (index + 1) % keys.length;
    }
    if (event.key === "ArrowUp" || event.key === "ArrowLeft") {
      next = (index - 1 + keys.length) % keys.length;
    }
    if (event.key === "Home") next = 0;
    if (event.key === "End") next = keys.length - 1;
    const key = keys[next];
    if (next >= 0 && key) {
      event.preventDefault();
      setTab(key);
      const target = document.getElementById(tabID(key));
      if (target && tabList.current?.contains(target)) target.focus();
    }
  };

  return (
    <Dialog
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      open
    >
      <DialogContent
        className="conversations-dialog chat-reaction-dialog"
        closeLabel={t("chatActions.detailsClose")}
        onCloseAutoFocus={(event) => {
          if (returnFocus) {
            event.preventDefault();
            returnFocus();
          }
        }}
      >
        <DialogTitle>{t("chatActions.reactionDetailsTitle")}</DialogTitle>
        <DialogDescription className="visually-hidden">
          {t("chatActions.reactionDetailsDescription", { name: authorName })}
        </DialogDescription>
        <div className="chat-reaction-dialog__body">
          <div
            aria-label={t("chatActions.reactionDetailsTitle")}
            aria-orientation="vertical"
            className="chat-reaction-dialog__tabs"
            onKeyDown={onTabKeyDown}
            ref={tabList}
            role="tablist"
          >
            {tabs.map((item) => {
              const selected = item.key === current;
              return (
                <button
                  aria-controls={panelID}
                  aria-label={
                    item.key === "all"
                      ? t("chatActions.reactionTabAll", { count: item.count })
                      : t("chatActions.reactionItem", {
                          count: item.count,
                          reaction: t(chatReactionLabelKeys[item.key]),
                        })
                  }
                  aria-selected={selected}
                  className="chat-reaction-dialog__tab"
                  id={tabID(item.key)}
                  key={item.key}
                  onClick={() => setTab(item.key)}
                  role="tab"
                  tabIndex={selected ? 0 : -1}
                  type="button"
                >
                  {item.key === "all" ? (
                    <span aria-hidden="true">
                      {t("chatActions.reactionTabAllShort")}
                    </span>
                  ) : (
                    <span
                      aria-hidden="true"
                      className="conversation-reaction-emoji"
                    >
                      {chatReactionEmoji(item.key)}
                    </span>
                  )}
                  <span aria-hidden="true">{item.count}</span>
                </button>
              );
            })}
          </div>
          <div
            aria-labelledby={tabID(current)}
            className="chat-reaction-dialog__panel"
            id={panelID}
            role="tabpanel"
          >
            <ul className="chat-reaction-dialog__people">
              {rows.map(({ counts, person }) => (
                <li className="chat-reaction-person" key={person.userID}>
                  {avatar(person.userID)}
                  <span className="chat-reaction-person__name">
                    {nameFor(person.userID)}
                  </span>
                  <span
                    aria-label={describe(counts)}
                    className="chat-reaction-person__counts"
                    role="img"
                  >
                    {counts.map((item) => (
                      <span aria-hidden="true" key={item.key}>
                        <span className="conversation-reaction-emoji">
                          {chatReactionEmoji(item.key)}
                        </span>
                        {item.count}
                      </span>
                    ))}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
        <DialogFooter>
          {summary.reacted && (
            <Button onClick={onClear} variant="secondary">
              {t("chatActions.reactionRemoveMine")}
            </Button>
          )}
          <Button onClick={onClose}>{t("chatActions.detailsClose")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
