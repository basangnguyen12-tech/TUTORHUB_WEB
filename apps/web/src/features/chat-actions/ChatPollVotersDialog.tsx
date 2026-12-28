import {
  APIRequestError,
  type PollEmbed,
  type PollVoter,
} from "@tutorhub/api-client";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@tutorhub/ui";
import { UsersRound } from "lucide-react";
import {
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { useConversationPollVoters } from "../../app/conversations";
import { useI18n, type TranslationKey } from "../../app/i18n";
import "./chatActions.css";

type Tab = "all" | number;

/** Why the names cannot be listed for this viewer, if they cannot. */
function hiddenReason(poll: PollEmbed): TranslationKey | null {
  if (poll.voter_visibility === "anonymous") {
    return "chatActions.pollVotersAnonymous";
  }
  if (poll.viewer.can_view_voters) return null;
  if (poll.voter_visibility === "moderators") {
    return "chatActions.pollVotersModerators";
  }
  return "chatActions.pollVotersVoteFirst";
}

/**
 * MSG-SYNC-03 (ADR-0048 v2 §4, D2): Zalo's "N người bình chọn ▸" sheet. A
 * public poll lists who chose what — a tab for everyone and one per option,
 * the viewer's own row ("You") first, former members without their name,
 * pages from the server. An anonymous poll, or one whose names this viewer
 * may not see, explains why and shows only the per-option counts the
 * server already projected.
 */
export function ChatPollVotersDialog({
  avatar,
  conversationID,
  messageID,
  onClose,
  poll,
  returnFocus,
  tenantID,
}: {
  avatar: (avatarURL?: string | null) => ReactNode;
  conversationID: string;
  messageID: string;
  onClose: () => void;
  /** The live poll projection (it refreshes with votes and deltas). */
  poll: PollEmbed;
  /** Where focus goes when the dialog closes (it has no Radix trigger). */
  returnFocus?: () => void;
  tenantID: string;
}) {
  const { t } = useI18n();
  const [tab, setTab] = useState<Tab>("all");
  const tabList = useRef<HTMLDivElement>(null);
  const baseID = useId();
  const reason = hiddenReason(poll);
  const options = [...poll.options].sort(
    (left, right) => left.index - right.index,
  );
  const counts = poll.tally.visible ? (poll.tally.counts ?? []) : null;
  const labelOf = new Map(
    options.map((option) => [option.index, option.label]),
  );
  const current: Tab = tab === "all" || labelOf.has(tab) ? tab : "all";
  const list = useConversationPollVoters(
    tenantID,
    conversationID,
    messageID,
    current,
    { enabled: reason === null },
  );
  const status =
    list.error instanceof APIRequestError ? list.error.status : null;
  const forbidden = status === 403;

  const tabs: { count: number | null; key: Tab; label: string }[] = [
    {
      count: poll.tally.voters,
      key: "all",
      label: t("chatActions.pollVotersAll"),
    },
    ...options.map((option) => ({
      count: counts ? (counts[option.index] ?? 0) : null,
      key: option.index,
      label: option.label,
    })),
  ];
  const tabID = (key: Tab) => `${baseID}-tab-${key}`;
  const panelID = `${baseID}-panel`;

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
    if (next >= 0 && key !== undefined) {
      event.preventDefault();
      setTab(key);
      const target = document.getElementById(tabID(key));
      if (target && tabList.current?.contains(target)) target.focus();
    }
  };

  const pages = list.data?.pages ?? [];
  const viewer = pages[0]?.viewer;
  const viewerHere =
    viewer &&
    viewer.option_indexes.length > 0 &&
    (current === "all" || viewer.option_indexes.includes(current))
      ? viewer
      : null;
  const items = pages.flatMap((page) => page.items);
  const loaded = list.data !== undefined;

  const choices = (voter: PollVoter) =>
    current === "all"
      ? t("chatActions.pollVotersChoices", {
          options: voter.option_indexes
            .map((index) => labelOf.get(index))
            .filter((label): label is string => Boolean(label))
            .join(", "),
        })
      : null;

  const person = (voter: PollVoter, key: string, self: boolean) => {
    const chose = choices(voter);
    return (
      <li
        className="chat-reaction-person chat-poll-voter"
        data-former={!self && !voter.active_member ? "true" : undefined}
        data-self={self ? "true" : undefined}
        key={key}
      >
        {avatar(voter.active_member || self ? voter.avatar_url : undefined)}
        <span className="chat-poll-voter__who">
          <span className="chat-reaction-person__name">
            {self
              ? t("chatActions.pollVotersYou")
              : voter.active_member && voter.display_name
                ? voter.display_name
                : t("chatActions.pollVotersFormer")}
          </span>
          {chose && <span className="chat-poll-voter__choices">{chose}</span>}
        </span>
      </li>
    );
  };

  const retry = () => {
    if (list.data && list.hasNextPage) void list.fetchNextPage();
    else void list.refetch();
  };

  return (
    <Dialog
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      open
    >
      <DialogContent
        className="conversations-dialog chat-reaction-dialog chat-poll-voters-dialog"
        closeLabel={t("chatActions.detailsClose")}
        icon={<UsersRound />}
        onCloseAutoFocus={(event) => {
          if (returnFocus) {
            event.preventDefault();
            returnFocus();
          }
        }}
      >
        <DialogTitle>{t("chatActions.pollVotersTitle")}</DialogTitle>
        <DialogDescription className="chat-poll-voters-dialog__question">
          {poll.question}
        </DialogDescription>
        {reason ? (
          <div className="chat-poll-voters-dialog__hidden">
            <p className="chat-poll-voters-dialog__reason">{t(reason)}</p>
            {counts && (
              <ul
                aria-label={t("chatActions.pollVotersCounts")}
                className="chat-poll-voters-dialog__counts"
              >
                {options.map((option) => (
                  <li key={option.index}>
                    <span>{option.label}</span>
                    <span>
                      {t("chatActions.pollVotesCount", {
                        count: counts[option.index] ?? 0,
                      })}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : (
          <div className="chat-reaction-dialog__body">
            <div
              aria-label={t("chatActions.pollVotersTabs")}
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
                        ? t("chatActions.pollVotersTabAll", {
                            count: item.count ?? 0,
                          })
                        : item.count === null
                          ? item.label
                          : t("chatActions.pollVotersTabOption", {
                              count: item.count,
                              option: item.label,
                            })
                    }
                    aria-selected={selected}
                    className="chat-reaction-dialog__tab chat-poll-voters-dialog__tab"
                    id={tabID(item.key)}
                    key={String(item.key)}
                    onClick={() => setTab(item.key)}
                    role="tab"
                    tabIndex={selected ? 0 : -1}
                    title={item.label}
                    type="button"
                  >
                    <span
                      aria-hidden="true"
                      className="chat-poll-voters-dialog__tab-label"
                    >
                      {item.label}
                    </span>
                    {item.count !== null && (
                      <span aria-hidden="true">{item.count}</span>
                    )}
                  </button>
                );
              })}
            </div>
            <div
              aria-busy={list.isFetching ? "true" : undefined}
              aria-labelledby={tabID(current)}
              className="chat-reaction-dialog__panel"
              id={panelID}
              role="tabpanel"
            >
              <ul className="chat-reaction-dialog__people">
                {viewerHere && person(viewerHere, "self", true)}
                {items.map((voter, index) =>
                  person(voter, voter.user_id ?? `former-${index}`, false),
                )}
              </ul>
              {list.isPending && (
                <p className="chat-reaction-dialog__state" role="status">
                  {t("chatActions.pollVotersLoading")}
                </p>
              )}
              {loaded && !list.isError && items.length === 0 && !viewerHere && (
                <p className="chat-reaction-dialog__state">
                  {t(
                    current === "all"
                      ? "chatActions.pollVotersEmptyAll"
                      : "chatActions.pollVotersEmpty",
                  )}
                </p>
              )}
              {list.isError && (
                <div className="chat-reaction-dialog__state" role="alert">
                  <p>
                    {t(
                      forbidden
                        ? "chatActions.pollVotersForbidden"
                        : "chatActions.pollVotersError",
                    )}
                  </p>
                  {!forbidden && (
                    <Button onClick={retry} size="sm" variant="secondary">
                      {t("chatActions.pollVotersRetry")}
                    </Button>
                  )}
                </div>
              )}
              {loaded && list.hasNextPage && !list.isError && (
                <Button
                  disabled={list.isFetchingNextPage}
                  onClick={() => void list.fetchNextPage()}
                  size="sm"
                  variant="secondary"
                >
                  {t("chatActions.pollVotersMore")}
                </Button>
              )}
            </div>
          </div>
        )}
        <DialogFooter>
          <Button onClick={onClose}>{t("chatActions.detailsClose")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
