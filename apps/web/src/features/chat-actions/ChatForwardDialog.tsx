import { APIRequestError, type Conversation } from "@tutorhub/api-client";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
  Skeleton,
} from "@tutorhub/ui";
import {
  Check,
  Forward,
  Info,
  LoaderCircle,
  Paperclip,
  Search,
} from "lucide-react";
import { useId, useMemo, useRef, useState, type ReactNode } from "react";
import {
  useConversations,
  useForwardConversationMessage,
} from "../../app/conversations";
import { conversationDisplayTitle } from "../../app/conversationNickname";
import { useI18n, type TranslationKey } from "../../app/i18n";
import {
  CHAT_FORWARD_NOTE_MAX,
  chatForwardErrorKey,
  chatForwardTargets,
  type ChatForwardItem,
  type ChatForwardPayload,
} from "./chatForward";
import "./chatActions.css";

type RowStatus =
  | { done: number; state: "sending"; total: number }
  | { state: "sent" }
  | { done: number; error: string; state: "error"; total: number };

/**
 * One message sent into one target. The client message ID and the staged
 * attachment map are made once, so a retry replays the same step instead of
 * posting it twice; `sent` lets a retry resume after the steps that landed.
 */
interface ForwardStep {
  readonly clientMessageID: string;
  readonly payload: ChatForwardPayload;
  sent: boolean;
  readonly staged: Map<string, string>;
}

/** MSG-SYNC-05B: how the dialog ended, for the multi-select bar. */
export interface ChatForwardSummary {
  /** Conversations that received the whole batch. */
  readonly delivered: number;
}

/** Previewed lines of a batch before "+N more messages". */
const PREVIEW_LINES = 3;

function kindLabelKey(kind: Conversation["kind"]): TranslationKey {
  return kind === "class"
    ? "conversations.classKind"
    : kind === "room"
      ? "conversations.roomKind"
      : "conversations.directKind";
}

/** The batch in order, then the note when one was typed. */
function planSteps(
  items: readonly ChatForwardItem[],
  note: string,
): ForwardStep[] {
  const steps: ForwardStep[] = items.map((item) => ({
    clientMessageID: crypto.randomUUID(),
    payload: item.payload,
    sent: false,
    staged: new Map<string, string>(),
  }));
  const text = note.trim();
  if (text) {
    steps.push({
      clientMessageID: crypto.randomUUID(),
      payload: { attachments: [], content: text },
      sent: false,
      staged: new Map<string, string>(),
    });
  }
  return steps;
}

/**
 * MSG-FORWARD-01: Messenger-style "Forward". Every conversation the viewer
 * can post in has its own Send button, so one message can go to several
 * places; each row reports sending, sent or a retryable error on its own.
 * MSG-SYNC-05B (ADR-0048 v2 §6): up to 20 messages go together, oldest
 * first, followed by an optional note (500 characters at most). Each target
 * keeps its own ordered steps; Retry resumes at the step that failed with
 * the same client message ID and staged files, so nothing arrives twice.
 */
