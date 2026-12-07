BEGIN;

-- MSG-NICKNAME-01: the private nickname ("Biệt danh") a viewer gives the
-- other member of a direct conversation.
--
-- * conversation_nicknames: at most one row per (tenant, conversation,
--   viewer). Only the viewer who wrote it ever reads it back, and only on
--   direct conversations; the other member never learns it exists.
-- * Clearing sets nickname to NULL: the runtime role never removes rows, and
--   a row disappears only with its conversation membership (ON DELETE
--   CASCADE).
--
-- The value is personal text typed by the viewer: it never enters audit or
-- outbox payloads, never advances activity_seq and is never logged (P4-08
-- message boundary).
CREATE TABLE tutorhub.conversation_nicknames (
    tenant_id uuid NOT NULL,
    conversation_id uuid NOT NULL,
    user_id uuid NOT NULL,
    nickname text,
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT conversation_nicknames_pk
        PRIMARY KEY (tenant_id, conversation_id, user_id),
    CONSTRAINT conversation_nicknames_member_fk
        FOREIGN KEY (tenant_id, conversation_id, user_id)
        REFERENCES tutorhub.conversation_members (tenant_id, conversation_id, user_id)
        ON DELETE CASCADE,
    CONSTRAINT conversation_nicknames_shape CHECK (
        nickname IS NULL OR (
            char_length(nickname) BETWEEN 1 AND 40
            AND nickname = btrim(nickname)
            AND nickname !~ '[[:cntrl:]]'
        )
    )
);

REVOKE ALL ON TABLE tutorhub.conversation_nicknames FROM PUBLIC;

-- Runtime privileges are provisioned by the migration owner outside this
-- file (docs/DATABASE.md): SELECT, INSERT, UPDATE (nickname, updated_at) on
-- conversation_nicknames only; no row removal, REFERENCES, TRIGGER or
-- table-level UPDATE.

COMMIT;
