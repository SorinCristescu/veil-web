CREATE TABLE "place_knowledge" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"key" text NOT NULL,
	"osm_id" text,
	"wikidata_id" text,
	"name" text NOT NULL,
	"lat" double precision,
	"lng" double precision,
	"dossier" jsonb NOT NULL,
	"source" text,
	"researched_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "place_knowledge_key_unique" UNIQUE("key")
);
--> statement-breakpoint
CREATE INDEX "place_knowledge_wikidata_idx" ON "place_knowledge" USING btree ("wikidata_id");