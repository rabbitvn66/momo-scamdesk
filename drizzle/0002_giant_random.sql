CREATE TABLE "advisories" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"dedupe_key" text NOT NULL,
	"status" text DEFAULT 'suggested' NOT NULL,
	"audience" text DEFAULT 'public' NOT NULL,
	"category" text DEFAULT 'fraud' NOT NULL,
	"origin" text NOT NULL,
	"scenario_family" text,
	"title" text NOT NULL,
	"content" jsonb NOT NULL,
	"evidence" jsonb,
	"sources" jsonb,
	"ai_meta" jsonb,
	"review_note" text,
	"created_by" text,
	"published_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"published_at" timestamp with time zone,
	"expires_at" timestamp with time zone,
	CONSTRAINT "advisories_dedupe_key_unique" UNIQUE("dedupe_key"),
	CONSTRAINT "advisories_status_check" CHECK ("advisories"."status" IN ('suggested', 'draft', 'published', 'rejected', 'archived')),
	CONSTRAINT "advisories_audience_check" CHECK ("advisories"."audience" IN ('public', 'staff')),
	CONSTRAINT "advisories_category_check" CHECK ("advisories"."category" IN ('fraud', 'cyber')),
	CONSTRAINT "advisories_origin_check" CHECK ("advisories"."origin" IN ('system_cases', 'system_security', 'news', 'manual'))
);
--> statement-breakpoint
ALTER TABLE "advisories" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE INDEX "advisories_status_audience_published_idx" ON "advisories" USING btree ("status","audience","published_at");