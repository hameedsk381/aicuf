-- The original draft is already collecting 2026 nominations. Preserve its ID.
UPDATE "elections" AS election
SET "name" = 'APTSAICUF Leadership Election 2026'
WHERE election."id" = 1
  AND election."name" = 'APTSAICUF Election'
  AND election."status" = 'draft'
  AND NOT EXISTS (SELECT 1 FROM "elections" WHERE "id" > election."id")
  AND NOT EXISTS (SELECT 1 FROM "ballots" WHERE "election_id" = election."id")
  AND NOT EXISTS (SELECT 1 FROM "votes" WHERE "election_id" = election."id")
  AND EXISTS (SELECT 1 FROM "nominations" WHERE "election_id" = election."id")
  AND NOT EXISTS (
    SELECT 1 FROM "nominations"
    WHERE "election_id" = election."id"
      AND ("created_at" < TIMESTAMP '2026-01-01' OR "created_at" >= TIMESTAMP '2027-01-01')
  );
