CREATE TABLE "game_pricing" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"game_id" uuid NOT NULL,
	"price_cents" integer NOT NULL,
	"currency" text DEFAULT 'EUR' NOT NULL,
	"platform_commission_bps" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "game_pricing_game_id_unique" UNIQUE("game_id"),
	CONSTRAINT "game_pricing_price_nonneg_check" CHECK ("game_pricing"."price_cents" >= 0)
);
--> statement-breakpoint
ALTER TABLE "game_pricing" ADD CONSTRAINT "game_pricing_game_id_games_id_fk" FOREIGN KEY ("game_id") REFERENCES "public"."games"("id") ON DELETE no action ON UPDATE no action;