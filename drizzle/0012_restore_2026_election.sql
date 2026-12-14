-- Custom SQL migration file, put your code below! --
-- Restore the scheduled election after a confirmed site reset emptied the election table.
SELECT pg_advisory_xact_lock(77149201);
--> statement-breakpoint
INSERT INTO "elections" ("name")
SELECT 'APTSAICUF Leadership Election 2026'
WHERE EXISTS (SELECT 1 FROM "site_reset_receipts")
  AND NOT EXISTS (SELECT 1 FROM "elections");
--> statement-breakpoint
UPDATE "elections"
SET "nominations_start_at" = TIMESTAMPTZ '2026-12-12 00:00:00+05:30',
    "nominations_end_at" = TIMESTAMPTZ '2026-12-16 00:00:00+05:30',
    "voting_start_at" = TIMESTAMPTZ '2026-12-18 09:00:00+05:30',
    "voting_end_at" = TIMESTAMPTZ '2026-12-18 18:00:00+05:30'
WHERE "name" = 'APTSAICUF Leadership Election 2026'
  AND "id" = (SELECT max("id") FROM "elections")
  AND "status" = 'draft'
  AND "nominations_start_at" IS NULL AND "nominations_end_at" IS NULL
  AND "voting_start_at" IS NULL AND "voting_end_at" IS NULL;
