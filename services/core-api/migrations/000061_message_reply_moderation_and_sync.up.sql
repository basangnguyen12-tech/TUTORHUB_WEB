BEGIN;

-- MSG-SYNC-01 (ADR-0048 v2 §2, Slice 1).
--
-- * reply_to_message_id: an immutable reference to an earlier message of the
--   same conversation. Read projections resolve it at read time, so a recalled
--   or moderated original never leaks through a reply.
-- * deletion_kind / deleted_by_user_id: content-free accountability for a
--   tombstone ('recalled' by its author or 'moderated' by a conversation
--   moderator). Message operations never write audit or outbox payloads
--   (P4-08); these columns are the durable record.
-- * conversations.activity_seq / messages.change_seq: a two-level watermark
--   for GET /conversations/{id}/changes delta sync.
ALTER TABLE tutorhub.messages
    ADD COLUMN reply_to_message_id uuid,
    ADD COLUMN deletion_kind text,
    ADD COLUMN deleted_by_user_id uuid,
    ADD COLUMN change_seq bigint NOT NULL DEFAULT 0;

-- Historical tombstones were author unsends; every existing row starts with
-- its own sequence as its latest shared change.
UPDATE tutorhub.messages
SET change_seq = sequence,
    deletion_kind = CASE WHEN state = 'deleted' THEN 'recalled' END,
    deleted_by_user_id = CASE WHEN state = 'deleted' THEN author_user_id END;

ALTER TABLE tutorhub.messages
    ADD CONSTRAINT messages_reply_to_fk
        FOREIGN KEY (tenant_id, conversation_id, reply_to_message_id)
        REFERENCES tutorhub.messages (tenant_id, conversation_id, id) NOT VALID,
    ADD CONSTRAINT messages_reply_to_not_self
        CHECK (reply_to_message_id IS NULL OR reply_to_message_id <> id),
    ADD CONSTRAINT messages_deleted_by_membership_fk
        FOREIGN KEY (tenant_id, deleted_by_user_id)
        REFERENCES tutorhub.memberships (tenant_id, user_id) NOT VALID,
    ADD CONSTRAINT messages_deletion_valid CHECK (
        (state = 'active' AND deletion_kind IS NULL AND deleted_by_user_id IS NULL)
        OR (
            state = 'deleted'
            AND deletion_kind IN ('recalled', 'moderated')
            AND deleted_by_user_id IS NOT NULL
            AND (deletion_kind <> 'recalled' OR deleted_by_user_id = author_user_id)
        )
    ),
    ADD CONSTRAINT messages_change_seq_nonnegative CHECK (change_seq >= 0);

ALTER TABLE tutorhub.messages VALIDATE CONSTRAINT messages_reply_to_fk;
ALTER TABLE tutorhub.messages VALIDATE CONSTRAINT messages_deleted_by_membership_fk;

CREATE INDEX messages_change_seq_idx
    ON tutorhub.messages (tenant_id, conversation_id, change_seq)
    WHERE change_seq > 0;

CREATE INDEX messages_reply_to_idx
    ON tutorhub.messages (tenant_id, conversation_id, reply_to_message_id)
    WHERE reply_to_message_id IS NOT NULL;

ALTER TABLE tutorhub.conversations
    ADD COLUMN activity_seq bigint NOT NULL DEFAULT 0,
    ADD CONSTRAINT conversations_activity_seq_nonnegative CHECK (activity_seq >= 0);

-- The watermark starts at the newest message sequence, so it is never below
-- any backfilled change_seq. updated_at is left untouched.
UPDATE tutorhub.conversations AS conversation
SET activity_seq = COALESCE((
    SELECT max(m.sequence)
    FROM tutorhub.messages AS m
    WHERE m.tenant_id = conversation.tenant_id
      AND m.conversation_id = conversation.id
), 0);

REVOKE ALL ON tutorhub.messages FROM PUBLIC;
REVOKE ALL ON tutorhub.conversations FROM PUBLIC;

-- Runtime privileges are provisioned by the migration owner outside this
-- file (docs/DATABASE.md): conversations gains UPDATE (activity_seq);
-- messages gains UPDATE (deletion_kind, deleted_by_user_id, change_seq).
-- reply_to_message_id stays immutable after INSERT for the runtime role.

COMMIT;
