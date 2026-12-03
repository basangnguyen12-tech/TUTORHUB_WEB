BEGIN;

LOCK TABLE tutorhub.lavie_threads, tutorhub.message_embeds, tutorhub.lavie_class_policies,
    tutorhub.lavie_class_document_pages, tutorhub.lavie_message_citations,
    tutorhub.lavie_message_shares IN ACCESS EXCLUSIVE MODE;

DO $guard$
BEGIN
    IF EXISTS (SELECT FROM tutorhub.lavie_threads WHERE class_id IS NOT NULL)
        OR EXISTS (SELECT FROM tutorhub.message_embeds WHERE kind = 'lavie_share')
        OR EXISTS (SELECT FROM tutorhub.lavie_class_policies)
        OR EXISTS (SELECT FROM tutorhub.lavie_class_document_pages)
        OR EXISTS (SELECT FROM tutorhub.lavie_message_citations)
        OR EXISTS (SELECT FROM tutorhub.lavie_message_shares) THEN
        RAISE EXCEPTION USING ERRCODE = '23001', MESSAGE = 'Lavie classroom data prevents downgrade';
    END IF;
END
$guard$;

DROP TABLE tutorhub.lavie_message_shares, tutorhub.lavie_message_citations,
    tutorhub.lavie_class_document_pages, tutorhub.lavie_class_policies;
ALTER TABLE tutorhub.lavie_threads DROP COLUMN class_id;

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
            kind = 'poll'
            AND target_user_id IS NULL
            AND media_space_id IS NULL
            AND sticker_id IS NULL
        )
    );

COMMIT;
