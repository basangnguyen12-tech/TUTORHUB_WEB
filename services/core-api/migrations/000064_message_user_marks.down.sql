BEGIN;

-- Refuse to roll back once a viewer starred or hid a message: dropping the
-- table would silently bring back messages members deleted for themselves
-- and erase their bookmarks on every device.
LOCK TABLE tutorhub.message_user_marks IN SHARE ROW EXCLUSIVE MODE;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM tutorhub.message_user_marks WHERE starred OR hidden) THEN
        RAISE EXCEPTION 'cannot roll back 000064_message_user_marks: personal message marks exist'
            USING ERRCODE = 'restrict_violation';
    END IF;
END
$$;

-- Privileges disappear with the dropped table and its indexes.
DROP TABLE tutorhub.message_user_marks;

COMMIT;
