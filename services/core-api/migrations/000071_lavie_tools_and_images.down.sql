BEGIN;

LOCK TABLE tutorhub.tenant_feature_overrides, tutorhub.tenant_quota_overrides,
    tutorhub.lavie_usage_daily, tutorhub.lavie_messages,
    tutorhub.lavie_generated_images, tutorhub.lavie_tool_executions IN ACCESS EXCLUSIVE MODE;
DO $$
BEGIN
    IF EXISTS (SELECT FROM tutorhub.tenant_feature_overrides WHERE feature_key = 'lavie_image_generation')
        OR EXISTS (SELECT FROM tutorhub.tenant_quota_overrides WHERE quota_key = 'lavie_images_per_member_per_day')
        OR EXISTS (SELECT FROM tutorhub.lavie_usage_daily WHERE images_out > 0 OR reserved_images_out > 0)
        OR EXISTS (SELECT FROM tutorhub.lavie_messages WHERE images_out > 0 OR reserved_images_out > 0 OR tool_calls_count > 0)
        OR EXISTS (SELECT FROM tutorhub.lavie_generated_images)
        OR EXISTS (SELECT FROM tutorhub.lavie_tool_executions)
    THEN
        RAISE EXCEPTION USING ERRCODE = '23001', MESSAGE = 'Lavie tool or image data prevents downgrade';
    END IF;
END
$$;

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

DROP FUNCTION tutorhub.interrupt_stale_lavie_message(uuid,uuid,uuid,uuid);
DROP TABLE tutorhub.lavie_tool_executions, tutorhub.lavie_generated_images;
ALTER TABLE tutorhub.lavie_messages DROP COLUMN images_out, DROP COLUMN reserved_images_out, DROP COLUMN tool_calls_count;
ALTER TABLE tutorhub.lavie_usage_daily DROP COLUMN images_out, DROP COLUMN reserved_images_out;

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

COMMIT;
