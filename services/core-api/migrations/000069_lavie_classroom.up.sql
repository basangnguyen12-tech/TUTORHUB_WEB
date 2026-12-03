BEGIN;

ALTER TABLE tutorhub.lavie_threads ADD COLUMN class_id uuid,
    ADD FOREIGN KEY (tenant_id, class_id) REFERENCES tutorhub.classes (tenant_id, id);
CREATE INDEX lavie_threads_class_idx ON tutorhub.lavie_threads
    (tenant_id, class_id, owner_user_id, hidden_at, last_message_at DESC) WHERE class_id IS NOT NULL;

CREATE TABLE tutorhub.lavie_class_policies (
    tenant_id uuid NOT NULL,
    class_id uuid NOT NULL,
    allow_full_solutions boolean NOT NULL DEFAULT true,
    exam_lock_mode text NOT NULL DEFAULT 'off' CHECK (exam_lock_mode IN ('off', 'hints_only', 'locked')),
    exam_lock_until timestamptz,
    custom_instructions text NOT NULL DEFAULT '' CHECK (octet_length(custom_instructions) <= 2048 AND translate(custom_instructions, E'\n\r\t', '') !~ '[[:cntrl:]]'),
    version bigint NOT NULL DEFAULT 1 CHECK (version >= 1),
    updated_by_user_id uuid NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (tenant_id, class_id),
    FOREIGN KEY (tenant_id, class_id) REFERENCES tutorhub.classes (tenant_id,id) ON DELETE CASCADE,
    FOREIGN KEY (tenant_id, updated_by_user_id) REFERENCES tutorhub.memberships (tenant_id,user_id),
    CHECK ((exam_lock_mode = 'off') = (exam_lock_until IS NULL))
);

CREATE TABLE tutorhub.lavie_class_document_pages (
    tenant_id uuid NOT NULL,
    class_id uuid NOT NULL,
    file_id uuid NOT NULL,
    page_number integer NOT NULL CHECK (page_number BETWEEN 1 AND 300),
    storage_version_id text NOT NULL CHECK (length(btrim(storage_version_id)) BETWEEN 1 AND 512),
    content text NOT NULL CHECK (octet_length(content) <= 16384 AND translate(content, E'\n\r\t', '') !~ '[[:cntrl:]]'),
    indexed_by_user_id uuid NOT NULL,
    updated_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (tenant_id, class_id, file_id, page_number),
    FOREIGN KEY (tenant_id, class_id) REFERENCES tutorhub.classes (tenant_id,id) ON DELETE CASCADE,
    FOREIGN KEY (tenant_id, file_id) REFERENCES tutorhub.content_files (tenant_id,id) ON DELETE CASCADE,
    FOREIGN KEY (tenant_id, indexed_by_user_id) REFERENCES tutorhub.memberships (tenant_id,user_id)
);

CREATE TABLE tutorhub.lavie_message_citations (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    owner_user_id uuid NOT NULL,
    thread_id uuid NOT NULL,
    message_id uuid NOT NULL,
    class_id uuid NOT NULL,
    file_id uuid NOT NULL,
    page_number integer NOT NULL CHECK (page_number BETWEEN 1 AND 300),
    message_offset integer CHECK (message_offset BETWEEN 0 AND 65535),
    created_at timestamptz NOT NULL DEFAULT now(),
    FOREIGN KEY (tenant_id, thread_id, message_id) REFERENCES tutorhub.lavie_messages (tenant_id,thread_id,id) ON DELETE CASCADE,
    FOREIGN KEY (tenant_id, owner_user_id, thread_id) REFERENCES tutorhub.lavie_threads (tenant_id,owner_user_id,id) ON DELETE CASCADE,
    FOREIGN KEY (tenant_id, class_id) REFERENCES tutorhub.classes (tenant_id,id),
    FOREIGN KEY (tenant_id, file_id) REFERENCES tutorhub.content_files (tenant_id,id)
);
CREATE INDEX lavie_message_citations_message_idx ON tutorhub.lavie_message_citations
    (tenant_id, thread_id, message_id, message_offset);

CREATE TABLE tutorhub.lavie_message_shares (
    tenant_id uuid NOT NULL,
    conversation_id uuid NOT NULL,
    message_id uuid NOT NULL,
    shared_by_user_id uuid NOT NULL,
    class_id uuid,
    share_kind text NOT NULL CHECK (share_kind IN ('turn', 'artifact')),
    title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 160 AND title !~ '[[:cntrl:]]'),
    student_note text NOT NULL DEFAULT '' CHECK (octet_length(student_note) <= 2048 AND translate(student_note, E'\n\r\t', '') !~ '[[:cntrl:]]'),
    mode text CHECK (mode IN ('tutor','solve','deep')),
    question_text text CHECK (octet_length(question_text) <= 16384),
    answer_text text CHECK (octet_length(answer_text) <= 65536),
    artifact_key text CHECK (artifact_key ~ '^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$'),
    artifact_type text CHECK (artifact_type IN ('html','react','svg','mermaid','markdown','code','quiz')),
    artifact_language text CHECK (artifact_language ~ '^[a-z0-9_+.#-]{1,32}$'),
    artifact_version integer CHECK (artifact_version >= 1),
    artifact_content text CHECK (octet_length(artifact_content) <= 262144),
    artifact_sha256 text CHECK (artifact_sha256 ~ '^[0-9a-f]{64}$'),
    PRIMARY KEY (tenant_id, conversation_id, message_id),
    FOREIGN KEY (tenant_id, conversation_id, message_id) REFERENCES tutorhub.messages (tenant_id,conversation_id,id) ON DELETE CASCADE,
    FOREIGN KEY (tenant_id, shared_by_user_id) REFERENCES tutorhub.memberships (tenant_id,user_id),
    FOREIGN KEY (tenant_id, class_id) REFERENCES tutorhub.classes (tenant_id,id),
    CHECK ((share_kind = 'turn' AND mode IS NOT NULL AND question_text IS NOT NULL AND answer_text IS NOT NULL
            AND num_nonnulls(artifact_key,artifact_type,artifact_language,artifact_version,artifact_content,artifact_sha256) = 0)
        OR (share_kind = 'artifact' AND num_nonnulls(mode,question_text,answer_text) = 0
            AND artifact_key IS NOT NULL AND artifact_type IS NOT NULL AND artifact_version IS NOT NULL
            AND (artifact_type <> 'code' OR artifact_language IS NOT NULL)
            AND artifact_content IS NOT NULL AND artifact_sha256 IS NOT NULL))
);

REVOKE ALL ON tutorhub.lavie_class_policies, tutorhub.lavie_class_document_pages,
    tutorhub.lavie_message_citations, tutorhub.lavie_message_shares FROM PUBLIC;

ALTER TABLE tutorhub.message_embeds
    DROP CONSTRAINT message_embeds_kind_valid;

ALTER TABLE tutorhub.message_embeds
    ADD CONSTRAINT message_embeds_kind_valid CHECK (
        (
            kind = 'contact_card'
            AND target_user_id IS NOT NULL
            AND media_space_id IS NULL
            AND sticker_id IS NULL
        )
        OR (
            kind = 'instant_class'
            AND media_space_id IS NOT NULL
            AND target_user_id IS NULL
            AND sticker_id IS NULL
        )
        OR (
            kind = 'sticker'
            AND sticker_id IS NOT NULL
            AND target_user_id IS NULL
            AND media_space_id IS NULL
        )
        OR (
            kind IN ('poll', 'lavie_share')
            AND target_user_id IS NULL
            AND media_space_id IS NULL
            AND sticker_id IS NULL
        )
    );

COMMIT;
