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
            'lavie_ai', 'lavie_student_full_solutions', 'lavie_voice'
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
            'lavie_deep_runs_per_member_per_day', 'lavie_tokens_per_tenant_per_month',
            'lavie_voice_minutes_per_member_per_day'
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
        OR (quota_key = 'lavie_voice_minutes_per_member_per_day' AND limit_value BETWEEN 1 AND 120)
    );

ALTER TABLE tutorhub.lavie_usage_daily
    ADD COLUMN audio_seconds bigint NOT NULL DEFAULT 0 CHECK (audio_seconds >= 0),
    ADD COLUMN reserved_audio_seconds bigint NOT NULL DEFAULT 0 CHECK (reserved_audio_seconds >= 0);
ALTER TABLE tutorhub.lavie_messages
    ADD COLUMN audio_seconds integer NOT NULL DEFAULT 0 CHECK (audio_seconds BETWEEN 0 AND 7200);

-- A transcription lease carries only duration and cost. It lets retention settle
-- an in-flight STT request after a process crash without retaining its clip.
CREATE TABLE tutorhub.lavie_voice_sessions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    owner_user_id uuid NOT NULL,
    kind text NOT NULL DEFAULT 'live' CHECK (kind IN ('live','transcription')),
    thread_id uuid,
    client_thread_id uuid,
    class_id uuid,
    mode text NOT NULL DEFAULT 'tutor' CHECK (mode IN ('tutor','solve')),
    voice text NOT NULL DEFAULT 'sage' CHECK (voice ~ '^[a-z]{2,24}$'),
    status text NOT NULL CHECK (status IN ('active','processing','finalizing','completed','cancelled','expired','blocked')),
    provider text NOT NULL DEFAULT '',
    provider_model text NOT NULL DEFAULT '',
    prompt_policy_version text NOT NULL DEFAULT '',
    upstream_session_id text NOT NULL DEFAULT '' CHECK (upstream_session_id COLLATE "C" ~ '^[A-Za-z0-9_-]{0,128}$'),
    close_pending boolean NOT NULL DEFAULT false CHECK (NOT close_pending OR upstream_session_id <> ''),
    usage_date date NOT NULL,
    max_duration_seconds integer NOT NULL,
    reserved_seconds integer NOT NULL CHECK (reserved_seconds BETWEEN 0 AND max_duration_seconds),
    unit_cost_per_minute bigint NOT NULL DEFAULT 0 CHECK (unit_cost_per_minute >= 0),
    reserved_cost_micros_usd bigint NOT NULL DEFAULT 0 CHECK (reserved_cost_micros_usd >= 0),
    actual_seconds integer NOT NULL DEFAULT 0 CHECK (actual_seconds BETWEEN 0 AND max_duration_seconds),
    cost_micros_usd bigint NOT NULL DEFAULT 0 CHECK (cost_micros_usd >= 0),
    user_message_id uuid,
    assistant_message_id uuid,
    message_ids uuid[] NOT NULL DEFAULT '{}' CHECK (cardinality(message_ids) <= 41),
    expires_at timestamptz NOT NULL,
    retention_until timestamptz NOT NULL DEFAULT (now() + interval '30 days'),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    completed_at timestamptz,
    CHECK ((kind = 'live' AND status <> 'processing' AND max_duration_seconds BETWEEN 15 AND 300)
        OR (kind = 'transcription' AND status NOT IN ('active','finalizing') AND max_duration_seconds BETWEEN 1 AND 120
            AND upstream_session_id = '')),
    CHECK (status <> 'finalizing' OR (reserved_seconds = 0 AND reserved_cost_micros_usd = 0 AND completed_at IS NOT NULL)),
    FOREIGN KEY (tenant_id, owner_user_id) REFERENCES tutorhub.memberships (tenant_id,user_id),
    FOREIGN KEY (tenant_id, owner_user_id, thread_id)
        REFERENCES tutorhub.lavie_threads (tenant_id,owner_user_id,id) ON DELETE SET NULL (thread_id),
    FOREIGN KEY (tenant_id, class_id)
        REFERENCES tutorhub.classes (tenant_id,id) ON DELETE SET NULL (class_id),
    FOREIGN KEY (tenant_id, thread_id, user_message_id)
        REFERENCES tutorhub.lavie_messages (tenant_id,thread_id,id) ON DELETE SET NULL (user_message_id),
    FOREIGN KEY (tenant_id, thread_id, assistant_message_id)
        REFERENCES tutorhub.lavie_messages (tenant_id,thread_id,id) ON DELETE SET NULL (assistant_message_id)
);
CREATE UNIQUE INDEX lavie_voice_sessions_one_active_idx
    ON tutorhub.lavie_voice_sessions (tenant_id,owner_user_id) WHERE status = 'active';
CREATE INDEX lavie_voice_sessions_owner_expiry_idx
    ON tutorhub.lavie_voice_sessions (tenant_id,owner_user_id,status,expires_at);
CREATE INDEX lavie_voice_sessions_expiry_idx
    ON tutorhub.lavie_voice_sessions (expires_at,id) WHERE status IN ('active','processing');
CREATE INDEX lavie_voice_sessions_close_idx
    ON tutorhub.lavie_voice_sessions (updated_at,id) WHERE close_pending;
CREATE INDEX lavie_voice_sessions_retention_idx
    ON tutorhub.lavie_voice_sessions (retention_until,tenant_id,id);
