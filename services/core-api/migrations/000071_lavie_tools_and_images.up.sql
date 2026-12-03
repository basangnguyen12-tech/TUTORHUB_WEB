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
            'lavie_ai', 'lavie_student_full_solutions', 'lavie_voice', 'lavie_image_generation'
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
            'lavie_voice_minutes_per_member_per_day', 'lavie_images_per_member_per_day'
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
        OR (quota_key = 'lavie_images_per_member_per_day' AND limit_value BETWEEN 1 AND 50)
    );

ALTER TABLE tutorhub.lavie_usage_daily
    ADD COLUMN images_out bigint NOT NULL DEFAULT 0 CHECK (images_out >= 0),
    ADD COLUMN reserved_images_out bigint NOT NULL DEFAULT 0 CHECK (reserved_images_out >= 0);
ALTER TABLE tutorhub.lavie_messages
    ADD COLUMN images_out integer NOT NULL DEFAULT 0 CHECK (images_out BETWEEN 0 AND 4),
    ADD COLUMN reserved_images_out smallint NOT NULL DEFAULT 0 CHECK (reserved_images_out BETWEEN 0 AND 1),
    ADD COLUMN tool_calls_count integer NOT NULL DEFAULT 0 CHECK (tool_calls_count BETWEEN 0 AND 3);

CREATE INDEX lavie_messages_active_image_hold_idx ON tutorhub.lavie_messages (created_at, tenant_id, id)
    WHERE status = 'streaming' AND reserved_images_out > 0;

CREATE TABLE tutorhub.lavie_generated_images (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    owner_user_id uuid NOT NULL,
    thread_id uuid NOT NULL,
    message_id uuid NOT NULL,
    aspect_ratio text NOT NULL CHECK (aspect_ratio IN ('1:1','16:9','9:16')),
    media_type text NOT NULL DEFAULT 'image/png' CHECK (media_type = 'image/png'),
    width_px integer NOT NULL CHECK (width_px BETWEEN 64 AND 4096),
    height_px integer NOT NULL CHECK (height_px BETWEEN 64 AND 4096),
    size_bytes bigint NOT NULL CHECK (size_bytes BETWEEN 1 AND 10485760),
    sha256 text NOT NULL CHECK (sha256 COLLATE "C" ~ '^[0-9a-f]{64}$'),
    provider text NOT NULL DEFAULT '',
    provider_model text NOT NULL DEFAULT '',
    storage_backend text NOT NULL CHECK (storage_backend IN ('b2','inline_dev')),
    object_key text,
    storage_version_id text,
    inline_bytes bytea,
    status text NOT NULL CHECK (status IN ('pending','ready','expired')),
    ai_generated boolean NOT NULL DEFAULT true CHECK (ai_generated),
    message_offset integer CHECK (message_offset >= 0),
    retention_until timestamptz NOT NULL DEFAULT (now() + interval '90 days'),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (tenant_id, message_id),
    FOREIGN KEY (tenant_id, owner_user_id, thread_id) REFERENCES tutorhub.lavie_threads
        (tenant_id, owner_user_id, id) ON DELETE CASCADE,
    FOREIGN KEY (tenant_id, thread_id, message_id) REFERENCES tutorhub.lavie_messages
        (tenant_id, thread_id, id) ON DELETE CASCADE,
    CHECK (
        (storage_backend = 'b2' AND object_key IS NOT NULL
         AND object_key = 'lavie-images/' || tenant_id::text || '/' || id::text || '.png'
         AND inline_bytes IS NULL
         AND ((status = 'pending' AND storage_version_id IS NULL)
              OR (status = 'ready' AND storage_version_id IS NOT NULL AND btrim(storage_version_id) <> '')
              OR status = 'expired'))
        OR
        (storage_backend = 'inline_dev' AND object_key IS NULL AND storage_version_id IS NULL
         AND ((status = 'ready' AND inline_bytes IS NOT NULL AND octet_length(inline_bytes) = size_bytes)
              OR (status = 'expired' AND inline_bytes IS NULL)))
    )
);
CREATE INDEX lavie_generated_images_retention_idx ON tutorhub.lavie_generated_images (retention_until, id);
CREATE INDEX lavie_generated_images_pending_idx ON tutorhub.lavie_generated_images (created_at, id)
    WHERE status = 'pending';

