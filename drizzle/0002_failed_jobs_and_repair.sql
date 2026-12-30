DO $$ BEGIN
  CREATE TYPE "public"."ignore_type" AS ENUM('CONTEXT_MENU', 'AUTO_TRANSCRIPTION', 'ALL');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
ALTER TABLE "ignored_users" ADD COLUMN IF NOT EXISTS "type" "ignore_type" NOT NULL DEFAULT 'ALL';--> statement-breakpoint
ALTER TABLE "ignored_users" ALTER COLUMN "type" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "jobs" ADD COLUMN IF NOT EXISTS "failed_at" timestamp;--> statement-breakpoint
ALTER TABLE "transcriptions" DROP COLUMN IF EXISTS "content";
