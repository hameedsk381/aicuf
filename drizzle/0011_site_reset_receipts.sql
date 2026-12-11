CREATE TABLE "site_reset_receipts" (
	"key_digest" varchar(64) PRIMARY KEY NOT NULL,
	"completed_at" timestamp with time zone DEFAULT now() NOT NULL
);
