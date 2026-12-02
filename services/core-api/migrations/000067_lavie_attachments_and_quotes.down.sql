BEGIN;

LOCK TABLE tutorhub.lavie_attachments, tutorhub.lavie_messages, tutorhub.lavie_usage_daily IN ACCESS EXCLUSIVE MODE;
DO $guard$
BEGIN
    IF EXISTS (SELECT FROM tutorhub.lavie_attachments)
        OR EXISTS (SELECT FROM tutorhub.lavie_messages WHERE quoted_message_id IS NOT NULL OR images_in > 0)
        OR EXISTS (SELECT FROM tutorhub.lavie_usage_daily WHERE images_in > 0) THEN
        RAISE EXCEPTION 'Lavie attachments, quote snapshots or image usage would be lost'
            USING ERRCODE = 'restrict_violation';
    END IF;
END
$guard$;

DROP TABLE tutorhub.lavie_attachments;
ALTER TABLE tutorhub.lavie_usage_daily DROP COLUMN images_in;
ALTER TABLE tutorhub.lavie_messages DROP CONSTRAINT lavie_messages_quote_complete,
    DROP COLUMN quoted_conversation_id, DROP COLUMN quoted_message_id, DROP COLUMN quoted_kind,
    DROP COLUMN quoted_excerpt, DROP COLUMN images_in;

CREATE OR REPLACE FUNCTION tutorhub.purge_lavie_expired(p_limit integer)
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
