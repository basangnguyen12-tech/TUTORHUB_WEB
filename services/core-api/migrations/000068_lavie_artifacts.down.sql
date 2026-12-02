BEGIN;

LOCK TABLE tutorhub.lavie_artifacts, tutorhub.lavie_artifact_versions IN ACCESS EXCLUSIVE MODE;
DO $guard$
BEGIN
    IF EXISTS (SELECT FROM tutorhub.lavie_artifacts)
       OR EXISTS (SELECT FROM tutorhub.lavie_artifact_versions) THEN
        RAISE EXCEPTION 'Lavie artifact history would be lost' USING ERRCODE = 'restrict_violation';
    END IF;
END
$guard$;

DROP TABLE tutorhub.lavie_artifact_versions;
DROP TABLE tutorhub.lavie_artifacts;

COMMIT;