export function ChatForwardDialog({
  avatar,
  items,
  onClose,
  returnFocus,
  skippedCount = 0,
  tenantID,
  theme,
}: {
  avatar: (conversation: Conversation) => ReactNode;
  /** What is forwarded, oldest first (one message from a bubble). */
  items: readonly ChatForwardItem[];
  onClose: (summary: ChatForwardSummary) => void;
  /** Where focus goes when the dialog closes (it has no Radix trigger). */
  returnFocus?: () => void;
  /** Selected messages left out (polls, instant classes, gone cards). */
  skippedCount?: number;
  tenantID: string;
  /** The live room is always dark; its portaled dialogs follow it. */
  theme?: "dark";
}) {
  const { t } = useI18n();
  const conversations = useConversations(tenantID);
  const forward = useForwardConversationMessage(tenantID);
  const [query, setQuery] = useState("");
  const [note, setNote] = useState("");
  const [statuses, setStatuses] = useState<Record<string, RowStatus>>({});
  const [announcement, setAnnouncement] = useState("");
  const attempts = useRef(new Map<string, ForwardStep[]>());
  const searchID = useId();
  const noteID = useId();
  const noteCounterID = useId();
  const listHeadingID = useId();

  const payloads = useMemo(() => items.map((item) => item.payload), [items]);
  const targets = useMemo(
    () =>
      chatForwardTargets(
        (conversations.data?.pages ?? []).flatMap((page) => page.items),
        payloads,
        query,
      ),
    [conversations.data?.pages, payloads, query],
  );
  const sending = Object.values(statuses).some(
    (status) => status.state === "sending",
  );
  const forbidden =
    conversations.error instanceof APIRequestError &&
    conversations.error.status === 403;
  const loaded = conversations.isSuccess;
  const batch = items.length > 1;
  const first = items[0];
  const attachmentCount = items.reduce(
    (sum, item) => sum + item.payload.attachments.length,
    0,
  );
  const rest = items.length - PREVIEW_LINES;

  const setStatus = (conversationID: string, status: RowStatus) =>
    setStatuses((current) => ({ ...current, [conversationID]: status }));

  const close = () =>
    onClose({
      delivered: Object.values(statuses).filter(
        (status) => status.state === "sent",
      ).length,
    });

  const send = async (conversation: Conversation) => {
    let steps = attempts.current.get(conversation.id);
    if (!steps) {
      // The note belongs to the moment Send was pressed for this target.
      steps = planSteps(items, note);
      attempts.current.set(conversation.id, steps);
    }
    const total = steps.length;
    let done = steps.filter((step) => step.sent).length;
    setStatus(conversation.id, { done, state: "sending", total });
    setAnnouncement(
      t("chatActions.forwardSendingTo", {
        title: conversationDisplayTitle(conversation),
      }),
    );
    for (const step of steps) {
      if (step.sent) continue;
      try {
        await forward.mutateAsync({
          attachments: step.payload.attachments,
          clientMessageID: step.clientMessageID,
          content: step.payload.content,
          embed: step.payload.embed,
          staged: step.staged,
          targetConversationID: conversation.id,
        });
        step.sent = true;
        done += 1;
        if (done < total) {
          setStatus(conversation.id, { done, state: "sending", total });
        }
      } catch (error) {
        const text = t(chatForwardErrorKey(error));
        setStatus(conversation.id, {
          done,
          error: text,
          state: "error",
          total,
        });
        setAnnouncement(
          t("chatActions.forwardFailedTo", {
            error: text,
            title: conversationDisplayTitle(conversation),
          }),
        );
        return;
      }
    }
    setStatus(conversation.id, { state: "sent" });
    setAnnouncement(
      batch
        ? t("chatActions.forwardSentManyTo", {
            count: items.length,
            title: conversationDisplayTitle(conversation),
          })
        : t("chatActions.forwardSentTo", {
            title: conversationDisplayTitle(conversation),
          }),
    );
  };

  /** The second line of a row: progress, the error, or the kind. */
  const rowNote = (
    status: RowStatus | undefined,
    blocked: "attachments" | null,
  ) => {
    if (status?.state === "error") {
      return status.done > 0
        ? `${status.error} ${t("chatActions.forwardPartial", {
            done: status.done,
            total: status.total,
          })}`
        : status.error;
    }
    if (status?.state === "sending" && status.total > 1) {
      return t("chatActions.forwardProgress", {
        done: status.done,
        total: status.total,
      });
    }
    if (blocked === "attachments") return t("chatActions.forwardNoFiles");
    return null;
  };

  return (
    <Dialog
      onOpenChange={(open) => {
        if (!open && !sending) close();
      }}
      open
    >
      <DialogContent
        className="conversations-dialog composer-card-dialog chat-forward-dialog"
        closeLabel={t("chatActions.forwardClose")}
        data-theme={theme}
        icon={<Forward />}
        onCloseAutoFocus={(event) => {
          if (returnFocus) {
            event.preventDefault();
            returnFocus();
          }
        }}
      >
        <DialogTitle>{t("chatActions.forwardTitle")}</DialogTitle>
        <DialogDescription className="visually-hidden">
          {t("chatActions.forwardDescription")}
        </DialogDescription>

        <div className="chat-forward-dialog__body">
          <figure className="chat-forward-dialog__preview">
            <figcaption className="chat-forward-dialog__preview-label">
              {batch
                ? t("chatActions.forwardBatchLabel", { count: items.length })
                : t("chatActions.forwardPreviewLabel", {
                    name: first?.authorName ?? "",
                  })}
            </figcaption>
            {batch ? (
              <ul className="chat-forward-dialog__preview-list">
                {items.slice(0, PREVIEW_LINES).map((item) => (
                  <li key={item.id}>
                    <strong>{item.authorName}:</strong> {item.excerpt}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="chat-forward-dialog__preview-text">
                {first?.excerpt}
              </p>
            )}
            {batch && rest > 0 && (
              <p className="chat-forward-dialog__preview-more">
                {t("chatActions.forwardBatchMore", { count: rest })}
              </p>
            )}
            {attachmentCount > 0 && (
              <p className="chat-forward-dialog__preview-files">
                <Paperclip aria-hidden="true" />
                {t("chatActions.typeAttachments", { count: attachmentCount })}
              </p>
            )}
            {skippedCount > 0 && (
              <p className="chat-forward-dialog__preview-files">
                <Info aria-hidden="true" />
                {t("chatActions.forwardSkipped", { count: skippedCount })}
              </p>
            )}
          </figure>

          <div className="chat-forward-dialog__note">
            <label className="visually-hidden" htmlFor={noteID}>
              {t("chatActions.forwardNote")}
            </label>
            <textarea
              aria-describedby={noteCounterID}
              className="th-field__control"
              id={noteID}
              maxLength={CHAT_FORWARD_NOTE_MAX}
              onChange={(event) => setNote(event.target.value)}
              placeholder={t("chatActions.forwardNotePlaceholder")}
              readOnly={sending}
              rows={2}
              value={note}
            />
            <span
              aria-label={t("chatActions.forwardNoteCounter", {
                count: note.length,
                max: CHAT_FORWARD_NOTE_MAX,
              })}
              className="chat-forward-dialog__note-counter"
              id={noteCounterID}
              role="note"
            >
              {note.length}/{CHAT_FORWARD_NOTE_MAX}
            </span>
          </div>

          <label className="visually-hidden" htmlFor={searchID}>
            {t("chatActions.forwardSearch")}
          </label>
          <div className="composer-card-dialog__search">
            <Search aria-hidden="true" />
            <input
              autoComplete="off"
              id={searchID}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t("chatActions.forwardSearch")}
              type="search"
              value={query}
            />
          </div>

          <section
            aria-labelledby={listHeadingID}
            className="chat-forward-dialog__section"
          >
            <h3 className="chat-forward-dialog__heading" id={listHeadingID}>
              {t("chatActions.forwardRecent")}
            </h3>
            {targets.length > 0 && (
              <ul className="chat-forward-dialog__list">
                {targets.map(({ blocked, conversation }) => {
                  const status = statuses[conversation.id];
                  const sent = status?.state === "sent";
                  const rowSending = status?.state === "sending";
                  const failed = status?.state === "error";
                  // A sending or sent row keeps focus (aria-disabled, not
                  // disabled) so keyboard users are not dropped to <body>.
                  const inert = sent || rowSending;
                  const rowNoteID = `${listHeadingID}-${conversation.id}`;
                  const rowText = rowNote(status, blocked);
                  return (
                    <li className="chat-forward-target" key={conversation.id}>
                      {avatar(conversation)}
                      <span className="chat-forward-target__text">
                        <span className="chat-forward-target__title">
                          {conversationDisplayTitle(conversation)}
                        </span>
                        <span
                          className={
                            failed
                              ? "chat-forward-target__note chat-forward-target__note--error"
                              : "chat-forward-target__note"
                          }
                          id={rowText ? rowNoteID : undefined}
                        >
                          {rowText ?? t(kindLabelKey(conversation.kind))}
                        </span>
                      </span>
                      <Button
                        aria-busy={rowSending || undefined}
                        aria-describedby={rowText ? rowNoteID : undefined}
                        aria-disabled={inert || undefined}
                        aria-label={t(
                          sent
                            ? "chatActions.forwardSentLabel"
                            : rowSending
                              ? "chatActions.forwardSendingLabel"
                              : failed
                                ? "chatActions.forwardRetryLabel"
                                : "chatActions.forwardSendLabel",
                          { title: conversationDisplayTitle(conversation) },
                        )}
                        className="chat-forward-target__send"
                        data-state={status?.state ?? "idle"}
                        disabled={blocked !== null || items.length === 0}
                        leadingIcon={
                          rowSending ? (
                            <LoaderCircle className="th-button__spinner" />
                          ) : sent ? (
                            <Check />
                          ) : undefined
                        }
                        onClick={() => {
                          if (!inert) void send(conversation);
                        }}
                        size="sm"
                        variant="secondary"
                      >
                        {t(
                          sent
                            ? "chatActions.forwardSent"
                            : rowSending
                              ? "chatActions.forwardSending"
                              : failed
                                ? "chatActions.forwardRetry"
                                : "chatActions.forwardSend",
                        )}
                      </Button>
                    </li>
                  );
                })}
              </ul>
            )}
            {conversations.isPending && (
              <div aria-hidden="true" className="composer-card-dialog__loading">
                <Skeleton height={44} />
                <Skeleton height={44} />
                <Skeleton height={44} />
              </div>
            )}
            {conversations.isPending && (
              <p className="visually-hidden" role="status">
                {t("chatActions.forwardLoading")}
              </p>
            )}
            {loaded && targets.length === 0 && (
              <p className="composer-card-dialog__empty">
                {query.trim()
                  ? t("chatActions.forwardNoMatch")
                  : t("chatActions.forwardEmpty")}
              </p>
            )}
            {conversations.isError && (
              <p className="composer-card-dialog__notice" role="alert">
                <span>
                  {forbidden
                    ? t("chatActions.forwardListForbidden")
                    : t("chatActions.forwardListError")}
                </span>
                {!forbidden && (
                  <button
                    className="conversation-composer__notice-action"
                    onClick={() => void conversations.refetch()}
                    type="button"
                  >
                    {t("state.retry")}
                  </button>
                )}
              </p>
            )}
            {conversations.hasNextPage && (
              <Button
                className="chat-forward-dialog__more"
                loading={conversations.isFetchingNextPage}
                onClick={() => void conversations.fetchNextPage()}
                size="sm"
                variant="quiet"
              >
                {t("chatActions.forwardMore")}
              </Button>
            )}
          </section>
        </div>

        <p aria-live="polite" className="visually-hidden" role="status">
          {announcement}
        </p>
        <DialogFooter>
          <Button disabled={sending} onClick={close} variant="secondary">
            {t("chatActions.forwardDone")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
