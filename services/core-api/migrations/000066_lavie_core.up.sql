BEGIN;

ALTER TABLE tutorhub.tenant_feature_overrides
    DROP CONSTRAINT tenant_feature_overrides_key_valid;

ALTER TABLE tutorhub.tenant_feature_overrides
    ADD CONSTRAINT tenant_feature_overrides_key_valid CHECK (
        feature_key IN (
            'membership_invitations', 'class_management', 'class_invite_links',
            'class_session_scheduling', 'class_session_recurrence',
            'in_app_notifications', 'availability_polls', 'conversations',
            'file_uploads', 'classroom_media_rooms', 'instant_study_rooms',
            'classroom_whiteboards', 'classroom_code_tool',
            'classroom_code_collaboration', 'code_snippet_library',
            'classroom_files_tool', 'classroom_pdf_collaboration', 'chat_stickers',
            'lavie_ai', 'lavie_student_full_solutions'
        )
    );

ALTER TABLE tutorhub.tenant_quota_overrides
    DROP CONSTRAINT tenant_quota_overrides_key_valid,
    DROP CONSTRAINT tenant_quota_overrides_limit_valid;

ALTER TABLE tutorhub.tenant_quota_overrides
    ADD CONSTRAINT tenant_quota_overrides_key_valid CHECK (
        quota_key IN (
            'members', 'active_classes', 'invite_creations_per_hour',
            'active_availability_polls', 'availability_poll_range_days',
            'availability_poll_slots', 'availability_poll_participants',
            'availability_poll_creations_per_hour',
            'availability_poll_capability_creations_per_hour',
            'active_study_meetings', 'study_meeting_creations_per_hour',
            'messages_per_tenant', 'message_sends_per_hour', 'files_per_tenant',
            'file_bytes_per_tenant', 'single_file_bytes',
            'file_upload_intents_per_hour', 'active_media_spaces',
            'media_participants_per_space', 'active_media_participants',
            'media_space_starts_per_hour', 'whiteboard_documents_per_tenant',
            'whiteboard_connections_per_tenant',
            'whiteboard_storage_bytes_per_tenant',
            'whiteboard_operations_per_minute', 'code_snippets_per_member',
            'code_storage_bytes_per_tenant', 'lavie_runs_per_member_per_day',
            'lavie_deep_runs_per_member_per_day', 'lavie_tokens_per_tenant_per_month'
        )
    ),
    ADD CONSTRAINT tenant_quota_overrides_limit_valid CHECK (
        (quota_key = 'members' AND limit_value BETWEEN 1 AND 10000)
        OR (quota_key = 'active_classes' AND limit_value BETWEEN 1 AND 1000)
        OR (quota_key = 'invite_creations_per_hour' AND limit_value BETWEEN 1 AND 10000)
        OR (quota_key = 'active_availability_polls' AND limit_value BETWEEN 1 AND 200)
        OR (quota_key = 'availability_poll_range_days' AND limit_value BETWEEN 1 AND 90)
        OR (quota_key = 'availability_poll_slots' AND limit_value BETWEEN 1 AND 1000)
        OR (quota_key = 'availability_poll_participants' AND limit_value BETWEEN 1 AND 500)
        OR (quota_key = 'availability_poll_creations_per_hour' AND limit_value BETWEEN 1 AND 200)
        OR (quota_key = 'availability_poll_capability_creations_per_hour' AND limit_value BETWEEN 1 AND 1000)
        OR (quota_key = 'active_study_meetings' AND limit_value BETWEEN 1 AND 200)
        OR (quota_key = 'study_meeting_creations_per_hour' AND limit_value BETWEEN 1 AND 200)
        OR (quota_key = 'messages_per_tenant' AND limit_value BETWEEN 1 AND 10000000)
        OR (quota_key = 'message_sends_per_hour' AND limit_value BETWEEN 1 AND 100000)
        OR (quota_key = 'files_per_tenant' AND limit_value BETWEEN 1 AND 1000000)
        OR (quota_key = 'file_bytes_per_tenant' AND limit_value BETWEEN 1 AND 10995116277760)
        OR (quota_key = 'single_file_bytes' AND limit_value BETWEEN 1 AND 5368709120)
        OR (quota_key = 'file_upload_intents_per_hour' AND limit_value BETWEEN 1 AND 100000)
        OR (quota_key = 'active_media_spaces' AND limit_value BETWEEN 1 AND 100)
        OR (quota_key = 'media_participants_per_space' AND limit_value BETWEEN 1 AND 50)
        OR (quota_key = 'active_media_participants' AND limit_value BETWEEN 1 AND 500)
        OR (quota_key = 'media_space_starts_per_hour' AND limit_value BETWEEN 1 AND 200)
        OR (quota_key = 'whiteboard_documents_per_tenant' AND limit_value BETWEEN 1 AND 100)
        OR (quota_key = 'whiteboard_connections_per_tenant' AND limit_value BETWEEN 1 AND 100)
        OR (quota_key = 'whiteboard_storage_bytes_per_tenant' AND limit_value BETWEEN 1 AND 10737418240)
        OR (quota_key = 'whiteboard_operations_per_minute' AND limit_value BETWEEN 1 AND 60000)
        OR (quota_key = 'code_snippets_per_member' AND limit_value BETWEEN 1 AND 1000)
        OR (quota_key = 'code_storage_bytes_per_tenant' AND limit_value BETWEEN 1 AND 524288000)
        OR (quota_key = 'lavie_runs_per_member_per_day' AND limit_value BETWEEN 1 AND 500)
        OR (quota_key = 'lavie_deep_runs_per_member_per_day' AND limit_value BETWEEN 1 AND 50)
        OR (quota_key = 'lavie_tokens_per_tenant_per_month' AND limit_value BETWEEN 1 AND 500000000)
    );

