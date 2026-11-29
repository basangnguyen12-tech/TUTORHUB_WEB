BEGIN;

-- MSG-SYNC-03 (ADR-0048 v2 §4, Slice 3): atomic shared board.
--
-- * message_embeds gains the 'poll' kind (every reference column NULL); the
--   embed row stays insert-only and marks the message as a server-authored
--   card that cannot be edited.
-- * message_polls: the poll lifecycle. Only state/closed_at/closed_by_user_id/
--   close_reason/updated_at change after INSERT; question and settings are
--   immutable (voter_visibility included, D2). A deadline (closes_at) closes
--   the poll at read time without any worker.
-- * message_poll_options: insert-only options 0..9 with an accent/case-folded
--   label_key computed by the Core API (duplicate guard). Adding an option
--   serializes on the parent message_polls row (FOR UPDATE).
-- * message_poll_votes: one row per (poll, voter); option_indexes '{}' is a
--   retracted vote, so the runtime never needs DELETE. voter_user_id is kept
--   for anonymous polls too (one vote per member) and is never projected.
-- * message_pins: shared pins, at most 10 pinned per conversation (enforced
--   under the conversation row lock). Unpinning, including the automatic
--   unpin when a message is recalled or moderated, sets state 'unpinned'.
--
-- Polls and pins never write audit or outbox payloads (P4-08 message
-- boundary) and the Core API never logs questions, labels or choices.
ALTER TABLE tutorhub.message_embeds
    DROP CONSTRAINT message_embeds_kind_valid;

ALTER TABLE tutorhub.message_embeds
    ADD CONSTRAINT message_embeds_kind_valid CHECK (
        (
            kind = 'contact_card'
            AND target_user_id IS NOT NULL
            AND media_space_id IS NULL
            AND sticker_id IS NULL
        )
        OR (
            kind = 'instant_class'
            AND media_space_id IS NOT NULL
            AND target_user_id IS NULL
            AND sticker_id IS NULL
        )
        OR (
            kind = 'sticker'
            AND sticker_id IS NOT NULL
            AND target_user_id IS NULL
            AND media_space_id IS NULL
        )
        OR (
            kind = 'poll'
            AND target_user_id IS NULL
            AND media_space_id IS NULL
            AND sticker_id IS NULL
        )
    );

CREATE TABLE tutorhub.message_polls (
    tenant_id uuid NOT NULL,
    conversation_id uuid NOT NULL,
    message_id uuid NOT NULL,
    created_by_user_id uuid NOT NULL,
    question text NOT NULL,
    allow_multiple boolean NOT NULL,
    voter_visibility text NOT NULL,
    hide_results_until_voted boolean NOT NULL,
    allow_member_options boolean NOT NULL,
    closes_at timestamptz,
    state text NOT NULL DEFAULT 'open',
    closed_at timestamptz,
    closed_by_user_id uuid,
    close_reason text,
    created_at timestamptz NOT NULL,
    updated_at timestamptz NOT NULL,
    CONSTRAINT message_polls_pk PRIMARY KEY (tenant_id, message_id),
    CONSTRAINT message_polls_embed_fk
        FOREIGN KEY (tenant_id, message_id)
        REFERENCES tutorhub.message_embeds (tenant_id, message_id) ON DELETE CASCADE,
    CONSTRAINT message_polls_message_fk
        FOREIGN KEY (tenant_id, conversation_id, message_id)
        REFERENCES tutorhub.messages (tenant_id, conversation_id, id) ON DELETE CASCADE,
    CONSTRAINT message_polls_creator_fk
        FOREIGN KEY (tenant_id, created_by_user_id)
        REFERENCES tutorhub.memberships (tenant_id, user_id),
    CONSTRAINT message_polls_closer_fk
        FOREIGN KEY (tenant_id, closed_by_user_id)
        REFERENCES tutorhub.memberships (tenant_id, user_id),
    CONSTRAINT message_polls_question_valid CHECK (
        char_length(question) BETWEEN 1 AND 200
        AND position(E'\n' IN question) = 0
        AND position(E'\r' IN question) = 0
        AND question = btrim(question)
    ),
    CONSTRAINT message_polls_visibility_valid
        CHECK (voter_visibility IN ('public', 'moderators', 'anonymous')),
    CONSTRAINT message_polls_deadline_valid CHECK (
        closes_at IS NULL
        OR (
            closes_at >= created_at + interval '5 minutes'
            AND closes_at <= created_at + interval '30 days'
        )
    ),
    CONSTRAINT message_polls_lifecycle_valid CHECK (
        (
            state = 'open'
            AND closed_at IS NULL
            AND closed_by_user_id IS NULL
            AND close_reason IS NULL
        )
        OR (
            state = 'closed'
            AND closed_at IS NOT NULL
            AND closed_by_user_id IS NOT NULL
            AND close_reason IN ('manual', 'message_recalled')
        )
    ),
    CONSTRAINT message_polls_time_order
        CHECK (created_at <= updated_at AND (closed_at IS NULL OR created_at <= closed_at))
);

-- Board tab "Bình chọn" of one conversation (newest first).
CREATE INDEX message_polls_conversation_idx
    ON tutorhub.message_polls (tenant_id, conversation_id, created_at DESC);

