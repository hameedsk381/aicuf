ALTER TABLE "elections" ADD COLUMN "nominations_start_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "elections" ADD COLUMN "nominations_end_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "elections" ADD COLUMN "voting_start_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "elections" ADD COLUMN "voting_end_at" timestamp with time zone;
--> statement-breakpoint
UPDATE "elections"
SET "nominations_start_at" = TIMESTAMPTZ '2026-12-12 00:00:00+05:30',
    "nominations_end_at" = TIMESTAMPTZ '2026-12-16 00:00:00+05:30',
    "voting_start_at" = TIMESTAMPTZ '2026-12-18 09:00:00+05:30',
    "voting_end_at" = TIMESTAMPTZ '2026-12-18 18:00:00+05:30'
WHERE "name" = 'APTSAICUF Leadership Election 2026'
  AND "id" = (SELECT max("id") FROM "elections")
  AND "status" IN ('draft', 'open');
