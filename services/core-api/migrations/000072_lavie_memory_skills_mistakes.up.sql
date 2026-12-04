BEGIN;

CREATE TABLE tutorhub.lavie_memory_preferences (
    tenant_id uuid NOT NULL,
    user_id uuid NOT NULL,
    enabled boolean NOT NULL DEFAULT false,
    version integer NOT NULL DEFAULT 1 CHECK (version > 0),
    updated_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (tenant_id,user_id),
    FOREIGN KEY (tenant_id,user_id) REFERENCES tutorhub.memberships(tenant_id,user_id)
);

CREATE TABLE tutorhub.lavie_memories (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    owner_user_id uuid NOT NULL,
    subject text NOT NULL CHECK (subject IN ('math','physics','chemistry','biology','literature','english','history','geography','informatics','general')),
    content text NOT NULL CHECK (char_length(content) BETWEEN 1 AND 280 AND content ~ '[^[:space:]]'),
    enabled boolean NOT NULL DEFAULT true,
    source_thread_id uuid,
    version integer NOT NULL DEFAULT 1 CHECK (version > 0),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    hidden_at timestamptz,
    retention_until timestamptz NOT NULL DEFAULT (now() + interval '365 days'),
    FOREIGN KEY (tenant_id,owner_user_id) REFERENCES tutorhub.memberships(tenant_id,user_id),
    FOREIGN KEY (tenant_id,owner_user_id,source_thread_id) REFERENCES tutorhub.lavie_threads(tenant_id,owner_user_id,id)
        ON DELETE SET NULL (source_thread_id)
);
CREATE INDEX lavie_memory_owner ON tutorhub.lavie_memories(tenant_id,owner_user_id,updated_at DESC,id) WHERE hidden_at IS NULL;
CREATE INDEX lavie_memory_source ON tutorhub.lavie_memories(tenant_id,owner_user_id,source_thread_id);
CREATE INDEX lavie_memory_expiry ON tutorhub.lavie_memories(retention_until,id);

CREATE TABLE tutorhub.lavie_action_proposals (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    owner_user_id uuid NOT NULL,
    thread_id uuid NOT NULL,
    message_id uuid NOT NULL,
    kind text NOT NULL CHECK (kind IN ('class_announcement','class_poll','class_session')),
    target_class_id uuid NOT NULL,
    payload jsonb NOT NULL CHECK (jsonb_typeof(payload)='object' AND octet_length(payload::text)<=8192),
    message_offset integer NOT NULL CHECK (message_offset>=0),
    status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','confirmed','dismissed')),
    result_resource_id uuid,
    decided_at timestamptz,
    version integer NOT NULL DEFAULT 1 CHECK (version > 0),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CHECK ((status='pending')=(decided_at IS NULL) AND (status='confirmed')=(result_resource_id IS NOT NULL)),
    UNIQUE (tenant_id,message_id,message_offset),
    FOREIGN KEY (tenant_id,owner_user_id,thread_id) REFERENCES tutorhub.lavie_threads(tenant_id,owner_user_id,id) ON DELETE CASCADE,
    FOREIGN KEY (tenant_id,thread_id,message_id) REFERENCES tutorhub.lavie_messages(tenant_id,thread_id,id) ON DELETE CASCADE,
    FOREIGN KEY (tenant_id,target_class_id) REFERENCES tutorhub.classes(tenant_id,id)
);
CREATE INDEX lavie_action_thread ON tutorhub.lavie_action_proposals(tenant_id,thread_id);

