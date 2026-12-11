ALTER TABLE "votes" DROP CONSTRAINT "votes_voter_id_voters_id_fk";
--> statement-breakpoint
ALTER TABLE "votes" DROP COLUMN "voter_id";--> statement-breakpoint
ALTER TABLE "votes" DROP COLUMN "created_at";