CREATE TABLE tutorhub.lavie_threads (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    owner_user_id uuid NOT NULL,
    client_thread_id uuid,
    title text NOT NULL DEFAULT '' CHECK (char_length(title) <= 120),
    title_source text NOT NULL DEFAULT 'auto' CHECK (title_source IN ('auto', 'user')),
    default_mode text NOT NULL DEFAULT 'tutor' CHECK (default_mode IN ('tutor', 'solve', 'deep')),
    pinned_at timestamptz,
    current_leaf_message_id uuid,
    last_message_at timestamptz NOT NULL DEFAULT now(),
    hidden_at timestamptz,
    retention_until timestamptz NOT NULL DEFAULT (now() + interval '365 days'),
    version bigint NOT NULL DEFAULT 1 CHECK (version >= 1),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (tenant_id, owner_user_id, id),
    FOREIGN KEY (tenant_id, owner_user_id) REFERENCES tutorhub.memberships (tenant_id, user_id)
);
CREATE UNIQUE INDEX lavie_threads_client_idx ON tutorhub.lavie_threads
    (tenant_id, owner_user_id, client_thread_id) WHERE client_thread_id IS NOT NULL;
CREATE INDEX lavie_threads_recent_idx ON tutorhub.lavie_threads
    (tenant_id, owner_user_id, last_message_at DESC, id DESC) WHERE hidden_at IS NULL;
CREATE INDEX lavie_threads_pinned_idx ON tutorhub.lavie_threads
    (tenant_id, owner_user_id, pinned_at DESC, last_message_at DESC, id DESC)
    WHERE hidden_at IS NULL AND pinned_at IS NOT NULL;
CREATE INDEX lavie_threads_retention_idx ON tutorhub.lavie_threads (retention_until, tenant_id, id);
CREATE INDEX lavie_threads_hidden_idx ON tutorhub.lavie_threads (hidden_at, tenant_id, id) WHERE hidden_at IS NOT NULL;

CREATE TABLE tutorhub.lavie_messages (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    owner_user_id uuid NOT NULL,
    thread_id uuid NOT NULL,
    parent_message_id uuid CHECK (parent_message_id <> id),
    role text NOT NULL CHECK (role IN ('user', 'assistant')),
    status text NOT NULL CHECK (status IN ('complete', 'streaming', 'interrupted', 'failed', 'blocked')),
    mode text NOT NULL CHECK (mode IN ('tutor', 'solve', 'deep')),
    content text NOT NULL DEFAULT '' CHECK (octet_length(content) <= 65536),
    reasoning_summary text CHECK (octet_length(reasoning_summary) <= 16384),
    model_alias text NOT NULL DEFAULT 'standard' CHECK (model_alias IN ('fast', 'standard', 'deep')),
    provider text NOT NULL DEFAULT '',
    provider_model text NOT NULL DEFAULT '',
    prompt_policy_version text NOT NULL DEFAULT '',
    reserved_tokens bigint NOT NULL DEFAULT 0 CHECK (reserved_tokens >= 0),
    reserved_cost_micros_usd bigint NOT NULL DEFAULT 0 CHECK (reserved_cost_micros_usd >= 0),
    input_tokens bigint NOT NULL DEFAULT 0 CHECK (input_tokens >= 0),
    cached_input_tokens bigint NOT NULL DEFAULT 0 CHECK (cached_input_tokens >= 0),
    output_tokens bigint NOT NULL DEFAULT 0 CHECK (output_tokens >= 0),
    reasoning_tokens bigint NOT NULL DEFAULT 0 CHECK (reasoning_tokens >= 0),
    cost_micros_usd bigint NOT NULL DEFAULT 0 CHECK (cost_micros_usd >= 0),
    ttft_ms integer NOT NULL DEFAULT 0 CHECK (ttft_ms >= 0),
    finish_reason text,
    error_code text,
    feedback_rating smallint CHECK (feedback_rating IN (-1, 1)),
    feedback_reason text CHECK (char_length(feedback_reason) <= 240),
    feedback_at timestamptz,
    idempotency_key uuid,
    request_digest bytea CHECK (request_digest IS NULL OR (octet_length(request_digest) = 32 AND role = 'assistant')),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    completed_at timestamptz,
    UNIQUE (tenant_id, thread_id, id),
    FOREIGN KEY (tenant_id, owner_user_id, thread_id) REFERENCES tutorhub.lavie_threads
        (tenant_id, owner_user_id, id) ON DELETE CASCADE,
    FOREIGN KEY (tenant_id, thread_id, parent_message_id) REFERENCES tutorhub.lavie_messages
        (tenant_id, thread_id, id)
);
ALTER TABLE tutorhub.lavie_threads ADD CONSTRAINT lavie_threads_current_leaf_fk
    FOREIGN KEY (tenant_id, id, current_leaf_message_id) REFERENCES tutorhub.lavie_messages
    (tenant_id, thread_id, id);
