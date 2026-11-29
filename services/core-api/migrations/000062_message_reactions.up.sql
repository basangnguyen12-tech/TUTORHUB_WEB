BEGIN;

-- MSG-SYNC-02 (ADR-0048 v2 §3, Slice 2): Zalo tap-accumulating reactions.
--
-- * message_reactions: one row per (message, member, reaction key). Every
--   tap adds to tap_count; a member's taps across all six keys are capped at
--   99 per message by the Core API. "Remove reaction" sets tap_count to 0, so
--   the runtime role never needs DELETE. The viewer's last reaction is the
--   row with the newest last_tapped_at among rows with tap_count > 0.
-- * message_reaction_mutations: insert-only idempotency ledger of delta
--   mutations ('add' / 'clear') keyed by the actor's client_mutation_id. It
--   also backs the per-actor rate limit. Rows are pruned only through the
--   maintenance function below.
--
-- Reactions never write audit or outbox payloads (P4-08 message boundary)
-- and never store or log message content.
CREATE TABLE tutorhub.message_reactions (
    tenant_id uuid NOT NULL,
    conversation_id uuid NOT NULL,
    message_id uuid NOT NULL,
    user_id uuid NOT NULL,
    reaction_key text NOT NULL,
    tap_count smallint NOT NULL,
    first_reacted_at timestamptz NOT NULL,
    last_tapped_at timestamptz NOT NULL,
    updated_at timestamptz NOT NULL,
    CONSTRAINT message_reactions_pk
        PRIMARY KEY (tenant_id, message_id, user_id, reaction_key),
    CONSTRAINT message_reactions_message_fk
        FOREIGN KEY (tenant_id, conversation_id, message_id)
        REFERENCES tutorhub.messages (tenant_id, conversation_id, id) ON DELETE CASCADE,
    CONSTRAINT message_reactions_member_fk
        FOREIGN KEY (tenant_id, user_id)
        REFERENCES tutorhub.memberships (tenant_id, user_id),
    CONSTRAINT message_reactions_key_valid
        CHECK (reaction_key IN ('like', 'love', 'haha', 'wow', 'sad', 'angry')),
    CONSTRAINT message_reactions_tap_count_valid
        CHECK (tap_count BETWEEN 0 AND 99),
    CONSTRAINT message_reactions_time_order
        CHECK (first_reacted_at <= last_tapped_at AND last_tapped_at <= updated_at)
);

-- Batch projection of one message page.
CREATE INDEX message_reactions_message_idx
    ON tutorhub.message_reactions (tenant_id, conversation_id, message_id)
    WHERE tap_count > 0;

-- "Who reacted" pages of one message.
CREATE INDEX message_reactions_list_idx
    ON tutorhub.message_reactions (tenant_id, message_id, last_tapped_at DESC, user_id)
    WHERE tap_count > 0;

CREATE TABLE tutorhub.message_reaction_mutations (
    tenant_id uuid NOT NULL,
    actor_user_id uuid NOT NULL,
    client_mutation_id uuid NOT NULL,
    conversation_id uuid NOT NULL,
    message_id uuid NOT NULL,
    operation text NOT NULL,
    reaction_key text,
    taps smallint,
    request_fingerprint bytea NOT NULL,
    created_at timestamptz NOT NULL,
    CONSTRAINT message_reaction_mutations_pk
        PRIMARY KEY (tenant_id, actor_user_id, client_mutation_id),
    CONSTRAINT message_reaction_mutations_message_fk
        FOREIGN KEY (tenant_id, conversation_id, message_id)
        REFERENCES tutorhub.messages (tenant_id, conversation_id, id) ON DELETE CASCADE,
    CONSTRAINT message_reaction_mutations_actor_fk
        FOREIGN KEY (tenant_id, actor_user_id)
        REFERENCES tutorhub.memberships (tenant_id, user_id),
    CONSTRAINT message_reaction_mutations_shape_valid CHECK (
        (
            operation = 'add'
            AND reaction_key IN ('like', 'love', 'haha', 'wow', 'sad', 'angry')
            AND taps BETWEEN 1 AND 99
        )
        OR (operation = 'clear' AND reaction_key IS NULL AND taps IS NULL)
    ),
    CONSTRAINT message_reaction_mutations_fingerprint_valid
        CHECK (octet_length(request_fingerprint) = 32)
);

-- Per-actor rate limit window (<= 120 mutations per 60 seconds).
CREATE INDEX message_reaction_mutations_rate_idx
    ON tutorhub.message_reaction_mutations (tenant_id, actor_user_id, created_at DESC);

-- Retention scan of the maintenance function.
CREATE INDEX message_reaction_mutations_retention_idx
    ON tutorhub.message_reaction_mutations (created_at);

-- Bounded ledger retention. The runtime role has no DELETE; a maintenance
-- login receives only EXECUTE on this function, provisioned outside this
-- file (docs/DATABASE.md). At least 7 days are always kept: a retry older
-- than the retained ledger is treated as a new tap and is still bounded by
-- the 99-tap cap.
CREATE FUNCTION tutorhub.prune_message_reaction_mutations(
    p_before timestamptz,
    p_batch_limit integer
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, tutorhub, pg_temp
AS $$
DECLARE
    deleted_count integer;
BEGIN
    IF p_before IS NULL
       OR p_before > pg_catalog.clock_timestamp() - interval '7 days' THEN
        RAISE EXCEPTION 'p_before must be at least 7 days in the past'
            USING ERRCODE = '22023';
    END IF;
    IF p_batch_limit IS NULL OR p_batch_limit < 1 OR p_batch_limit > 10000 THEN
        RAISE EXCEPTION 'p_batch_limit must be between 1 and 10000'
            USING ERRCODE = '22023';
    END IF;

    WITH expired AS (
        SELECT mutation.tenant_id, mutation.actor_user_id, mutation.client_mutation_id
        FROM tutorhub.message_reaction_mutations AS mutation
        WHERE mutation.created_at < p_before
        ORDER BY mutation.created_at
        LIMIT p_batch_limit
        FOR UPDATE SKIP LOCKED
    )
    DELETE FROM tutorhub.message_reaction_mutations AS mutation
    USING expired
    WHERE mutation.tenant_id = expired.tenant_id
      AND mutation.actor_user_id = expired.actor_user_id
      AND mutation.client_mutation_id = expired.client_mutation_id;
    GET DIAGNOSTICS deleted_count = ROW_COUNT;
    RETURN deleted_count;
END;
$$;

REVOKE ALL ON FUNCTION tutorhub.prune_message_reaction_mutations(timestamptz, integer) FROM PUBLIC;

COMMENT ON FUNCTION tutorhub.prune_message_reaction_mutations(timestamptz, integer) IS
    'MSG-SYNC-02 bounded idempotency-ledger retention (>= 7 days kept); caller receives only EXECUTE.';

REVOKE ALL ON tutorhub.message_reactions FROM PUBLIC;
REVOKE ALL ON tutorhub.message_reaction_mutations FROM PUBLIC;

-- Runtime privileges are provisioned by the migration owner outside this
-- file (docs/DATABASE.md): SELECT, INSERT on both tables; message_reactions
-- additionally gains UPDATE (tap_count, first_reacted_at, last_tapped_at,
-- updated_at); message_reaction_mutations gains no UPDATE column.

COMMIT;
