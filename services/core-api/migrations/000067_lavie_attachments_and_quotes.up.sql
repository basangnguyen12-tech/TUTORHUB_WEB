BEGIN;

CREATE TABLE tutorhub.lavie_attachments (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    owner_user_id uuid NOT NULL,
    thread_id uuid,
    message_id uuid,
    parent_attachment_id uuid,
    client_attachment_id uuid NOT NULL,
    kind text NOT NULL CHECK (kind IN ('image','pdf','pdf_page_image','document','spreadsheet','code','text')),
    display_name text NOT NULL CHECK (char_length(display_name) BETWEEN 1 AND 255),
    media_type text NOT NULL CHECK (char_length(media_type) BETWEEN 3 AND 127),
    size_bytes bigint NOT NULL CHECK (
        size_bytes BETWEEN 1 AND CASE WHEN kind = 'pdf' THEN 26214400 ELSE 10485760 END),
    expected_checksum_sha256 text NOT NULL CHECK (expected_checksum_sha256 ~ '^[0-9a-f]{64}$'),
    width_px integer CHECK (width_px BETWEEN 1 AND 4096),
    height_px integer CHECK (height_px BETWEEN 1 AND 4096),
    page_count integer CHECK (page_count BETWEEN 1 AND 50),
    page_number integer CHECK (page_number BETWEEN 1 AND 50),
    extracted_text text CHECK (octet_length(extracted_text) <= 204800),
    storage_backend text NOT NULL CHECK (storage_backend IN ('b2','inline_dev')),
    object_key text,
    storage_version_id text,
    inline_bytes bytea,
    status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','ready','attached','rejected','expired')),
    rejection_reason text,
    upload_expires_at timestamptz NOT NULL,
    retention_until timestamptz NOT NULL DEFAULT (now() + interval '30 days'),
    version bigint NOT NULL DEFAULT 1 CHECK (version >= 1),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (tenant_id, owner_user_id, id),
    UNIQUE (tenant_id, owner_user_id, client_attachment_id),
    FOREIGN KEY (tenant_id, owner_user_id) REFERENCES tutorhub.memberships (tenant_id, user_id),
    FOREIGN KEY (tenant_id, owner_user_id, thread_id) REFERENCES tutorhub.lavie_threads
        (tenant_id, owner_user_id, id) ON DELETE CASCADE,
    FOREIGN KEY (tenant_id, thread_id, message_id) REFERENCES tutorhub.lavie_messages
        (tenant_id, thread_id, id) ON DELETE CASCADE,
    FOREIGN KEY (tenant_id, owner_user_id, parent_attachment_id) REFERENCES tutorhub.lavie_attachments
        (tenant_id, owner_user_id, id) ON DELETE CASCADE,
    CHECK (parent_attachment_id <> id),
    CHECK ((kind = 'pdf_page_image') = (parent_attachment_id IS NOT NULL)
       AND (kind = 'pdf_page_image') = (page_number IS NOT NULL)),
    CHECK ((status = 'attached') = (thread_id IS NOT NULL)
       AND (status = 'attached') = (message_id IS NOT NULL)),
    CHECK ((storage_backend = 'b2' AND object_key IS NOT NULL AND inline_bytes IS NULL
            AND (status NOT IN ('ready','attached') OR storage_version_id IS NOT NULL))
        OR (storage_backend = 'inline_dev' AND object_key IS NULL AND storage_version_id IS NULL
            AND (status NOT IN ('ready','attached') OR inline_bytes IS NOT NULL)
            AND (inline_bytes IS NULL OR octet_length(inline_bytes) = size_bytes)
            AND (status NOT IN ('expired','rejected') OR inline_bytes IS NULL)))
);
CREATE INDEX lavie_attachments_message_idx ON tutorhub.lavie_attachments (tenant_id, thread_id, message_id);
CREATE INDEX lavie_attachments_owner_idx ON tutorhub.lavie_attachments (tenant_id, owner_user_id, status, created_at DESC);
CREATE INDEX lavie_attachments_parent_idx ON tutorhub.lavie_attachments (parent_attachment_id) WHERE parent_attachment_id IS NOT NULL;
CREATE INDEX lavie_attachments_retention_idx ON tutorhub.lavie_attachments (retention_until);
REVOKE ALL ON tutorhub.lavie_attachments FROM PUBLIC;

ALTER TABLE tutorhub.lavie_messages
    ADD COLUMN quoted_conversation_id uuid,
    ADD COLUMN quoted_message_id uuid,
    ADD COLUMN quoted_kind text CHECK (quoted_kind IN ('text','code')),
    ADD COLUMN quoted_excerpt text CHECK (octet_length(quoted_excerpt) <= 16384),
    ADD COLUMN images_in integer NOT NULL DEFAULT 0 CHECK (images_in >= 0),
    ADD CONSTRAINT lavie_messages_quote_complete CHECK (
        num_nonnulls(quoted_conversation_id, quoted_message_id, quoted_kind, quoted_excerpt) = 0 OR
        (role = 'user' AND num_nonnulls(quoted_conversation_id, quoted_message_id, quoted_kind, quoted_excerpt) = 4));
ALTER TABLE tutorhub.lavie_usage_daily ADD COLUMN images_in bigint NOT NULL DEFAULT 0 CHECK (images_in >= 0);

CREATE OR REPLACE FUNCTION tutorhub.purge_lavie_expired(p_limit integer)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, tutorhub AS $$
DECLARE
    removed integer;
    attachments_removed integer;
BEGIN
    IF p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 5000 THEN
        RAISE EXCEPTION 'invalid retention batch size' USING ERRCODE = 'invalid_parameter_value';
    END IF;
    WITH expired AS (
        SELECT id FROM tutorhub.lavie_threads
        WHERE retention_until <= now() OR hidden_at <= now() - interval '30 days'
        ORDER BY retention_until, tenant_id, id LIMIT p_limit FOR UPDATE SKIP LOCKED
    )
    DELETE FROM tutorhub.lavie_threads t USING expired e WHERE t.id = e.id;
    GET DIAGNOSTICS removed = ROW_COUNT;
    WITH expired AS (
        SELECT id FROM tutorhub.lavie_attachments
        WHERE retention_until <= now()
           OR (status = 'pending' AND upload_expires_at <= now())
           OR (status IN ('ready','expired','rejected') AND updated_at <= now() - interval '24 hours')
        ORDER BY retention_until, id LIMIT (p_limit - removed) FOR UPDATE SKIP LOCKED
    )
    DELETE FROM tutorhub.lavie_attachments a USING expired e WHERE a.id = e.id;
    GET DIAGNOSTICS attachments_removed = ROW_COUNT;
    RETURN removed + attachments_removed;
END
$$;
REVOKE ALL ON FUNCTION tutorhub.purge_lavie_expired(integer) FROM PUBLIC;

COMMIT;
