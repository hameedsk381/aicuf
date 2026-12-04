CREATE TABLE "elections" (
  "id" serial PRIMARY KEY,
  "name" varchar(200) NOT NULL,
  "created_at" timestamp NOT NULL DEFAULT now()
);
--> statement-breakpoint
INSERT INTO "elections" ("name") VALUES ('APTSAICUF Election');
--> statement-breakpoint
ALTER TABLE "votes" ADD COLUMN "election_id" integer CONSTRAINT "votes_election_id_elections_id_fk" REFERENCES "elections" ("id");
--> statement-breakpoint
UPDATE "votes" SET "election_id" = 1;
--> statement-breakpoint
ALTER TABLE "votes" ALTER COLUMN "election_id" SET NOT NULL;
--> statement-breakpoint
CREATE TABLE "ballots" (
  "election_id" integer NOT NULL CONSTRAINT "ballots_election_id_elections_id_fk" REFERENCES "elections" ("id"),
  "voter_id" integer NOT NULL CONSTRAINT "ballots_voter_id_voters_id_fk" REFERENCES "voters" ("id"),
  "submitted_at" timestamp NOT NULL DEFAULT now(),
  CONSTRAINT "ballots_election_id_voter_id_pk" PRIMARY KEY ("election_id", "voter_id")
);
--> statement-breakpoint
INSERT INTO "ballots" ("election_id", "voter_id", "submitted_at")
SELECT "election_id", "voter_id", min("created_at")
FROM "votes" WHERE "voter_id" IS NOT NULL GROUP BY "election_id", "voter_id";
--> statement-breakpoint
CREATE TABLE "site_content" (
  "id" serial PRIMARY KEY,
  "kind" varchar(10) NOT NULL,
  "slug" varchar(120) NOT NULL CONSTRAINT "site_content_slug_unique" UNIQUE,
  "title" varchar(200) NOT NULL,
  "summary" text NOT NULL,
  "body" text NOT NULL DEFAULT '',
  "date" date NOT NULL,
  "category" varchar(100) NOT NULL,
  "location" varchar(200),
  "fee" varchar(100),
  "deadline" varchar(100),
  "author" varchar(150),
  "image" text,
  "status" varchar(12) NOT NULL DEFAULT 'draft',
  "updated_at" timestamp NOT NULL DEFAULT now()
);
--> statement-breakpoint
INSERT INTO "site_content" ("kind", "slug", "title", "summary", "date", "category", "location", "fee", "deadline", "author", "image", "status") VALUES
  ('event', 'national-leadership-camp', 'National Leadership Camp', 'A week-long residential camp focusing on leadership development and social analysis.', '2025-06-15', 'camp', 'Chennai', '₹2,000', 'May 30, 2025', NULL, NULL, 'published'),
  ('event', 'interfaith-dialogue', 'Interfaith Dialogue', 'A panel discussion on the role of faith in promoting social harmony and peace.', '2025-07-08', 'dialogue', 'Mumbai', 'Free', 'July 5, 2025', NULL, NULL, 'published'),
  ('event', 'regional-conference', 'Regional Conference', 'A three-day conference on ''Youth for Climate Justice'' with workshops and action planning.', '2025-08-12', 'conference', 'Bangalore', '₹1,500', 'August 1, 2025', NULL, NULL, 'published'),
  ('event', 'anti-drug-awareness-campaign', 'Anti-Drug Awareness Campaign', 'A two-day campaign on drug awareness and prevention featuring workshops and testimonials.', '2025-09-25', 'campaign', 'Hyderabad', '₹500', 'September 15, 2025', NULL, NULL, 'published'),
  ('event', 'vasudhaiva-cultural-festival', 'VASUDHAIVA Cultural Festival', 'A celebration of cultural diversity and talent showcasing performances by APTSAICUF members.', '2026-01-29', 'cultural', 'Hyderabad', NULL, NULL, NULL, NULL, 'published'),
  ('news', 'centennial-celebration', 'APTSAICUF Celebrates 100 Years of Student Activism', 'As we mark our centennial year, we reflect on a century of empowering students to be agents of social change through faith, justice, and leadership.', '2024-10-10', 'Celebration', NULL, NULL, NULL, 'APTSAICUF Team', 'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/aicuf1-owoq2CuFOpRHrTCHMmVcaJl9tmK08g.jpeg', 'published'),
  ('news', 'drug-awareness-campaign', 'Successful Drug Awareness Campaign Reaches 500+ Students', 'Our #DRUGFREE365 campaign made a significant impact, educating students across multiple campuses about substance abuse prevention.', '2024-09-25', 'Social Initiative', NULL, NULL, NULL, 'Campaign Team', 'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/WhatsApp%20Image%202025-05-18%20at%204.58.1-laM6KEOcXevAzwId6tbkOQDE3y0KMn.jpeg', 'published'),
  ('news', 'vasudhaiva-2025', 'VASUDHAIVA 2025: Cultural Festival Showcases Student Talent', 'The annual cultural festival brought together students from across the region to celebrate diversity through music, dance, and drama.', '2025-01-29', 'Events', NULL, NULL, NULL, 'Cultural Committee', 'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/WhatsApp%20Image%202025-05-18%20at%204.58.08%20PM-jEtMoapURWvv8VFzvHmhIQkMrXDzcH.jpeg', 'published'),
  ('news', 'leadership-training-2024', 'Leadership Training Program Graduates 150 Student Leaders', 'Our annual leadership development program equipped students with critical skills in social analysis, community organizing, and advocacy.', '2024-06-20', 'Training', NULL, NULL, NULL, 'Leadership Team', 'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/WhatsApp%20Image%202025-05-18%20at%204.58-o2eNrP3v7W6Se9JYGuWfNdpch3HQbg.jpeg', 'published'),
  ('news', 'flood-relief-2024', 'Flood Relief Efforts: APTSAICUF Members Serve Affected Communities', 'Our members mobilized quickly to provide relief supplies and support to communities affected by recent flooding in the region.', '2024-08-15', 'Social Service', NULL, NULL, NULL, 'Service Team', 'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/aicuf5-bkf0Kxo0FK4XG4BNigyOZ3l0EinUE2.jpeg', 'published'),
  ('news', 'new-chapter-josephs', 'New Chapter Established at St. Joseph''s College', 'We''re excited to welcome our newest chapter, expanding APTSAICUF''s reach and impact to more students across the region.', '2024-07-12', 'Announcements', NULL, NULL, NULL, 'Expansion Team', 'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/WhatsApp%20Image%202024-05-18%20at%204.58.08%20PM-igdHve2uOiZdR0qGHkZVQ5QU2irlwr.jpeg', 'published');