CREATE TABLE tutorhub.message_poll_options (
    tenant_id uuid NOT NULL,
    message_id uuid NOT NULL,
    option_index smallint NOT NULL,
    label text NOT NULL,
    label_key text NOT NULL,
    added_by_user_id uuid NOT NULL,
    created_at timestamptz NOT NULL,
    CONSTRAINT message_poll_options_pk PRIMARY KEY (tenant_id, message_id, option_index),
    CONSTRAINT message_poll_options_label_unique UNIQUE (tenant_id, message_id, label_key),
    CONSTRAINT message_poll_options_poll_fk
        FOREIGN KEY (tenant_id, message_id)
        REFERENCES tutorhub.message_polls (tenant_id, message_id) ON DELETE CASCADE,
    CONSTRAINT message_poll_options_author_fk
        FOREIGN KEY (tenant_id, added_by_user_id)
        REFERENCES tutorhub.memberships (tenant_id, user_id),
    CONSTRAINT message_poll_options_index_valid CHECK (option_index BETWEEN 0 AND 9),
    CONSTRAINT message_poll_options_label_valid CHECK (
        char_length(label) BETWEEN 1 AND 120
        AND position(E'\n' IN label) = 0
        AND position(E'\r' IN label) = 0
        AND label = btrim(label)
        AND char_length(label_key) BETWEEN 1 AND 480
    )
);

CREATE TABLE tutorhub.message_poll_votes (
    tenant_id uuid NOT NULL,
    conversation_id uuid NOT NULL,
    message_id uuid NOT NULL,
    voter_user_id uuid NOT NULL,
    option_indexes smallint[] NOT NULL,
    first_voted_at timestamptz NOT NULL,
    updated_at timestamptz NOT NULL,
    CONSTRAINT message_poll_votes_pk PRIMARY KEY (tenant_id, message_id, voter_user_id),
    CONSTRAINT message_poll_votes_poll_fk
        FOREIGN KEY (tenant_id, message_id)
        REFERENCES tutorhub.message_polls (tenant_id, message_id) ON DELETE CASCADE,
    CONSTRAINT message_poll_votes_message_fk
        FOREIGN KEY (tenant_id, conversation_id, message_id)
        REFERENCES tutorhub.messages (tenant_id, conversation_id, id) ON DELETE CASCADE,
    CONSTRAINT message_poll_votes_voter_fk
        FOREIGN KEY (tenant_id, voter_user_id)
        REFERENCES tutorhub.memberships (tenant_id, user_id),
    CONSTRAINT message_poll_votes_indexes_valid CHECK (
        cardinality(option_indexes) <= 10
        AND (cardinality(option_indexes) = 0 OR array_ndims(option_indexes) = 1)
        AND array_position(option_indexes, NULL) IS NULL
        AND option_indexes <@ '{0,1,2,3,4,5,6,7,8,9}'::smallint[]
    ),
    CONSTRAINT message_poll_votes_time_order CHECK (first_voted_at <= updated_at)
);

-- "N người bình chọn" pages of one poll (only current voters).
CREATE INDEX message_poll_votes_list_idx
    ON tutorhub.message_poll_votes (tenant_id, message_id, updated_at DESC, voter_user_id)
    WHERE cardinality(option_indexes) > 0;

CREATE TABLE tutorhub.message_pins (
    tenant_id uuid NOT NULL,
    conversation_id uuid NOT NULL,
    message_id uuid NOT NULL,
    state text NOT NULL,
    pinned_by_user_id uuid NOT NULL,
    pinned_at timestamptz NOT NULL,
    unpinned_by_user_id uuid,
    unpin_reason text,
    created_at timestamptz NOT NULL,
    updated_at timestamptz NOT NULL,
    CONSTRAINT message_pins_pk PRIMARY KEY (tenant_id, conversation_id, message_id),
    CONSTRAINT message_pins_message_fk
        FOREIGN KEY (tenant_id, conversation_id, message_id)
        REFERENCES tutorhub.messages (tenant_id, conversation_id, id) ON DELETE CASCADE,
    CONSTRAINT message_pins_pinner_fk
        FOREIGN KEY (tenant_id, pinned_by_user_id)
        REFERENCES tutorhub.memberships (tenant_id, user_id),
    CONSTRAINT message_pins_unpinner_fk
        FOREIGN KEY (tenant_id, unpinned_by_user_id)
        REFERENCES tutorhub.memberships (tenant_id, user_id),
    CONSTRAINT message_pins_state_valid CHECK (
        (state = 'pinned' AND unpinned_by_user_id IS NULL AND unpin_reason IS NULL)
        OR (
            state = 'unpinned'
            AND unpinned_by_user_id IS NOT NULL
            AND unpin_reason IN ('manual', 'message_recalled')
        )
    ),
    CONSTRAINT message_pins_time_order
        CHECK (created_at <= pinned_at AND pinned_at <= updated_at)
);

-- Pin banner / board tab "Tin ghim": newest pin first, active pins only.
CREATE INDEX message_pins_active_idx
    ON tutorhub.message_pins (tenant_id, conversation_id, pinned_at DESC)
    WHERE state = 'pinned';

REVOKE ALL ON tutorhub.message_embeds FROM PUBLIC;
REVOKE ALL ON tutorhub.message_polls FROM PUBLIC;
REVOKE ALL ON tutorhub.message_poll_options FROM PUBLIC;
REVOKE ALL ON tutorhub.message_poll_votes FROM PUBLIC;
REVOKE ALL ON tutorhub.message_pins FROM PUBLIC;

-- Runtime privileges are provisioned by the migration owner outside this
-- file (docs/DATABASE.md): SELECT, INSERT on all four tables;
-- message_polls gains UPDATE (state, closed_at, closed_by_user_id,
-- close_reason, updated_at); message_poll_votes gains UPDATE
-- (option_indexes, updated_at); message_pins gains UPDATE (state,
-- pinned_by_user_id, pinned_at, unpinned_by_user_id, unpin_reason,
-- updated_at); message_poll_options gains no UPDATE column. Runtime grants
-- on tutorhub.message_embeds are unchanged: SELECT, INSERT only.

COMMIT;
