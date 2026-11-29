BEGIN;

-- MSG-SYNC-04 (ADR-0048 v2 §5, Slice 4): cross-device personal marks.
--
-- * starred: the viewer's own bookmark ("Đánh dấu"), listed in the Board's
--   private region "🔒 Của tôi".
-- * hidden: "Xóa chỉ ở phía tôi". The message disappears from that viewer's
--   pages, context windows, pins, polls, last_message preview and unread
--   count; a reply quoting it shows only that the viewer deleted it.
--
-- Marks are private: they never advance the shared conversation or
-- message watermarks, messages.version or unread counts, and another
-- member's marks are never projected. Clearing a mark sets the flag to
-- false (the runtime never needs DELETE); hiding always clears the star.
-- Devices of the same viewer sync through an (updated_at, message_id)
-- cursor on message_user_marks_sync_idx. Marks never write audit or outbox
-- payloads (P4-08 message boundary) and the Core API never logs which
-- message a viewer starred or hid.
CREATE TABLE tutorhub.message_user_marks (
    tenant_id uuid NOT NULL,
    user_id uuid NOT NULL,
    conversation_id uuid NOT NULL,
    message_id uuid NOT NULL,
    starred boolean NOT NULL DEFAULT false,
    starred_at timestamptz,
    hidden boolean NOT NULL DEFAULT false,
    hidden_at timestamptz,
    created_at timestamptz NOT NULL,
    updated_at timestamptz NOT NULL,
    CONSTRAINT message_user_marks_pk PRIMARY KEY (tenant_id, user_id, message_id),
    CONSTRAINT message_user_marks_message_fk
        FOREIGN KEY (tenant_id, conversation_id, message_id)
        REFERENCES tutorhub.messages (tenant_id, conversation_id, id) ON DELETE CASCADE,
    CONSTRAINT message_user_marks_member_fk
        FOREIGN KEY (tenant_id, user_id)
        REFERENCES tutorhub.memberships (tenant_id, user_id),
    CONSTRAINT message_user_marks_starred_valid CHECK (
        (starred AND starred_at IS NOT NULL) OR (NOT starred AND starred_at IS NULL)
    ),
    CONSTRAINT message_user_marks_hidden_valid CHECK (
        (hidden AND hidden_at IS NOT NULL) OR (NOT hidden AND hidden_at IS NULL)
    ),
    CONSTRAINT message_user_marks_exclusive_hidden CHECK (NOT (hidden AND starred)),
    CONSTRAINT message_user_marks_time_order CHECK (created_at <= updated_at)
);

-- Multi-device delta (GET /changes?marks_after=): the viewer's marks of one
-- conversation in (updated_at, message_id) order.
CREATE INDEX message_user_marks_sync_idx
    ON tutorhub.message_user_marks (tenant_id, user_id, conversation_id, updated_at, message_id);

-- Board region "🔒 Của tôi": most recently starred first.
CREATE INDEX message_user_marks_starred_idx
    ON tutorhub.message_user_marks (tenant_id, user_id, conversation_id, starred_at DESC, message_id DESC)
    WHERE starred;

-- NOT EXISTS probes of every read path that drops hidden messages.
CREATE INDEX message_user_marks_hidden_idx
    ON tutorhub.message_user_marks (tenant_id, user_id, conversation_id, message_id)
    WHERE hidden;

REVOKE ALL ON TABLE tutorhub.message_user_marks FROM PUBLIC;

-- Runtime privileges are provisioned by the migration owner outside this
-- file (docs/DATABASE.md): SELECT, INSERT and UPDATE (starred, starred_at,
-- hidden, hidden_at, updated_at) only; no row removal, REFERENCES,
-- TRIGGER or table-level UPDATE.

COMMIT;
