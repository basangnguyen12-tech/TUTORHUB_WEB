import { Check, ChevronRight } from "lucide-react";
import { useId, useRef, useState } from "react";
import { useI18n } from "../../app/i18n";
import type { ChatPoll, ChatPollTally } from "./chatPoll";
import "./chatActions.css";

/**
 * MSG-ACTIONS-ZALO-01 (Zalo ref 5a6ae253): a poll card — bold question, the
 * answer mode, "N voted ▸", one light-blue progress row per option with its
 * count, and an outlined "Vote" / "Change vote" button that turns the rows
 * into checkboxes (or radios) until the choice is submitted.
 */
export function ChatPollCard({
  disabled = false,
  onVote,
  poll,
  tally,
}: {
  disabled?: boolean;
  onVote: (optionIndexes: number[]) => void;
  poll: ChatPoll;
  tally: ChatPollTally;
}) {
  const { t } = useI18n();
  const [editing, setEditing] = useState(false);
  const [choice, setChoice] = useState<number[]>([]);
  const [showVoted, setShowVoted] = useState(false);
  const firstChoice = useRef<HTMLInputElement>(null);
  const voteButton = useRef<HTMLButtonElement>(null);
  const baseID = useId();
  const votedID = `${baseID}-voted`;
  const voted = tally.mine.length > 0;
  const scale = Math.max(tally.voters, 1);

  const startEditing = () => {
    setChoice([...tally.mine]);
    setEditing(true);
    window.requestAnimationFrame(() => firstChoice.current?.focus());
  };
  const stopEditing = () => {
    setEditing(false);
    window.requestAnimationFrame(() => voteButton.current?.focus());
  };
  const toggle = (index: number, checked: boolean) => {
    setChoice((current) =>
      poll.multiple
        ? checked
          ? [...new Set([...current, index])].sort((a, b) => a - b)
          : current.filter((item) => item !== index)
        : checked
          ? [index]
          : [],
    );
  };

  return (
    <div
      aria-label={t("chatActions.pollCardLabel", { question: poll.question })}
      className="chat-poll-card"
      data-editing={editing ? "true" : undefined}
      role="group"
    >
      <p className="chat-poll-card__question">{poll.question}</p>
      <p className="chat-poll-card__mode">
        {t(
          poll.multiple ? "chatActions.pollMultiple" : "chatActions.pollSingle",
        )}
      </p>
      <button
        aria-controls={votedID}
        aria-expanded={showVoted}
        className="chat-poll-card__voters"
        onClick={() => setShowVoted((value) => !value)}
        type="button"
      >
        {t("chatActions.pollVoters", { count: tally.voters })}
        <ChevronRight aria-hidden="true" />
      </button>
      <div className="chat-poll-card__voted" hidden={!showVoted} id={votedID}>
        {tally.counts.some((count) => count > 0) ? (
          <>
            <p className="visually-hidden">{t("chatActions.pollVotedList")}</p>
            <ul>
              {poll.options.map((option, index) =>
                (tally.counts[index] ?? 0) > 0 ? (
                  <li key={index}>
                    {t("chatActions.pollOptionVotes", {
                      count: tally.counts[index] ?? 0,
                      option,
                    })}
                    {tally.mine.includes(index) &&
                      ` (${t("chatActions.pollOptionMine")})`}
                  </li>
                ) : null,
              )}
            </ul>
          </>
        ) : (
          <p>{t("chatActions.pollNoVotes")}</p>
        )}
      </div>
      {editing ? (
        <form
          className="chat-poll-card__form"
          onSubmit={(event) => {
            event.preventDefault();
            onVote(choice);
            stopEditing();
          }}
        >
          <fieldset className="chat-poll-card__choices">
            <legend className="visually-hidden">
              {t("chatActions.pollChooseLegend", { question: poll.question })}
            </legend>
            {poll.options.map((option, index) => (
              <label
                className="chat-poll-option chat-poll-option--choice"
                key={index}
              >
                <input
                  checked={choice.includes(index)}
                  name={`${baseID}-choice`}
                  onChange={(event) => toggle(index, event.target.checked)}
                  ref={index === 0 ? firstChoice : undefined}
                  type={poll.multiple ? "checkbox" : "radio"}
                  value={index}
                />
                <span className="chat-poll-option__label">{option}</span>
              </label>
            ))}
          </fieldset>
          <div className="chat-poll-card__actions">
            <button
              className="chat-poll-card__button"
              onClick={stopEditing}
              type="button"
            >
              {t("chatActions.pollCancelVote")}
            </button>
            <button
              className="chat-poll-card__button chat-poll-card__button--primary"
              type="submit"
            >
              {t("chatActions.pollConfirm")}
            </button>
          </div>
        </form>
      ) : (
        <>
          <ul className="chat-poll-card__options">
            {poll.options.map((option, index) => {
              const count = tally.counts[index] ?? 0;
              const mine = tally.mine.includes(index);
              return (
                <li
                  className="chat-poll-option"
                  data-mine={mine ? "true" : undefined}
                  key={index}
                >
                  <span className="chat-poll-option__track">
                    <span
                      aria-hidden="true"
                      className="chat-poll-option__bar"
                      style={{ width: `${Math.round((count / scale) * 100)}%` }}
                    />
                    <span className="chat-poll-option__label">
                      {mine && <Check aria-hidden="true" />}
                      <span>{option}</span>
                    </span>
                  </span>
                  <span aria-hidden="true" className="chat-poll-option__count">
                    {count}
                  </span>
                  <span className="visually-hidden">
                    {`, ${t("chatActions.pollVotesCount", { count })}`}
                    {mine && `, ${t("chatActions.pollOptionMine")}`}
                  </span>
                </li>
              );
            })}
          </ul>
          <button
            className="chat-poll-card__vote"
            disabled={disabled}
            onClick={startEditing}
            ref={voteButton}
            type="button"
          >
            {t(voted ? "chatActions.pollChangeVote" : "chatActions.pollVote")}
          </button>
        </>
      )}
    </div>
  );
}