CREATE UNIQUE INDEX lavie_messages_idempotency_idx ON tutorhub.lavie_messages
    (tenant_id, owner_user_id, idempotency_key) WHERE idempotency_key IS NOT NULL;
CREATE INDEX lavie_messages_children_idx ON tutorhub.lavie_messages
    (tenant_id, thread_id, parent_message_id, created_at, id);

CREATE TABLE tutorhub.lavie_usage_daily (
    tenant_id uuid NOT NULL,
    user_id uuid NOT NULL,
    usage_date date NOT NULL,
    runs bigint NOT NULL DEFAULT 0 CHECK (runs >= 0),
    deep_runs bigint NOT NULL DEFAULT 0 CHECK (deep_runs >= 0),
    reserved_tokens bigint NOT NULL DEFAULT 0 CHECK (reserved_tokens >= 0),
    reserved_cost_micros_usd bigint NOT NULL DEFAULT 0 CHECK (reserved_cost_micros_usd >= 0),
    input_tokens bigint NOT NULL DEFAULT 0 CHECK (input_tokens >= 0),
    cached_input_tokens bigint NOT NULL DEFAULT 0 CHECK (cached_input_tokens >= 0),
    output_tokens bigint NOT NULL DEFAULT 0 CHECK (output_tokens >= 0),
    reasoning_tokens bigint NOT NULL DEFAULT 0 CHECK (reasoning_tokens >= 0),
    cost_micros_usd bigint NOT NULL DEFAULT 0 CHECK (cost_micros_usd >= 0),
    updated_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (tenant_id, user_id, usage_date),
    FOREIGN KEY (tenant_id, user_id) REFERENCES tutorhub.memberships (tenant_id, user_id)
);
CREATE INDEX lavie_usage_daily_month_idx ON tutorhub.lavie_usage_daily (usage_date, tenant_id);

CREATE TABLE tutorhub.lavie_safety_events (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    user_id uuid NOT NULL,
    thread_id uuid NOT NULL,
    message_id uuid NOT NULL,
    category text NOT NULL CHECK (category ~ '^[a-z][a-z0-9_-]{0,47}$'),
    severity text NOT NULL CHECK (severity ~ '^[a-z][a-z0-9_-]{0,23}$'),
    action text NOT NULL CHECK (action ~ '^[a-z][a-z0-9_-]{0,23}$'),
    created_at timestamptz NOT NULL DEFAULT now(),
    reviewed_by uuid,
    reviewed_at timestamptz,
    FOREIGN KEY (tenant_id, user_id, thread_id) REFERENCES tutorhub.lavie_threads
        (tenant_id, owner_user_id, id) ON DELETE CASCADE,
    FOREIGN KEY (tenant_id, thread_id, message_id) REFERENCES tutorhub.lavie_messages
        (tenant_id, thread_id, id) ON DELETE CASCADE,
    FOREIGN KEY (tenant_id, reviewed_by) REFERENCES tutorhub.memberships (tenant_id, user_id)
);
CREATE INDEX lavie_safety_events_message_idx ON tutorhub.lavie_safety_events (tenant_id, thread_id, message_id);

REVOKE ALL ON TABLE tutorhub.lavie_threads, tutorhub.lavie_messages,
    tutorhub.lavie_usage_daily, tutorhub.lavie_safety_events FROM PUBLIC;

CREATE FUNCTION tutorhub.purge_lavie_expired(p_limit integer)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = tutorhub, pg_catalog
AS $$
DECLARE
    removed integer;
BEGIN
    IF p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 5000 THEN
        RAISE EXCEPTION 'invalid retention batch size' USING ERRCODE = 'invalid_parameter_value';
    END IF;
    WITH expired AS (
        SELECT tenant_id, id FROM tutorhub.lavie_threads
        WHERE retention_until <= now() OR hidden_at <= now() - interval '30 days'
        ORDER BY retention_until, tenant_id, id
        LIMIT p_limit FOR UPDATE SKIP LOCKED
    )
    DELETE FROM tutorhub.lavie_threads t USING expired e WHERE t.tenant_id = e.tenant_id AND t.id = e.id;
    GET DIAGNOSTICS removed = ROW_COUNT;
    RETURN removed;
END
$$;
REVOKE ALL ON FUNCTION tutorhub.purge_lavie_expired(integer) FROM PUBLIC;

COMMIT;
