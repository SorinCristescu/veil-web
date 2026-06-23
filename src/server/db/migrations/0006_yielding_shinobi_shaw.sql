CREATE TABLE "media_assets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_clerk_id" text NOT NULL,
	"r2_key" text NOT NULL,
	"kind" text NOT NULL,
	"content_type" text NOT NULL,
	"alt_text" text,
	"captions" text,
	"size_bytes" integer,
	"status" text DEFAULT 'pending' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "media_assets_r2_key_unique" UNIQUE("r2_key"),
	CONSTRAINT "media_assets_kind_check" CHECK ("media_assets"."kind" IN ('image','audio')),
	CONSTRAINT "media_assets_status_check" CHECK ("media_assets"."status" IN ('pending','ready'))
);
