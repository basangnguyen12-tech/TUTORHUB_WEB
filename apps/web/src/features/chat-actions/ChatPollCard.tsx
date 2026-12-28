import type { PollEmbed } from "@tutorhub/api-client";
import { Button } from "@tutorhub/ui";
import { Check, ChevronRight, Lock, Plus } from "lucide-react";
import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { useI18n } from "../../app/i18n";
import {
  CHAT_POLL_MAX_OPTIONS,
  CHAT_POLL_OPTION_MAX,
  chatPollProblemKey,
  chatPollRemainingParts,
  isDuplicateChatPollOption,
  normalizeChatPollText,
  type ChatPoll,
  type ChatPollAction,
} from "./chatPoll";
import "./chatActions.css";

export interface ChatPollCardActions {
  /** Adds one option; rejects with the server problem. */
  onAddOption: (label: string) => Promise<void>;
  /** Closes the poll for good; rejects with the server problem. */
  onClose: () => Promise<void>;
  /** Opens "N voted ▸"; receives the button for focus return. */
  onShowVoters: (trigger: HTMLButtonElement) => void;
  /** Replaces the viewer's choice (`[]` withdraws); rejects on failure. */
  onVote: (optionIndexes: number[]) => Promise<void>;
}

/**
 * Counts down from the server's `remaining_seconds` on the monotonic clock,
 * so a wrong device clock never moves the deadline. Re-keyed by the parent
 * whenever a fresh projection arrives; tells it once the time is up.
 */
function PollCountdown({
  onExpire,
  seconds,
}: {
  onExpire: () => void;
  seconds: number;
}) {
  const { t } = useI18n();
  const [start] = useState(() => performance.now());
  const [now, setNow] = useState(start);
  const expire = useRef(onExpire);
  useLayoutEffect(() => {
    expire.current = onExpire;
  });
  const left = seconds - (now - start) / 1000;
  useEffect(() => {
    if (left <= 0) {
      expire.current();
      return undefined;
    }
    // Every second in the last hour, otherwise twice a minute.
    const step = left <= 3600 ? 1000 : 30_000;
    const timer = window.setTimeout(
      () => setNow(performance.now()),
      Math.max(250, Math.min(step, left * 1000)),
    );
    return () => window.clearTimeout(timer);
  }, [left]);
  const parts = chatPollRemainingParts(Math.ceil(Math.max(0, left)));
  const time =
    parts.days > 0
      ? t("chatActions.pollRemainingDays", parts)
      : parts.hours > 0
        ? t("chatActions.pollRemainingHours", parts)
        : t("chatActions.pollRemainingClock", {
            minutes: parts.minutes,
            seconds: String(parts.seconds).padStart(2, "0"),
          });
  return <span>{t("chatActions.pollEndsIn", { time })}</span>;
}

function StatusLine({ items }: { items: readonly ReactNode[] }) {
  return (
    <p className="chat-poll-card__mode">
      {items.map((item, index) => (
        <span className="chat-poll-card__status" key={index}>
          {index > 0 && (
            <span aria-hidden="true" className="chat-poll-card__dot">
              ·
            </span>
          )}
          {item}
        </span>
      ))}
    </p>
  );
}

/**
 * MSG-ACTIONS-ZALO-01 (Zalo ref 5a6ae253) + MSG-SYNC-03 (ADR-0048 v2 §4): the
 * server poll card — bold question, a status line (answer mode, anonymous,
 * countdown or "Closed"), "N voted ▸", one light-blue row per option (bars
 * and counts only while the server shows results to this viewer), and the
 * outlined "Vote" / "Change vote" button that turns the rows into
 * checkboxes (or radios) until the choice is confirmed. Members may add an
 * option when the poll allows it; the creator and teachers may close it.
 */
