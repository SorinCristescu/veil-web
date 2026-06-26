CREATE TABLE "agent_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"game_id" uuid NOT NULL,
	"agent" text NOT NULL,
	"model" text,
	"tokens_in" integer,
	"tokens_out" integer,
	"usd" double precision,
	"wrote" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "checkpoints" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"game_id" uuid NOT NULL,
	"gate" text NOT NULL,
	"actor" text NOT NULL,
	"action" text NOT NULL,
	"feedback" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "checkpoints_action_check" CHECK ("checkpoints"."action" IN ('approved','edited','rejected','auto_approved','changes_requested'))
);
--> statement-breakpoint
CREATE TABLE "places" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"game_id" uuid NOT NULL,
	"name" text NOT NULL,
	"lat" double precision NOT NULL,
	"lng" double precision NOT NULL,
	"geom" geography(Point,4326) GENERATED ALWAYS AS (ST_SetSRID(ST_MakePoint(lng, lat),4326)::geography) STORED,
	"refs" jsonb,
	"category" text,
	"story_potential" double precision,
	"ord" integer,
	"verification" text DEFAULT 'unverified' NOT NULL,
	"dossier" jsonb,
	"status" text DEFAULT 'candidate' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "places_verification_check" CHECK ("places"."verification" IN ('unverified','data_verified','vision_verified','onsite_verified')),
	CONSTRAINT "places_status_check" CHECK ("places"."status" IN ('candidate','approved','dropped'))
);
--> statement-breakpoint
ALTER TABLE "games" DROP CONSTRAINT "games_status_check";--> statement-breakpoint
ALTER TABLE "games" ADD COLUMN "current_stage" text;--> statement-breakpoint
ALTER TABLE "games" ADD COLUMN "spec" jsonb;--> statement-breakpoint
ALTER TABLE "agent_runs" ADD CONSTRAINT "agent_runs_game_id_games_id_fk" FOREIGN KEY ("game_id") REFERENCES "public"."games"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "checkpoints" ADD CONSTRAINT "checkpoints_game_id_games_id_fk" FOREIGN KEY ("game_id") REFERENCES "public"."games"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "places" ADD CONSTRAINT "places_game_id_games_id_fk" FOREIGN KEY ("game_id") REFERENCES "public"."games"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "checkpoints_game_idx" ON "checkpoints" USING btree ("game_id");--> statement-breakpoint
CREATE INDEX "places_geom_gix" ON "places" USING gist ("geom");--> statement-breakpoint
CREATE INDEX "places_game_idx" ON "places" USING btree ("game_id");--> statement-breakpoint
ALTER TABLE "games" ADD CONSTRAINT "games_status_check" CHECK ("games"."status" IN (
        'draft','scouting','places_review','researching','routing','route_review',
        'story','story_review','steps','steps_review','media','merchants','localizing',
        'qa','ready','in_review','changes_requested','approved','published','unpublished','archived'
      ));