CREATE TABLE tutorhub.lavie_mistakes (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    owner_user_id uuid NOT NULL,
    source_thread_id uuid,
    source_message_id uuid,
    auto_captured boolean NOT NULL DEFAULT false,
    class_id uuid,
    subject text NOT NULL CHECK (subject IN ('math','physics','chemistry','biology','literature','english','history','geography','informatics','general')),
    topic text NOT NULL CHECK (char_length(topic) BETWEEN 1 AND 160 AND topic ~ '[^[:space:]]'),
    prompt_summary text NOT NULL CHECK (char_length(prompt_summary) BETWEEN 1 AND 600 AND prompt_summary ~ '[^[:space:]]'),
    mistake_summary text NOT NULL CHECK (char_length(mistake_summary) BETWEEN 1 AND 600 AND mistake_summary ~ '[^[:space:]]'),
    correction_hint text NOT NULL CHECK (char_length(correction_hint) BETWEEN 1 AND 600 AND correction_hint ~ '[^[:space:]]'),
    mastery_level smallint NOT NULL DEFAULT 0 CHECK (mastery_level BETWEEN 0 AND 3),
    review_count integer NOT NULL DEFAULT 0 CHECK (review_count>=0),
    last_reviewed_at timestamptz,
    next_review_at timestamptz NOT NULL DEFAULT (now() + interval '1 day'),
    archived_at timestamptz,
    version integer NOT NULL DEFAULT 1 CHECK (version > 0),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CHECK ((source_message_id IS NULL)=(source_thread_id IS NULL)),
    FOREIGN KEY (tenant_id,source_thread_id,source_message_id) REFERENCES tutorhub.lavie_messages(tenant_id,thread_id,id)
        ON DELETE SET NULL (source_thread_id,source_message_id),
    FOREIGN KEY (tenant_id,class_id) REFERENCES tutorhub.classes(tenant_id,id) ON DELETE SET NULL (class_id),
    hidden_at timestamptz,
    retention_until timestamptz NOT NULL DEFAULT (now() + interval '365 days'),
    FOREIGN KEY (tenant_id,owner_user_id) REFERENCES tutorhub.memberships(tenant_id,user_id),
    FOREIGN KEY (tenant_id,owner_user_id,source_thread_id) REFERENCES tutorhub.lavie_threads(tenant_id,owner_user_id,id)
        DEFERRABLE INITIALLY DEFERRED
);
CREATE UNIQUE INDEX lavie_mistake_topic ON tutorhub.lavie_mistakes(tenant_id,source_message_id,topic);
CREATE INDEX lavie_mistake_due ON tutorhub.lavie_mistakes(tenant_id,owner_user_id,next_review_at,id) WHERE hidden_at IS NULL;
CREATE INDEX lavie_mistake_source ON tutorhub.lavie_mistakes(tenant_id,owner_user_id,source_thread_id);
CREATE INDEX lavie_mistake_expiry ON tutorhub.lavie_mistakes(retention_until,id);

ALTER TABLE tutorhub.lavie_messages
    ADD COLUMN skill_executions jsonb CHECK (jsonb_typeof(skill_executions)='array'
        AND jsonb_array_length(skill_executions)<=4 AND octet_length(skill_executions::text)<=4096),
    ADD COLUMN follow_up_suggestions jsonb CHECK (jsonb_typeof(follow_up_suggestions)='array'
        AND jsonb_array_length(follow_up_suggestions)<=3 AND octet_length(follow_up_suggestions::text)<=4096);

REVOKE ALL ON tutorhub.lavie_memory_preferences,tutorhub.lavie_memories,
    tutorhub.lavie_action_proposals,tutorhub.lavie_mistakes FROM PUBLIC;

CREATE OR REPLACE FUNCTION tutorhub.purge_lavie_expired(p_limit integer)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, tutorhub AS $$
DECLARE
    removed integer;
    attachments_removed integer;
    images_removed integer;
    settled integer := 0;
    image_holds_settled integer := 0;
    voice_removed integer;
    learning_removed integer;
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
    removed := image_holds_settled + settled + voice_removed + removed + attachments_removed + images_removed;
    WITH expired AS (
        SELECT id FROM tutorhub.lavie_memories
        WHERE retention_until <= now()
        ORDER BY retention_until,id LIMIT (p_limit - removed) FOR UPDATE SKIP LOCKED
    )
    DELETE FROM tutorhub.lavie_memories i USING expired e WHERE i.id=e.id;
    GET DIAGNOSTICS learning_removed = ROW_COUNT;
    removed := removed + learning_removed;
    WITH expired AS (
        SELECT id FROM tutorhub.lavie_mistakes
        WHERE retention_until <= now()
        ORDER BY retention_until,id LIMIT (p_limit - removed) FOR UPDATE SKIP LOCKED
    )
    DELETE FROM tutorhub.lavie_mistakes i USING expired e WHERE i.id=e.id;
    GET DIAGNOSTICS learning_removed = ROW_COUNT;
    removed := removed + learning_removed;
    RETURN removed;
END
$$;
REVOKE ALL ON FUNCTION tutorhub.purge_lavie_expired(integer) FROM PUBLIC;

COMMIT;
