BEGIN;

-- Refuse to roll back once any member holds a reaction: dropping the table
-- would silently erase shared reactions every participant has seen.
LOCK TABLE tutorhub.message_reactions, tutorhub.message_reaction_mutations
    IN SHARE ROW EXCLUSIVE MODE;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM tutorhub.message_reactions WHERE tap_count > 0) THEN
        RAISE EXCEPTION 'cannot roll back 000062_message_reactions: message reactions exist'
            USING ERRCODE = 'restrict_violation';
    END IF;
END
$$;

-- Reverse order of the forward migration; privileges disappear with the
-- dropped objects.
DROP FUNCTION tutorhub.prune_message_reaction_mutations(timestamptz, integer);

DROP INDEX tutorhub.message_reaction_mutations_retention_idx;
DROP INDEX tutorhub.message_reaction_mutations_rate_idx;
DROP TABLE tutorhub.message_reaction_mutations;

DROP INDEX tutorhub.message_reactions_list_idx;
DROP INDEX tutorhub.message_reactions_message_idx;
DROP TABLE tutorhub.message_reactions;

COMMIT;
