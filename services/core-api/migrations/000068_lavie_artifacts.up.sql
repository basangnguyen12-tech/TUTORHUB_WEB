BEGIN;

CREATE TABLE tutorhub.lavie_artifacts (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    owner_user_id uuid NOT NULL,
    thread_id uuid NOT NULL,
    artifact_key text NOT NULL CHECK (artifact_key ~ '^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$'),
    artifact_type text NOT NULL CHECK (artifact_type IN ('html','react','svg','mermaid','markdown','code','quiz')),
    title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120 AND title !~ '[[:cntrl:]]'),
    language text CHECK (language ~ '^[a-z0-9_+.#-]{1,32}$'),
    latest_version integer NOT NULL DEFAULT 1 CHECK (latest_version >= 1),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CHECK (artifact_type <> 'code' OR language IS NOT NULL),
    UNIQUE (tenant_id, thread_id, id),
    UNIQUE (tenant_id, thread_id, artifact_key),
    FOREIGN KEY (tenant_id, owner_user_id, thread_id)
        REFERENCES tutorhub.lavie_threads (tenant_id, owner_user_id, id) ON DELETE CASCADE
);

CREATE TABLE tutorhub.lavie_artifact_versions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id uuid NOT NULL,
    owner_user_id uuid NOT NULL,
    thread_id uuid NOT NULL,
    artifact_id uuid NOT NULL,
    message_id uuid NOT NULL,
    message_offset integer CHECK (message_offset BETWEEN 0 AND 65535),
    version integer NOT NULL CHECK (version >= 1),
    artifact_type text NOT NULL CHECK (artifact_type IN ('html','react','svg','mermaid','markdown','code','quiz')),
    title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120 AND title !~ '[[:cntrl:]]'),
    language text CHECK (language ~ '^[a-z0-9_+.#-]{1,32}$'),
    content text NOT NULL CHECK (octet_length(content) <= 262144),
    content_bytes integer NOT NULL CHECK (content_bytes = octet_length(content)),
    sha256 text NOT NULL CHECK (sha256 ~ '^[0-9a-f]{64}$'),
    valid boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now(),
    CHECK (artifact_type <> 'code' OR language IS NOT NULL),
    UNIQUE (artifact_id, version),
    FOREIGN KEY (tenant_id, thread_id, artifact_id)
        REFERENCES tutorhub.lavie_artifacts (tenant_id, thread_id, id) ON DELETE CASCADE,
    FOREIGN KEY (tenant_id, thread_id, message_id)
        REFERENCES tutorhub.lavie_messages (tenant_id, thread_id, id) ON DELETE CASCADE,
    FOREIGN KEY (tenant_id, owner_user_id, thread_id)
        REFERENCES tutorhub.lavie_threads (tenant_id, owner_user_id, id) ON DELETE CASCADE
);

CREATE INDEX lavie_artifact_versions_message_idx ON tutorhub.lavie_artifact_versions
    (tenant_id, thread_id, message_id, created_at, id);
CREATE INDEX lavie_artifact_versions_history_idx ON tutorhub.lavie_artifact_versions
    (tenant_id, thread_id, artifact_id, version DESC);
REVOKE ALL ON tutorhub.lavie_artifacts, tutorhub.lavie_artifact_versions FROM PUBLIC;

COMMIT;
