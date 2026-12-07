BEGIN;

-- Presence rows are ephemeral activity hints and share_presence choices; a
-- rollback refuses only while a member has opted out of sharing, because
-- dropping that choice would silently turn their activity status back on
-- once the table is recreated.
LOCK TABLE tutorhub.member_presence IN SHARE ROW EXCLUSIVE MODE;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM tutorhub.member_presence WHERE NOT share_presence) THEN
        RAISE EXCEPTION 'cannot roll back 000073_member_presence_and_conversation_ux: members opted out of sharing presence'
            USING ERRCODE = 'restrict_violation';
    END IF;
END
$$;

-- Privileges disappear with the dropped table.
DROP TABLE tutorhub.member_presence;

COMMIT;
