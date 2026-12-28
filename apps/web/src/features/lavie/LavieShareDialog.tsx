import { useQueryClient } from "@tanstack/react-query";
import {
  APIRequestError,
  createLavieMessageShare,
  type LavieMessageShareRequest,
} from "@tutorhub/api-client";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
  EmptyState,
  ErrorState,
  ForbiddenState,
  Skeleton,
  SkeletonGroup,
} from "@tutorhub/ui";
import {
  RefreshCw,
  School,
  Search,
  Send,
  Share2,
  UserRound,
} from "lucide-react";
import { useId, useMemo, useRef, useState } from "react";
import {
  conversationQueryKeys,
  upsertCachedConversationMessage,
  useConversations,
} from "../../app/conversations";
import { conversationDisplayTitle } from "../../app/conversationNickname";
import { useI18n } from "../../app/i18n";
import type { LavieShareSource } from "./lavieClassContext";
import { LAVIE_SHARE_NOTE_LIMIT } from "./lavieClassModel";
import { lavieShareTargets, type LavieShared } from "./lavieShareModel";
import { lavieBaseUrl, withLavieWrite } from "./lavieQueries";

/**
 * LAVIE-04B (lazy chunk): "Gửi cho giáo viên / Chia sẻ". A finished answer
 * (with its question) or one artifact version goes into a direct or class
 * conversation as a Lavie card; the Lavie conversation itself stays
 * private. The server re-checks the source, the target and the note.
 */

export interface LavieShareDialogProps {
  tenantID: string;
  source: LavieShareSource;
  /** The class of the Lavie conversation: its class chat comes first. */
  classID: string | null;
  returnFocus: HTMLElement | null;
  onClose: () => void;
  onShared?: (shared: LavieShared) => void;
}

type ShareError =
  | "missing"
  | "forbidden"
  | "invalid"
  | "rateLimited"
  | "unavailable"
  | "network";

function shareErrorOf(error: unknown): ShareError {
  if (!(error instanceof APIRequestError)) return "network";
  if (error.status === 404 || error.status === 409) return "missing";
  if (error.status === 403) return "forbidden";
  if (error.status === 400 || error.status === 422) return "invalid";
  if (error.status === 429) return "rateLimited";
  return "unavailable";
}

