ALTER TABLE "job_sources" ADD COLUMN "last_kept" integer;--> statement-breakpoint
ALTER TABLE "job_sources" ADD COLUMN "origin" text DEFAULT 'manual' NOT NULL;