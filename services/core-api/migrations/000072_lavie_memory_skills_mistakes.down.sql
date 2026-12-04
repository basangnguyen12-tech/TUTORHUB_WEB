BEGIN;

LOCK TABLE tutorhub.lavie_messages,tutorhub.lavie_memory_preferences,tutorhub.lavie_memories,
    tutorhub.lavie_action_proposals,tutorhub.lavie_mistakes IN ACCESS EXCLUSIVE MODE;
DO $$
BEGIN
    IF EXISTS (SELECT FROM tutorhub.lavie_memory_preferences)
        OR EXISTS (SELECT FROM tutorhub.lavie_memories)
        OR EXISTS (SELECT FROM tutorhub.lavie_action_proposals)
        OR EXISTS (SELECT FROM tutorhub.lavie_mistakes)
        OR EXISTS (SELECT FROM tutorhub.lavie_messages WHERE skill_executions IS NOT NULL OR follow_up_suggestions IS NOT NULL)
    THEN
        RAISE EXCEPTION 'Lavie learning or action data prevents rollback' USING ERRCODE='23001';
    END IF;
END
$$;

ALTER TABLE tutorhub.lavie_messages DROP COLUMN skill_executions, DROP COLUMN follow_up_suggestions;
DROP TABLE tutorhub.lavie_action_proposals,tutorhub.lavie_memories,tutorhub.lavie_mistakes,tutorhub.lavie_memory_preferences;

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
