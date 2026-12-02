BEGIN;

LOCK TABLE tutorhub.lavie_threads, tutorhub.lavie_messages, tutorhub.lavie_usage_daily,
    tutorhub.lavie_safety_events, tutorhub.tenant_feature_overrides, tutorhub.tenant_quota_overrides
    IN SHARE ROW EXCLUSIVE MODE;
DO $$
BEGIN
    IF EXISTS (SELECT FROM tutorhub.lavie_threads)
        OR EXISTS (SELECT FROM tutorhub.lavie_messages)
        OR EXISTS (SELECT FROM tutorhub.lavie_usage_daily)
        OR EXISTS (SELECT FROM tutorhub.lavie_safety_events)
        OR EXISTS (SELECT FROM tutorhub.tenant_feature_overrides
                   WHERE feature_key IN ('lavie_ai', 'lavie_student_full_solutions'))
        OR EXISTS (SELECT FROM tutorhub.tenant_quota_overrides
                   WHERE quota_key IN ('lavie_runs_per_member_per_day', 'lavie_deep_runs_per_member_per_day',
                                       'lavie_tokens_per_tenant_per_month')) THEN
        RAISE EXCEPTION 'cannot roll back 000066 while Lavie data or overrides exist'
            USING ERRCODE = 'restrict_violation';
    END IF;
END
$$;
DROP FUNCTION tutorhub.purge_lavie_expired(integer);
ALTER TABLE tutorhub.lavie_threads DROP CONSTRAINT lavie_threads_current_leaf_fk;
DROP TABLE tutorhub.lavie_safety_events, tutorhub.lavie_usage_daily, tutorhub.lavie_messages, tutorhub.lavie_threads;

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
            'classroom_files_tool', 'classroom_pdf_collaboration', 'chat_stickers'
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
            'code_storage_bytes_per_tenant'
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
    );

COMMIT;
