ALTER TABLE "elections" ADD COLUMN "status" varchar(12) DEFAULT 'draft' NOT NULL;--> statement-breakpoint
ALTER TABLE "elections" ADD COLUMN "opened_at" timestamp;--> statement-breakpoint
ALTER TABLE "elections" ADD COLUMN "closed_at" timestamp;--> statement-breakpoint
ALTER TABLE "nominations" ADD COLUMN "election_id" integer;--> statement-breakpoint
UPDATE "nominations" SET "election_id" = 1;--> statement-breakpoint
ALTER TABLE "nominations" ALTER COLUMN "election_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "voters" ADD COLUMN "roll_id" varchar(100);--> statement-breakpoint
ALTER TABLE "voters" ADD COLUMN "session_version" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "nominations" ADD CONSTRAINT "nominations_election_id_elections_id_fk" FOREIGN KEY ("election_id") REFERENCES "public"."elections"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "voters" ADD CONSTRAINT "voters_roll_id_unique" UNIQUE("roll_id");--> statement-breakpoint
UPDATE "elections"
SET "status" = 'closed', "opened_at" = (SELECT min("created_at") FROM "votes" WHERE "election_id" = 1), "closed_at" = now()
WHERE "id" = 1 AND EXISTS (SELECT 1 FROM "votes" WHERE "election_id" = 1);
