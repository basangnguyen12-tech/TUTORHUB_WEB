BEGIN;

-- Nicknames are labels members chose for their direct conversations; a
-- rollback refuses while any is still set, because dropping the table would
-- silently erase them.
LOCK TABLE tutorhub.conversation_nicknames IN SHARE ROW EXCLUSIVE MODE;

DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM tutorhub.conversation_nicknames WHERE nickname IS NOT NULL
    ) THEN
        RAISE EXCEPTION 'cannot roll back 000074_conversation_nicknames: members still have nicknames set'
            USING ERRCODE = 'restrict_violation';
    END IF;
END
$$;

-- Privileges disappear with the dropped table.
DROP TABLE tutorhub.conversation_nicknames;

COMMIT;