REVOKE ALL ON TABLE tutorhub.lavie_voice_sessions FROM PUBLIC;

-- Shared by lazy owner-scoped cleanup and maintenance. SECURITY INVOKER keeps
-- API calls subject to the same table and column grants as ordinary settlement.
CREATE FUNCTION tutorhub.expire_lavie_voice_session(p_tenant uuid, p_owner uuid, p_id uuid)
RETURNS boolean LANGUAGE plpgsql STRICT SECURITY INVOKER SET search_path = pg_catalog, tutorhub AS $$
DECLARE
    lease tutorhub.lavie_voice_sessions%ROWTYPE;
BEGIN
    PERFORM pg_advisory_xact_lock(1279346249,1);
    SELECT * INTO lease FROM tutorhub.lavie_voice_sessions
    WHERE tenant_id = p_tenant AND owner_user_id = p_owner AND id = p_id
      AND status IN ('active','processing') AND expires_at <= clock_timestamp() FOR UPDATE;
    IF NOT FOUND THEN
        RETURN false;
    END IF;
    UPDATE tutorhub.lavie_usage_daily
    SET reserved_audio_seconds = reserved_audio_seconds - lease.reserved_seconds,
        audio_seconds = audio_seconds + lease.reserved_seconds,
        reserved_cost_micros_usd = reserved_cost_micros_usd - lease.reserved_cost_micros_usd,
        cost_micros_usd = cost_micros_usd + lease.reserved_cost_micros_usd,
        updated_at = now()
    WHERE tenant_id = p_tenant AND user_id = p_owner AND usage_date = lease.usage_date;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'voice usage reservation missing' USING ERRCODE = 'integrity_constraint_violation';
    END IF;
    UPDATE tutorhub.lavie_voice_sessions
    SET status = 'expired', actual_seconds = reserved_seconds, cost_micros_usd = reserved_cost_micros_usd,
        reserved_seconds = 0, reserved_cost_micros_usd = 0, close_pending = upstream_session_id <> '',
        completed_at = now(), updated_at = now()
    WHERE tenant_id = p_tenant AND owner_user_id = p_owner AND id = p_id;
    RETURN true;
END
$$;
REVOKE ALL ON FUNCTION tutorhub.expire_lavie_voice_session(uuid,uuid,uuid) FROM PUBLIC;

CREATE OR REPLACE FUNCTION tutorhub.purge_lavie_expired(p_limit integer)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, tutorhub AS $$
DECLARE
    removed integer;
    attachments_removed integer;
    settled integer := 0;
    voice_removed integer;
    lease record;
BEGIN
    IF p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 5000 THEN
        RAISE EXCEPTION 'invalid retention batch size' USING ERRCODE = 'invalid_parameter_value';
    END IF;
    -- Acquire the common accounting lock before any row locks, including the
    -- ones taken by thread deletion and its foreign-key actions.
    PERFORM pg_advisory_xact_lock(1279346249,1);
    FOR lease IN SELECT tenant_id,owner_user_id,id FROM tutorhub.lavie_voice_sessions
        WHERE status IN ('active','processing') AND expires_at <= now()
        ORDER BY expires_at,id LIMIT p_limit FOR UPDATE SKIP LOCKED
    LOOP
        IF tutorhub.expire_lavie_voice_session(lease.tenant_id,lease.owner_user_id,lease.id) THEN
            settled := settled + 1;
        END IF;
    END LOOP;
    WITH expired AS (
        SELECT id FROM tutorhub.lavie_voice_sessions
        WHERE retention_until <= now() AND status NOT IN ('active','processing')
          -- Give a newly settled orphan one last sideband retry. An upstream
          -- outage must not keep a past-retention receipt indefinitely.
          AND (NOT close_pending OR coalesce(completed_at, created_at) <= now() - interval '1 minute')
        ORDER BY retention_until,tenant_id,id LIMIT (p_limit - settled) FOR UPDATE SKIP LOCKED
    )
    DELETE FROM tutorhub.lavie_voice_sessions s USING expired e WHERE s.id = e.id;
    GET DIAGNOSTICS voice_removed = ROW_COUNT;
    WITH expired AS (
        SELECT id FROM tutorhub.lavie_threads
        WHERE retention_until <= now() OR hidden_at <= now() - interval '30 days'
        ORDER BY retention_until, tenant_id, id LIMIT (p_limit - settled - voice_removed) FOR UPDATE SKIP LOCKED
    )
    DELETE FROM tutorhub.lavie_threads t USING expired e WHERE t.id = e.id;
    GET DIAGNOSTICS removed = ROW_COUNT;
    WITH expired AS (
        SELECT id FROM tutorhub.lavie_attachments
        WHERE retention_until <= now()
           OR (status = 'pending' AND upload_expires_at <= now())
           OR (status IN ('ready','expired','rejected') AND updated_at <= now() - interval '24 hours')
        ORDER BY retention_until, id LIMIT (p_limit - settled - voice_removed - removed) FOR UPDATE SKIP LOCKED
    )
    DELETE FROM tutorhub.lavie_attachments a USING expired e WHERE a.id = e.id;
    GET DIAGNOSTICS attachments_removed = ROW_COUNT;
    RETURN settled + voice_removed + removed + attachments_removed;
END
$$;
REVOKE ALL ON FUNCTION tutorhub.purge_lavie_expired(integer) FROM PUBLIC;

COMMIT;
