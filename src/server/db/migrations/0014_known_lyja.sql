CREATE TABLE "merchants" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_clerk_id" text NOT NULL,
	"legal_name" text,
	"vat_id" text,
	"contact_email" text,
	"contact_phone" text,
	"status" text DEFAULT 'draft' NOT NULL,
	"rejection_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "merchants_owner_clerk_id_unique" UNIQUE("owner_clerk_id"),
	CONSTRAINT "merchants_status_check" CHECK ("merchants"."status" IN ('draft','pending_review','approved','rejected','suspended'))
);
--> statement-breakpoint
CREATE TABLE "venues" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"merchant_id" uuid NOT NULL,
	"name" text NOT NULL,
	"address" text,
	"lat" double precision NOT NULL,
	"lng" double precision NOT NULL,
	"geom" geography(Point,4326) GENERATED ALWAYS AS (ST_SetSRID(ST_MakePoint(lng, lat),4326)::geography) STORED,
	"radius_m" integer DEFAULT 120 NOT NULL,
	"category" text,
	"blurb" text,
	"languages" text[] DEFAULT '{"ro","en"}' NOT NULL,
	"status" text DEFAULT 'draft' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "venues_status_check" CHECK ("venues"."status" IN ('draft','live','hidden'))
);
--> statement-breakpoint
ALTER TABLE "venues" ADD CONSTRAINT "venues_merchant_id_merchants_id_fk" FOREIGN KEY ("merchant_id") REFERENCES "public"."merchants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "venues_merchant_idx" ON "venues" USING btree ("merchant_id");--> statement-breakpoint
CREATE INDEX "venues_geom_gix" ON "venues" USING gist ("geom");