BEGIN;

-- MSG-UX-POLISH-01 (ADR-0053 §1): privacy-safe direct-chat presence.
--
-- * member_presence: one row per (tenant, member) holding the last time the
--   member was active in Messages and whether they share it. The Core API
--   writes it at most once a minute per member (write-throttled upsert on
--   foreground heartbeats and on message send/read), never serializes
--   last_active_at (only coarse buckets on direct conversations), and
--   applies reciprocity: a member who stops sharing also stops seeing.
--
-- The row never receives audit or outbox payloads (P4-08 message boundary)
-- and the runtime role never removes it: turning sharing off sets false and
-- the row disappears only with its membership (ON DELETE CASCADE).
CREATE TABLE tutorhub.member_presence (
    tenant_id uuid NOT NULL,
    user_id uuid NOT NULL,
    last_active_at timestamptz NOT NULL,
    share_presence boolean NOT NULL DEFAULT true,
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT member_presence_pk PRIMARY KEY (tenant_id, user_id),
    CONSTRAINT member_presence_membership_fk
        FOREIGN KEY (tenant_id, user_id)
        REFERENCES tutorhub.memberships (tenant_id, user_id) ON DELETE CASCADE,
    CONSTRAINT member_presence_time_order CHECK (last_active_at <= updated_at)
);

REVOKE ALL ON TABLE tutorhub.member_presence FROM PUBLIC;

-- Runtime privileges are provisioned by the migration owner outside this
-- file (docs/DATABASE.md): SELECT, INSERT, UPDATE (last_active_at,
-- share_presence, updated_at) on member_presence only; no row removal,
-- REFERENCES, TRIGGER or table-level UPDATE.

COMMIT;
