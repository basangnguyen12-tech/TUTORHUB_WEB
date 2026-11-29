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
import { Check, LoaderCircle, Paperclip, Search } from "lucide-react";
import { useId, useMemo, useRef, useState, type ReactNode } from "react";
import {
  useConversations,
  useForwardConversationMessage,
} from "../../app/conversations";
import { useI18n, type TranslationKey } from "../../app/i18n";
import {
  chatForwardErrorKey,
  chatForwardTargets,
  type ChatForwardPayload,
} from "./chatForward";
import "./chatActions.css";

type RowStatus =
  { state: "sending" } | { state: "sent" } | { error: string; state: "error" };

interface ForwardAttempt {
  clientMessageID: string;
  staged: Map<string, string>;
}

function kindLabelKey(kind: Conversation["kind"]): TranslationKey {
  return kind === "class"
    ? "conversations.classKind"
    : kind === "room"
      ? "conversations.roomKind"
      : "conversations.directKind";
}

/**
 * MSG-FORWARD-01: Messenger-style "Forward". Every conversation the viewer
 * can post in has its own Send button, so one message can go to several
 * places; each row reports sending, sent or a retryable error on its own.
 */
export function ChatForwardDialog({
  authorName,
  avatar,
  excerpt,
  onClose,
  payload,
  returnFocus,
  tenantID,
  theme,
}: {
  authorName: string;
  avatar: (conversation: Conversation) => ReactNode;
  /** One-line plain-text preview of what is forwarded. */
  excerpt: string;
  onClose: () => void;
  payload: ChatForwardPayload;
  /** Where focus goes when the dialog closes (it has no Radix trigger). */
  returnFocus?: () => void;
  tenantID: string;
  /** The live room is always dark; its portaled dialogs follow it. */
  theme?: "dark";
}) {
  const { t } = useI18n();
  const conversations = useConversations(tenantID);
  const forward = useForwardConversationMessage(tenantID);
  const [query, setQuery] = useState("");
  const [statuses, setStatuses] = useState<Record<string, RowStatus>>({});
  const [announcement, setAnnouncement] = useState("");
  const attempts = useRef(new Map<string, ForwardAttempt>());
  const searchID = useId();
  const listHeadingID = useId();

  const targets = useMemo(
    () =>
      chatForwardTargets(
        (conversations.data?.pages ?? []).flatMap((page) => page.items),
        payload,
        query,
      ),
    [conversations.data?.pages, payload, query],
  );
  const sending = Object.values(statuses).some(
    (status) => status.state === "sending",
  );
  const forbidden =
    conversations.error instanceof APIRequestError &&
    conversations.error.status === 403;
  const loaded = conversations.isSuccess;
  const attachmentCount = payload.attachments.length;

  const setStatus = (conversationID: string, status: RowStatus) =>
    setStatuses((current) => ({ ...current, [conversationID]: status }));

  const send = async (conversation: Conversation) => {
    const attempt = attempts.current.get(conversation.id) ?? {
      clientMessageID: crypto.randomUUID(),
      staged: new Map<string, string>(),
    };
    attempts.current.set(conversation.id, attempt);
    setStatus(conversation.id, { state: "sending" });
    setAnnouncement(
      t("chatActions.forwardSendingTo", { title: conversation.title }),
    );
    try {
      await forward.mutateAsync({
        attachments: payload.attachments,
        clientMessageID: attempt.clientMessageID,
        content: payload.content,
        embed: payload.embed,
        staged: attempt.staged,
        targetConversationID: conversation.id,
      });
      setStatus(conversation.id, { state: "sent" });
      setAnnouncement(
        t("chatActions.forwardSentTo", { title: conversation.title }),
      );
    } catch (error) {
      const text = t(chatForwardErrorKey(error));
      setStatus(conversation.id, { error: text, state: "error" });
      setAnnouncement(
        t("chatActions.forwardFailedTo", {
          error: text,
          title: conversation.title,
        }),
      );
    }
  };

  return (
    <Dialog
      onOpenChange={(open) => {
        if (!open && !sending) onClose();
      }}
      open
    >
      <DialogContent
        className="conversations-dialog composer-card-dialog chat-forward-dialog"
        closeLabel={t("chatActions.forwardClose")}
        data-theme={theme}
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
              {t("chatActions.forwardPreviewLabel", { name: authorName })}
            </figcaption>
            <p className="chat-forward-dialog__preview-text">{excerpt}</p>
            {attachmentCount > 0 && (
              <p className="chat-forward-dialog__preview-files">
                <Paperclip aria-hidden="true" />
                {t("chatActions.typeAttachments", { count: attachmentCount })}
              </p>
            )}
          </figure>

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
                  const noteID = `${listHeadingID}-${conversation.id}`;
                  const note =
                    status?.state === "error"
                      ? status.error
                      : blocked === "attachments"
                        ? t("chatActions.forwardNoFiles")
                        : null;
                  return (
                    <li className="chat-forward-target" key={conversation.id}>
                      {avatar(conversation)}
                      <span className="chat-forward-target__text">
                        <span className="chat-forward-target__title">
                          {conversation.title}
                        </span>
                        <span
                          className={
                            failed
                              ? "chat-forward-target__note chat-forward-target__note--error"
                              : "chat-forward-target__note"
                          }
                          id={note ? noteID : undefined}
                        >
                          {note ?? t(kindLabelKey(conversation.kind))}
                        </span>
                      </span>
                      <Button
                        aria-busy={rowSending || undefined}
                        aria-describedby={note ? noteID : undefined}
                        aria-disabled={inert || undefined}
                        aria-label={t(
                          sent
                            ? "chatActions.forwardSentLabel"
                            : rowSending
                              ? "chatActions.forwardSendingLabel"
                              : failed
                                ? "chatActions.forwardRetryLabel"
                                : "chatActions.forwardSendLabel",
                          { title: conversation.title },
                        )}
                        className="chat-forward-target__send"
                        data-state={status?.state ?? "idle"}
                        disabled={blocked !== null}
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
          <Button disabled={sending} onClick={onClose} variant="secondary">
            {t("chatActions.forwardDone")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