CREATE TABLE tutorhub.lavie_tool_executions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    owner_user_id uuid NOT NULL,
    thread_id uuid NOT NULL,
    message_id uuid NOT NULL,
    round smallint NOT NULL CHECK (round BETWEEN 1 AND 3),
    call_id text NOT NULL CHECK (char_length(call_id) BETWEEN 1 AND 128),
    tool_name text NOT NULL CHECK (tool_name = 'run_python'),
    code text NOT NULL CHECK (octet_length(code) BETWEEN 1 AND 32768),
    purpose text CHECK (octet_length(purpose) <= 512),
    status text NOT NULL CHECK (status IN ('completed','error','timed_out')),
    stdout_excerpt text NOT NULL DEFAULT '' CHECK (octet_length(stdout_excerpt) <= 65536),
    stderr_excerpt text NOT NULL DEFAULT '' CHECK (octet_length(stderr_excerpt) <= 16384),
    duration_ms integer NOT NULL DEFAULT 0 CHECK (duration_ms BETWEEN 0 AND 15000),
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (tenant_id, message_id, round),
    UNIQUE (tenant_id, message_id, call_id),
    FOREIGN KEY (tenant_id, owner_user_id, thread_id) REFERENCES tutorhub.lavie_threads
        (tenant_id, owner_user_id, id) ON DELETE CASCADE,
    FOREIGN KEY (tenant_id, thread_id, message_id) REFERENCES tutorhub.lavie_messages
        (tenant_id, thread_id, id) ON DELETE CASCADE
);
REVOKE ALL ON tutorhub.lavie_generated_images, tutorhub.lavie_tool_executions FROM PUBLIC;

