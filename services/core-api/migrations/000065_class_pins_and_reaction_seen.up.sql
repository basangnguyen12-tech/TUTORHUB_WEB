BEGIN;

-- MSG-SYNC-05A (ADR-0048 v2 §6, Slice 5): student-pin class setting and the
-- author unseen-reaction indicator.
--
-- * class_conversation_settings: per class conversation switch
--   allow_member_pins (D5 extension). When true, every class member who can
--   post may pin, unpin and use pin_on_create; class moderators toggle it.
--   A child table keeps the exact column-level UPDATE contract on
--   tutorhub.conversations unchanged (mirrors room_conversation_settings).
-- * conversation_reaction_reads: the viewer's monotonic "reactions seen"
--   watermark per conversation (D10 extension). A reaction by another
--   member on the viewer's own active message with last_tapped_at after
--   seen_at counts as unseen. It is separate from the unread read markers
--   and never moves unread_count, conversations.updated_at or activity_seq.
--
-- Neither table ever receives audit or outbox payloads (P4-08 message
-- boundary), and the runtime role never needs row removal: turning the
-- switch off sets false, and seen_at only moves forward.
CREATE TABLE tutorhub.class_conversation_settings (
    tenant_id uuid NOT NULL,
    conversation_id uuid NOT NULL,
    allow_member_pins boolean NOT NULL DEFAULT false,
    updated_by_user_id uuid NOT NULL,
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT class_conversation_settings_pk PRIMARY KEY (tenant_id, conversation_id),
    CONSTRAINT class_conversation_settings_conversation_fk
        FOREIGN KEY (tenant_id, conversation_id)
        REFERENCES tutorhub.conversations (tenant_id, id) ON DELETE CASCADE,
    CONSTRAINT class_conversation_settings_updater_membership_fk
        FOREIGN KEY (tenant_id, updated_by_user_id)
        REFERENCES tutorhub.memberships (tenant_id, user_id)
);

CREATE TABLE tutorhub.conversation_reaction_reads (
    tenant_id uuid NOT NULL,
    conversation_id uuid NOT NULL,
    user_id uuid NOT NULL,
    seen_at timestamptz NOT NULL,
    updated_at timestamptz NOT NULL,
    CONSTRAINT conversation_reaction_reads_pk PRIMARY KEY (tenant_id, conversation_id, user_id),
    CONSTRAINT conversation_reaction_reads_conversation_fk
        FOREIGN KEY (tenant_id, conversation_id)
        REFERENCES tutorhub.conversations (tenant_id, id) ON DELETE CASCADE,
    CONSTRAINT conversation_reaction_reads_member_fk
        FOREIGN KEY (tenant_id, user_id)
        REFERENCES tutorhub.memberships (tenant_id, user_id),
    CONSTRAINT conversation_reaction_reads_time_order CHECK (seen_at <= updated_at)
);

-- Unseen-reaction probe: the viewer's own active messages, newest first.
CREATE INDEX messages_author_active_idx
    ON tutorhub.messages (tenant_id, conversation_id, author_user_id, sequence DESC)
    WHERE state = 'active';

-- Unseen-reaction probe: reactions of one message tapped after seen_at.
CREATE INDEX message_reactions_tapped_idx
    ON tutorhub.message_reactions (tenant_id, conversation_id, message_id, last_tapped_at DESC)
    WHERE tap_count > 0;

REVOKE ALL ON TABLE tutorhub.class_conversation_settings, tutorhub.conversation_reaction_reads FROM PUBLIC;

-- Runtime privileges are provisioned by the migration owner outside this
-- file (docs/DATABASE.md): SELECT, INSERT, UPDATE (allow_member_pins,
-- updated_by_user_id, updated_at) on class_conversation_settings and
-- SELECT, INSERT, UPDATE (seen_at, updated_at) on
-- conversation_reaction_reads only; no row removal, REFERENCES, TRIGGER or
-- table-level UPDATE.

COMMIT;
