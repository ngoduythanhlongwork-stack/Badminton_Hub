-- Reports can no longer point at a payment (D-33). A case that already does is
-- a record someone must decide on, so it stops the migration.
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM moderation.cases WHERE subject_type = 'PAYMENT') THEN
        RAISE EXCEPTION 'moderation still has cases about payments: export them and get a retention decision (D-24, D-33) before migrating';
    END IF;
END $$;
ALTER TABLE moderation.cases DROP CONSTRAINT cases_subject_type_check;
ALTER TABLE moderation.cases ADD CONSTRAINT cases_subject_type_check
    CHECK(subject_type IN('USER','MATCH','MESSAGE','ATTENDANCE','REVIEW'));