-- Both request recovery and hourly maintenance must settle a hold on its
-- original civil day before the only evidence of a completed generation expires.
CREATE FUNCTION tutorhub.interrupt_stale_lavie_message(p_tenant uuid, p_owner uuid, p_thread uuid, p_message uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog, tutorhub AS $$
DECLARE
    stale record;
    usage_day date;
    produced integer := 0;
    cost bigint := 0;
BEGIN
    IF NOT pg_try_advisory_xact_lock(1279346249,1) THEN
        RETURN false;
    END IF;
    SELECT m.reserved_images_out, m.reserved_cost_micros_usd, m.created_at INTO stale
    FROM tutorhub.lavie_messages m
    WHERE m.tenant_id = p_tenant AND m.owner_user_id = p_owner AND m.thread_id = p_thread AND m.id = p_message
      AND m.role = 'assistant' AND m.status = 'streaming'
      AND m.created_at < now() - CASE m.mode WHEN 'deep' THEN interval '9 minutes' ELSE interval '6 minutes' END
    FOR UPDATE SKIP LOCKED;
    IF NOT FOUND THEN
        RETURN false;
    END IF;
    IF stale.reserved_images_out > 0 THEN
        usage_day := (stale.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date;
        PERFORM 1 FROM tutorhub.lavie_usage_daily
         WHERE tenant_id = p_tenant AND user_id = p_owner AND usage_date = usage_day FOR UPDATE SKIP LOCKED;
        IF NOT FOUND THEN
            RETURN false;
        END IF;
        IF EXISTS (SELECT FROM tutorhub.lavie_generated_images
            WHERE tenant_id = p_tenant AND owner_user_id = p_owner AND thread_id = p_thread AND message_id = p_message) THEN
            produced := 1;
            cost := stale.reserved_cost_micros_usd;
        END IF;
        -- Without an intent the provider outcome is unknown. Release the daily
        -- image slot but keep its unresolved budget reservation, as for chat.
        UPDATE tutorhub.lavie_usage_daily
        SET reserved_images_out = reserved_images_out - stale.reserved_images_out,
            images_out = images_out + produced, reserved_cost_micros_usd = reserved_cost_micros_usd - cost,
            cost_micros_usd = cost_micros_usd + cost, updated_at = now()
        WHERE tenant_id = p_tenant AND user_id = p_owner AND usage_date = usage_day;
    END IF;
    UPDATE tutorhub.lavie_messages m
    SET status = 'interrupted', finish_reason = 'connection_lost', completed_at = now(), updated_at = now(),
        tool_calls_count = (SELECT count(*) FROM tutorhub.lavie_tool_executions e
            WHERE e.tenant_id = p_tenant AND e.owner_user_id = p_owner AND e.message_id = p_message),
        images_out = produced, reserved_images_out = 0,
        cost_micros_usd = m.cost_micros_usd + cost, reserved_cost_micros_usd = m.reserved_cost_micros_usd - cost
    WHERE m.tenant_id = p_tenant AND m.owner_user_id = p_owner AND m.id = p_message;
    RETURN true;
END
$$;
REVOKE ALL ON FUNCTION tutorhub.interrupt_stale_lavie_message(uuid,uuid,uuid,uuid) FROM PUBLIC;

CREATE OR REPLACE FUNCTION tutorhub.purge_lavie_expired(p_limit integer)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, tutorhub AS $$
DECLARE
    removed integer;
    attachments_removed integer;
    images_removed integer;
    settled integer := 0;
    image_holds_settled integer := 0;
    voice_removed integer;
    lease record;
BEGIN
    IF p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 5000 THEN
        RAISE EXCEPTION 'invalid retention batch size' USING ERRCODE = 'invalid_parameter_value';
    END IF;
    -- Acquire the common accounting lock before any row locks, including the
    -- ones taken by thread deletion and its foreign-key actions.
    IF NOT pg_try_advisory_xact_lock(1279346249,1) THEN
        RETURN 0;
    END IF;
    FOR lease IN SELECT tenant_id, owner_user_id, thread_id, id FROM tutorhub.lavie_messages
        WHERE status = 'streaming' AND reserved_images_out > 0
          AND created_at < now() - CASE mode WHEN 'deep' THEN interval '9 minutes' ELSE interval '6 minutes' END
        ORDER BY created_at, tenant_id, id LIMIT p_limit FOR UPDATE SKIP LOCKED
    LOOP
        IF tutorhub.interrupt_stale_lavie_message(lease.tenant_id,lease.owner_user_id,lease.thread_id,lease.id) THEN
            image_holds_settled := image_holds_settled + 1;
        END IF;
    END LOOP;
    FOR lease IN SELECT tenant_id,owner_user_id,id FROM tutorhub.lavie_voice_sessions
        WHERE status IN ('active','processing') AND expires_at <= now()
        ORDER BY expires_at,id LIMIT (p_limit - image_holds_settled) FOR UPDATE SKIP LOCKED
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
        ORDER BY retention_until,tenant_id,id LIMIT (p_limit - image_holds_settled - settled) FOR UPDATE SKIP LOCKED
    )
    DELETE FROM tutorhub.lavie_voice_sessions s USING expired e WHERE s.id = e.id;
    GET DIAGNOSTICS voice_removed = ROW_COUNT;
    WITH expired AS (
        SELECT t.id FROM tutorhub.lavie_threads t
        WHERE (t.retention_until <= now() OR t.hidden_at <= now() - interval '30 days')
          AND NOT EXISTS (SELECT FROM tutorhub.lavie_messages m
              WHERE m.tenant_id = t.tenant_id AND m.thread_id = t.id AND m.status = 'streaming' AND m.reserved_images_out > 0)
        ORDER BY retention_until, tenant_id, id LIMIT (p_limit - image_holds_settled - settled - voice_removed) FOR UPDATE SKIP LOCKED
    )
    DELETE FROM tutorhub.lavie_threads t USING expired e WHERE t.id = e.id;
    GET DIAGNOSTICS removed = ROW_COUNT;
    WITH expired AS (
        SELECT id FROM tutorhub.lavie_attachments
        WHERE retention_until <= now()
           OR (status = 'pending' AND upload_expires_at <= now())
           OR (status IN ('ready','expired','rejected') AND updated_at <= now() - interval '24 hours')
        ORDER BY retention_until, id LIMIT (p_limit - image_holds_settled - settled - voice_removed - removed) FOR UPDATE SKIP LOCKED
    )
    DELETE FROM tutorhub.lavie_attachments a USING expired e WHERE a.id = e.id;
    GET DIAGNOSTICS attachments_removed = ROW_COUNT;
    WITH expired AS (
        SELECT g.id FROM tutorhub.lavie_generated_images g
        WHERE (g.retention_until <= now() OR (g.status = 'pending' AND g.created_at <= now() - interval '24 hours'))
          AND NOT EXISTS (SELECT FROM tutorhub.lavie_messages m
              WHERE m.tenant_id = g.tenant_id AND m.id = g.message_id AND m.status = 'streaming' AND m.reserved_images_out > 0)
        ORDER BY retention_until, id LIMIT (p_limit - image_holds_settled - settled - voice_removed - removed - attachments_removed)
        FOR UPDATE SKIP LOCKED
    )
    DELETE FROM tutorhub.lavie_generated_images i USING expired e WHERE i.id = e.id;
    GET DIAGNOSTICS images_removed = ROW_COUNT;
    RETURN image_holds_settled + settled + voice_removed + removed + attachments_removed + images_removed;
END
$$;
REVOKE ALL ON FUNCTION tutorhub.purge_lavie_expired(integer) FROM PUBLIC;

COMMIT;