export function ChatPollCard({
  actions,
  poll,
}: {
  actions: ChatPollCardActions;
  poll: PollEmbed;
}) {
  const { t } = useI18n();
  const [editing, setEditing] = useState(false);
  const [choice, setChoice] = useState<number[]>([]);
  const [busy, setBusy] = useState<ChatPollAction | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [newOption, setNewOption] = useState("");
  const [confirmClose, setConfirmClose] = useState(false);
  // The projection whose countdown ran out locally (the server closes the
  // poll at read time, so no change arrives for it).
  const [expiredAt, setExpiredAt] = useState<number | null>(null);
  const firstChoice = useRef<HTMLInputElement>(null);
  const voteButton = useRef<HTMLButtonElement>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const baseID = useId();
  const withdrawHintID = `${baseID}-withdraw`;
  const newOptionID = `${baseID}-new-option`;

  const options = [...poll.options].sort(
    (left, right) => left.index - right.index,
  );
  const labels = options.map((option) => option.label);
  const expired =
    poll.state === "open" &&
    poll.remaining_seconds !== undefined &&
    expiredAt === poll.remaining_seconds;
  const open = poll.state === "open" && !expired;
  const canVote = open && poll.viewer.can_vote;
  const voted = poll.tally.mine.length > 0;
  const visible = poll.tally.visible;
  const counts = poll.tally.counts ?? [];
  const scale = Math.max(poll.tally.voters, 1);
  const showEditor = editing && canVote;
  const canAdd =
    open &&
    poll.viewer.can_add_option &&
    poll.options.length < CHAT_POLL_MAX_OPTIONS;
  const canClose = open && poll.viewer.can_close;

  const run = async (
    action: ChatPollAction,
    work: () => Promise<void>,
  ): Promise<boolean> => {
    setBusy(action);
    setError(null);
    try {
      await work();
      return true;
    } catch (reason) {
      setError(t(chatPollProblemKey(reason, action)));
      return false;
    } finally {
      setBusy(null);
    }
  };

  const startEditing = () => {
    setChoice([...poll.tally.mine]);
    setError(null);
    setEditing(true);
    window.requestAnimationFrame(() => firstChoice.current?.focus());
  };
  const stopEditing = () => {
    setEditing(false);
    window.requestAnimationFrame(() => voteButton.current?.focus());
  };
  const toggle = (index: number, checked: boolean) => {
    setChoice((current) =>
      poll.allow_multiple
        ? checked
          ? [...new Set([...current, index])].sort((a, b) => a - b)
          : current.filter((item) => item !== index)
        : checked
          ? [index]
          : [],
    );
  };
  const submitVote = async (indexes: number[]) => {
    if (await run("vote", () => actions.onVote(indexes))) stopEditing();
  };

  const submitOption = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const label = normalizeChatPollText(newOption);
    if (!label) return;
    if (isDuplicateChatPollOption(labels, label)) {
      setError(t("chatActions.pollOptionDuplicate"));
      return;
    }
    if (await run("add", () => actions.onAddOption(label))) {
      setNewOption("");
      setAdding(false);
      window.requestAnimationFrame(() => addButton.current?.focus());
    }
  };

  const close = async () => {
    if (await run("close", actions.onClose)) {
      setConfirmClose(false);
    }
  };

  const status: ReactNode[] = [
    t(
      poll.allow_multiple
        ? "chatActions.pollMultiple"
        : "chatActions.pollSingle",
    ),
  ];
  if (poll.voter_visibility === "anonymous") {
    status.push(t("chatActions.pollAnonymous"));
  } else if (poll.voter_visibility === "moderators") {
    status.push(t("chatActions.pollModeratorsOnly"));
  }
  if (!open) {
    status.push(
      <span className="chat-poll-card__closed">
        <Lock aria-hidden="true" />
        {t("chatActions.pollClosed")}
      </span>,
    );
  } else if (poll.remaining_seconds !== undefined) {
    const projection = poll.remaining_seconds;
    status.push(
      <PollCountdown
        key={projection}
        onExpire={() => setExpiredAt(projection)}
        seconds={projection}
      />,
    );
  }

  return (
    <div
      aria-busy={busy ? "true" : undefined}
      aria-label={t("chatActions.pollCardLabel", { question: poll.question })}
      className="chat-poll-card"
      data-closed={open ? undefined : "true"}
      data-editing={showEditor ? "true" : undefined}
      role="group"
    >
      <p className="chat-poll-card__question">{poll.question}</p>
      <StatusLine items={status} />
      <button
        aria-haspopup="dialog"
        className="chat-poll-card__voters"
        onClick={(event) => actions.onShowVoters(event.currentTarget)}
        type="button"
      >
        {t("chatActions.pollVoters", { count: poll.tally.voters })}
        <ChevronRight aria-hidden="true" />
      </button>
      {showEditor ? (
        <form
          className="chat-poll-card__form"
          onSubmit={(event) => {
            event.preventDefault();
            void submitVote(choice);
          }}
        >
          <fieldset className="chat-poll-card__choices">
            <legend className="visually-hidden">
              {t("chatActions.pollChooseLegend", { question: poll.question })}
            </legend>
            {options.map((option, position) => (
              <label
                className="chat-poll-option chat-poll-option--choice"
                key={option.index}
              >
                <input
                  checked={choice.includes(option.index)}
                  disabled={busy !== null}
                  name={`${baseID}-choice`}
                  onChange={(event) =>
                    toggle(option.index, event.target.checked)
                  }
                  ref={position === 0 ? firstChoice : undefined}
                  type={poll.allow_multiple ? "checkbox" : "radio"}
                  value={option.index}
                />
                <span className="chat-poll-option__label">{option.label}</span>
              </label>
            ))}
          </fieldset>
          {voted && choice.length === 0 && (
            <p className="chat-poll-card__hint" id={withdrawHintID}>
              {t("chatActions.pollWithdrawHint")}
            </p>
          )}
          <div className="chat-poll-card__actions">
            {voted && !poll.allow_multiple && (
              <button
                className="chat-poll-card__button chat-poll-card__button--quiet"
                disabled={busy !== null}
                onClick={() => void submitVote([])}
                type="button"
              >
                {t("chatActions.pollWithdraw")}
              </button>
            )}
            <button
              className="chat-poll-card__button"
              disabled={busy !== null}
              onClick={stopEditing}
              type="button"
            >
              {t("chatActions.pollCancelVote")}
            </button>
            <button
              aria-describedby={
                voted && choice.length === 0 ? withdrawHintID : undefined
              }
              className="chat-poll-card__button chat-poll-card__button--primary"
              disabled={busy !== null || (!voted && choice.length === 0)}
              type="submit"
            >
              {busy === "vote"
                ? t("chatActions.pollVoting")
                : t("chatActions.pollConfirm")}
            </button>
          </div>
        </form>
      ) : (
        <>
          <ul className="chat-poll-card__options">
            {options.map((option) => {
              const count = counts[option.index] ?? 0;
              const mine = poll.tally.mine.includes(option.index);
              return (
                <li
                  className="chat-poll-option"
                  data-mine={mine ? "true" : undefined}
                  key={option.index}
                >
                  <span className="chat-poll-option__track">
                    {visible && (
                      <span
                        aria-hidden="true"
                        className="chat-poll-option__bar"
                        style={{
                          width: `${Math.round((count / scale) * 100)}%`,
                        }}
                      />
                    )}
                    <span className="chat-poll-option__label">
                      {mine && <Check aria-hidden="true" />}
                      <span>{option.label}</span>
                    </span>
                  </span>
                  {visible && (
                    <span
                      aria-hidden="true"
                      className="chat-poll-option__count"
                    >
                      {count}
                    </span>
                  )}
                  {(visible || mine) && (
                    <span className="visually-hidden">
                      {visible &&
                        `, ${t("chatActions.pollVotesCount", { count })}`}
                      {mine && `, ${t("chatActions.pollOptionMine")}`}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
          {!visible && (
            <p className="chat-poll-card__hint">
              {t("chatActions.pollResultsHidden")}
            </p>
          )}
          {open && (
            <button
              className="chat-poll-card__vote"
              disabled={!canVote}
              onClick={startEditing}
              ref={voteButton}
              type="button"
            >
              {t(voted ? "chatActions.pollChangeVote" : "chatActions.pollVote")}
            </button>
          )}
        </>
      )}
      {canAdd &&
        !showEditor &&
        (adding ? (
          <form className="chat-poll-card__add" onSubmit={submitOption}>
            <label className="visually-hidden" htmlFor={newOptionID}>
              {t("chatActions.pollNewOption")}
            </label>
            <input
              autoFocus
              className="th-field__control"
              disabled={busy !== null}
              id={newOptionID}
              maxLength={CHAT_POLL_OPTION_MAX}
              onChange={(event) => {
                setNewOption(event.target.value);
                setError(null);
              }}
              onKeyDown={(event) => {
                if (event.key === "Escape") {
                  event.preventDefault();
                  event.stopPropagation();
                  setAdding(false);
                  setError(null);
                  window.requestAnimationFrame(() =>
                    addButton.current?.focus(),
                  );
                }
              }}
              placeholder={t("chatActions.pollNewOption")}
              type="text"
              value={newOption}
            />
            <button
              className="chat-poll-card__button chat-poll-card__button--primary"
              disabled={busy !== null || !normalizeChatPollText(newOption)}
              type="submit"
            >
              {busy === "add"
                ? t("chatActions.pollAddingOption")
                : t("chatActions.pollAddOptionSubmit")}
            </button>
          </form>
        ) : null)}
      {confirmClose && canClose ? (
        <div
          aria-label={t("chatActions.pollCloseConfirm")}
          className="chat-poll-card__confirm"
          role="group"
        >
          <p>{t("chatActions.pollCloseConfirm")}</p>
          <div className="chat-poll-card__actions">
            <Button
              disabled={busy !== null}
              onClick={() => {
                setConfirmClose(false);
                window.requestAnimationFrame(() =>
                  closeButton.current?.focus(),
                );
              }}
              size="sm"
              variant="secondary"
            >
              {t("chatActions.pollCancelVote")}
            </Button>
            <Button
              autoFocus
              loading={busy === "close"}
              loadingLabel={t("chatActions.pollClosing")}
              onClick={() => void close()}
              size="sm"
              variant="danger"
            >
              {t("chatActions.pollClose")}
            </Button>
          </div>
        </div>
      ) : (
        (canAdd || canClose) &&
        !showEditor &&
        !adding && (
          <div className="chat-poll-card__tools">
            {canAdd && (
              <button
                className="chat-poll-card__tool"
                onClick={() => {
                  setError(null);
                  setAdding(true);
                }}
                ref={addButton}
                type="button"
              >
                <Plus aria-hidden="true" />
                {t("chatActions.pollAddMemberOption")}
              </button>
            )}
            {canClose && (
              <button
                className="chat-poll-card__tool"
                onClick={() => {
                  setError(null);
                  setConfirmClose(true);
                }}
                ref={closeButton}
                type="button"
              >
                <Lock aria-hidden="true" />
                {t("chatActions.pollClose")}
              </button>
            )}
          </div>
        )
      )}
      {error && (
        <p className="chat-poll-card__error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

/**
 * MSG-SYNC-03: a `::: poll` text message sent before polls were server
 * state. It reads as a poll but takes no votes (its local tallies are gone).
 */
export function ChatLegacyPollCard({ poll }: { poll: ChatPoll }) {
  const { t } = useI18n();
  return (
    <div
      aria-label={t("chatActions.pollCardLabel", { question: poll.question })}
      className="chat-poll-card"
      data-legacy="true"
      role="group"
    >
      <p className="chat-poll-card__question">{poll.question}</p>
      <StatusLine
        items={[
          t(
            poll.multiple
              ? "chatActions.pollMultiple"
              : "chatActions.pollSingle",
          ),
        ]}
      />
      <ul className="chat-poll-card__options">
        {poll.options.map((option, index) => (
          <li className="chat-poll-option" key={index}>
            <span className="chat-poll-option__track">
              <span className="chat-poll-option__label">
                <span>{option}</span>
              </span>
            </span>
          </li>
        ))}
      </ul>
      <p className="chat-poll-card__legacy">
        {t("chatActions.pollLegacyNote")}
      </p>
    </div>
  );
}
