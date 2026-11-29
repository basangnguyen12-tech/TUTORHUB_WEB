BEGIN;

-- Refuse to roll back once Slice 1 data exists: dropping the columns would
-- turn reply-by-ID messages into replies without a target and moderated
-- tombstones into author unsends.
LOCK TABLE tutorhub.conversations, tutorhub.messages IN SHARE ROW EXCLUSIVE MODE;

DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM tutorhub.messages
        WHERE reply_to_message_id IS NOT NULL
           OR deletion_kind = 'moderated'
    ) THEN
        RAISE EXCEPTION 'cannot roll back 000061_message_reply_moderation_and_sync: reply references or moderated tombstones exist'
            USING ERRCODE = 'restrict_violation';
    END IF;
END
$$;

-- Reverse order of the forward migration. Column-level runtime privileges on
-- the dropped columns disappear with the columns.
ALTER TABLE tutorhub.conversations
    DROP CONSTRAINT conversations_activity_seq_nonnegative;

ALTER TABLE tutorhub.conversations
    DROP COLUMN activity_seq;

DROP INDEX tutorhub.messages_reply_to_idx;
DROP INDEX tutorhub.messages_change_seq_idx;

ALTER TABLE tutorhub.messages
    DROP CONSTRAINT messages_change_seq_nonnegative,
    DROP CONSTRAINT messages_deletion_valid,
    DROP CONSTRAINT messages_deleted_by_membership_fk,
    DROP CONSTRAINT messages_reply_to_not_self,
    DROP CONSTRAINT messages_reply_to_fk;

ALTER TABLE tutorhub.messages
    DROP COLUMN change_seq,
    DROP COLUMN deleted_by_user_id,
    DROP COLUMN deletion_kind,
    DROP COLUMN reply_to_message_id;

COMMIT;
