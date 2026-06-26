ALTER TABLE "users" ADD COLUMN "roles" text[] DEFAULT '{"player"}' NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "onboarded" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_roles_check" CHECK ("users"."roles" <@ ARRAY['player','creator','admin','merchant']::text[]);--> statement-breakpoint
-- Backfill existing users: seed `roles` from their legacy `role` (always including
-- player) and mark them onboarded so they are not forced through onboarding.
UPDATE "users" SET "roles" = ARRAY(SELECT DISTINCT unnest(ARRAY['player', "role"])), "onboarded" = true;