export default function LavieShareDialog({
  classID,
  onClose,
  onShared,
  returnFocus,
  source,
  tenantID,
}: LavieShareDialogProps) {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const conversations = useConversations(tenantID);
  const [query, setQuery] = useState("");
  const [targetID, setTargetID] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [pin, setPin] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<ShareError | null>(null);
  // One client message ID per target: a retry never posts twice.
  const clientIDs = useRef(new Map<string, string>());
  const searchID = useId();
  const listID = useId();
  const noteID = useId();
  const counterID = useId();
  const pinID = useId();

  const all = useMemo(
    () => (conversations.data?.pages ?? []).flatMap((page) => page.items),
    [conversations.data?.pages],
  );
  const targets = useMemo(
    () => lavieShareTargets(all, classID, query),
    [all, classID, query],
  );
  const selected =
    all.find((conversation) => conversation.id === targetID) ?? null;
  const canPin = selected?.viewer_access.can_pin_messages === true;
  const noteLength = [...note].length;
  const noteTooLong = noteLength > LAVIE_SHARE_NOTE_LIMIT;
  const forbidden =
    conversations.error instanceof APIRequestError &&
    conversations.error.status === 403;

  const send = async () => {
    if (!selected || sending || noteTooLong) return;
    let clientMessageID = clientIDs.current.get(selected.id);
    if (!clientMessageID) {
      clientMessageID = crypto.randomUUID();
      clientIDs.current.set(selected.id, clientMessageID);
    }
    const base = {
      client_message_id: clientMessageID,
      conversation_id: selected.id,
      ...(note.trim() ? { note: note.trim() } : {}),
      ...(canPin && pin ? { pin_on_create: true } : {}),
    };
    const input: LavieMessageShareRequest =
      source.kind === "turn"
        ? {
            ...base,
            turn: {
              assistant_message_id: source.assistantMessageID,
              thread_id: source.threadID,
            },
          }
        : {
            ...base,
            artifact: {
              artifact_id: source.artifactID,
              thread_id: source.threadID,
              version: source.version,
            },
          };
    setSending(true);
    setError(null);
    try {
      const message = await withLavieWrite((csrfToken) =>
        createLavieMessageShare(tenantID, input, csrfToken, {
          baseUrl: lavieBaseUrl(),
        }),
      );
      upsertCachedConversationMessage(
        queryClient,
        tenantID,
        selected.id,
        message,
      );
      void queryClient.invalidateQueries({
        queryKey: conversationQueryKeys.lists(tenantID),
      });
      if (canPin && pin)
        void queryClient.invalidateQueries({
          queryKey: conversationQueryKeys.pins(tenantID, selected.id),
        });
      onShared?.({
        conversationID: selected.id,
        title: conversationDisplayTitle(selected),
      });
      onClose();
    } catch (caught) {
      setError(shareErrorOf(caught));
      setSending(false);
    }
  };

  let list;
  if (conversations.isPending) {
    list = (
      <SkeletonGroup label={t("lavie.shareTargetsLoading")}>
        <Skeleton height={44} />
        <Skeleton height={44} />
        <Skeleton height={44} />
      </SkeletonGroup>
    );
  } else if (conversations.isError && all.length === 0) {
    list = forbidden ? (
      <ForbiddenState
        description={t("lavie.shareForbiddenDescription")}
        title={t("lavie.shareForbiddenTitle")}
      />
    ) : (
      <ErrorState
        actions={
          <Button
            leadingIcon={<RefreshCw />}
            onClick={() => void conversations.refetch()}
            size="sm"
            variant="secondary"
          >
            {t("state.retry")}
          </Button>
        }
        description={t("lavie.shareTargetsErrorDescription")}
        title={t("lavie.shareTargetsErrorTitle")}
      />
    );
  } else if (targets.length === 0) {
    list = (
      <EmptyState
        description={
          query.trim()
            ? t("lavie.shareTargetsNoMatch")
            : t("lavie.shareTargetsEmptyDescription")
        }
        title={t("lavie.shareTargetsEmptyTitle")}
      />
    );
  } else {
    list = (
      <div
        aria-label={t("lavie.shareTargetsLabel")}
        className="lavie-share__targets"
        id={listID}
        role="radiogroup"
      >
        {targets.map(({ conversation, ownClass }) => {
          const checked = conversation.id === targetID;
          return (
            <label
              className="lavie-share__target"
              data-checked={checked || undefined}
              key={conversation.id}
            >
              <input
                checked={checked}
                name={listID}
                onChange={() => {
                  setTargetID(conversation.id);
                  setError(null);
                }}
                type="radio"
                value={conversation.id}
              />
              <span aria-hidden="true" className="lavie-share__avatar">
                {conversation.kind === "class" ? <School /> : <UserRound />}
              </span>
              <span className="lavie-share__target-body">
                <span
                  className="lavie-share__target-title"
                  title={conversationDisplayTitle(conversation)}
                >
                  {conversationDisplayTitle(conversation)}
                </span>
                <span className="lavie-share__target-meta">
                  {ownClass
                    ? t("lavie.shareOwnClass")
                    : conversation.kind === "class"
                      ? t("conversations.classKind")
                      : t("conversations.directKind")}
                </span>
              </span>
            </label>
          );
        })}
      </div>
    );
    if (conversations.hasNextPage)
      list = (
        <>
          {list}
          <Button
            disabled={conversations.isFetchingNextPage}
            loading={conversations.isFetchingNextPage}
            loadingLabel={t("lavie.shareTargetsLoading")}
            onClick={() => void conversations.fetchNextPage()}
            size="sm"
            variant="quiet"
          >
            {t("lavie.shareTargetsMore")}
          </Button>
        </>
      );
  }

  return (
    <Dialog
      onOpenChange={(open) => {
        if (!open && !sending) onClose();
      }}
      open
    >
      <DialogContent
        className="conversations-dialog lavie-dialog lavie-share"
        closeLabel={t("lavie.shareClose")}
        icon={<Share2 />}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          if (returnFocus?.isConnected) returnFocus.focus();
        }}
      >
        <DialogTitle>
          {source.kind === "turn"
            ? t("lavie.shareTurnTitle")
            : t("lavie.shareArtifactTitle", { title: source.title })}
        </DialogTitle>
        <DialogDescription>{t("lavie.shareDescription")}</DialogDescription>
        <form
          className="lavie-share__form"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void send();
          }}
        >
          <div className="lavie-share__search">
            <label className="visually-hidden" htmlFor={searchID}>
              {t("lavie.shareSearch")}
            </label>
            <Search aria-hidden="true" />
            <input
              aria-controls={listID}
              id={searchID}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t("lavie.shareSearch")}
              type="search"
              value={query}
            />
          </div>
          {list}
          <div className="lavie-share__note">
            <label className="lavie-policy__label" htmlFor={noteID}>
              {t("lavie.shareNote")}
            </label>
            <textarea
              aria-describedby={counterID}
              aria-invalid={noteTooLong || undefined}
              className="th-field__control lavie-policy__textarea"
              id={noteID}
              onChange={(event) => setNote(event.target.value)}
              placeholder={t("lavie.shareNotePlaceholder")}
              rows={3}
              value={note}
            />
            <p
              className="lavie-policy__hint"
              data-over={noteTooLong ? "true" : undefined}
              id={counterID}
            >
              {t("lavie.shareNoteCount", {
                count: noteLength,
                limit: LAVIE_SHARE_NOTE_LIMIT,
              })}
            </p>
          </div>
          {canPin && (
            <div className="lavie-share__pin">
              <input
                checked={pin}
                id={pinID}
                onChange={(event) => setPin(event.target.checked)}
                type="checkbox"
              />
              <label htmlFor={pinID}>{t("lavie.sharePin")}</label>
            </div>
          )}
          {error && (
            <p className="lavie-policy__error" role="alert">
              {t(`lavie.shareError.${error}` as const)}
            </p>
          )}
          <DialogFooter>
            <Button
              disabled={sending}
              onClick={onClose}
              type="button"
              variant="secondary"
            >
              {t("lavie.shareCancel")}
            </Button>
            <Button
              disabled={!selected || noteTooLong || sending}
              leadingIcon={<Send />}
              loading={sending}
              loadingLabel={t("lavie.shareSending")}
              type="submit"
            >
              {t("lavie.shareSend")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
