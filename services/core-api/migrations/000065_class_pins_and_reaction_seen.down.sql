BEGIN;

-- Refuse to roll back once a class allowed member pins or a viewer
-- acknowledged reactions: dropping the tables would silently revoke pinning
-- authority members rely on and bring back every reaction indicator a
-- viewer already cleared on all devices.
LOCK TABLE tutorhub.class_conversation_settings, tutorhub.conversation_reaction_reads
    IN SHARE ROW EXCLUSIVE MODE;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM tutorhub.class_conversation_settings WHERE allow_member_pins) THEN
        RAISE EXCEPTION 'cannot roll back 000065_class_pins_and_reaction_seen: classes allow member pins'
            USING ERRCODE = 'restrict_violation';
    END IF;
    IF EXISTS (SELECT 1 FROM tutorhub.conversation_reaction_reads) THEN
        RAISE EXCEPTION 'cannot roll back 000065_class_pins_and_reaction_seen: reaction read markers exist'
            USING ERRCODE = 'restrict_violation';
    END IF;
END
$$;

-- Reverse order; privileges disappear with the dropped tables.
DROP INDEX tutorhub.message_reactions_tapped_idx;
DROP INDEX tutorhub.messages_author_active_idx;
DROP TABLE tutorhub.conversation_reaction_reads;
DROP TABLE tutorhub.class_conversation_settings;

COMMIT;
