BEGIN;

-- Refuse to roll back once a server poll or an active shared pin exists:
-- dropping the tables would silently erase polls, votes and pins every
-- participant has seen (and leave poll messages as empty cards).
LOCK TABLE
    tutorhub.message_embeds,
    tutorhub.message_polls,
    tutorhub.message_poll_options,
    tutorhub.message_poll_votes,
    tutorhub.message_pins
IN SHARE ROW EXCLUSIVE MODE;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM tutorhub.message_embeds WHERE kind = 'poll') THEN
        RAISE EXCEPTION 'cannot roll back 000063_message_polls_and_pins: poll message embeds exist'
            USING ERRCODE = 'restrict_violation';
    END IF;
    IF EXISTS (SELECT 1 FROM tutorhub.message_pins WHERE state = 'pinned') THEN
        RAISE EXCEPTION 'cannot roll back 000063_message_polls_and_pins: pinned messages exist'
            USING ERRCODE = 'restrict_violation';
    END IF;
END
$$;

-- Reverse order of the forward migration; privileges disappear with the
-- dropped objects.
DROP INDEX tutorhub.message_pins_active_idx;
DROP TABLE tutorhub.message_pins;

DROP INDEX tutorhub.message_poll_votes_list_idx;
DROP TABLE tutorhub.message_poll_votes;

DROP TABLE tutorhub.message_poll_options;

DROP INDEX tutorhub.message_polls_conversation_idx;
DROP TABLE tutorhub.message_polls;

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
    );

COMMIT;
