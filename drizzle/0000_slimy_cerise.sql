CREATE TABLE "ai_cache" (
	"key" text PRIMARY KEY NOT NULL,
	"response" jsonb NOT NULL,
	"prompt_version" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "ai_cache" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "audit_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"actor" text NOT NULL,
	"action" text NOT NULL,
	"target_type" text NOT NULL,
	"target_id" text NOT NULL,
	"detail" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "audit_events_actor_check" CHECK ("audit_events"."actor" IN ('ai', 'analyst', 'reporter', 'system'))
);
--> statement-breakpoint
ALTER TABLE "audit_events" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "case_files" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"case_id" uuid,
	"mime_type" text NOT NULL,
	"size_bytes" integer NOT NULL,
	"data" "bytea",
	"delete_after" timestamp with time zone,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "case_files" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "case_links" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"case_a" uuid NOT NULL,
	"case_b" uuid NOT NULL,
	"status" text DEFAULT 'suspected_link' NOT NULL,
	"score" real NOT NULL,
	"shared_indicators" jsonb,
	"field_results" jsonb,
	"counter_evidence" jsonb,
	"config_version" text NOT NULL,
	"prompt_version" text,
	"decided_by" text,
	"decision_reason" text,
	"decided_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "case_links_status_check" CHECK ("case_links"."status" IN ('suspected_link', 'confirmed_link', 'rejected_link', 'removed_link'))
);
--> statement-breakpoint
ALTER TABLE "case_links" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "cases" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"access_token" text,
	"source" text DEFAULT 'reporter' NOT NULL,
	"is_synthetic" boolean DEFAULT true NOT NULL,
	"status" text DEFAULT 'processing' NOT NULL,
	"raw_text" text,
	"summary" text,
	"tactic_profile" jsonb,
	"scenario_family" text,
	"amount_vnd" bigint,
	"transaction_time" timestamp with time zone,
	"field_state" jsonb,
	"urgency_score" real,
	"owner" text,
	"due_at" timestamp with time zone,
	"outcome" text,
	"prompt_version" text,
	"model_name" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"closed_at" timestamp with time zone,
	CONSTRAINT "cases_source_check" CHECK ("cases"."source" IN ('reporter', 'seed', 'sim')),
	CONSTRAINT "cases_status_check" CHECK ("cases"."status" IN ('processing', 'needs_confirmation', 'ready', 'in_progress', 'closed', 'degraded')),
	CONSTRAINT "cases_outcome_check" CHECK ("cases"."outcome" IS NULL OR "cases"."outcome" IN ('confirmed_scam', 'not_scam', 'unknown'))
);
--> statement-breakpoint
ALTER TABLE "cases" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "entities" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"case_id" uuid,
	"type" text NOT NULL,
	"value_normalized" text NOT NULL,
	"value_masked" text NOT NULL,
	"bank" text,
	"needs_confirmation" boolean DEFAULT false,
	"confirmed_by" text,
	"lookup_eligible" boolean DEFAULT false,
	CONSTRAINT "entities_type_check" CHECK ("entities"."type" IN ('account', 'phone', 'url', 'domain')),
	CONSTRAINT "entities_confirmed_by_check" CHECK ("entities"."confirmed_by" IS NULL OR "entities"."confirmed_by" IN ('reporter', 'analyst'))
);
--> statement-breakpoint
ALTER TABLE "entities" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "eval_pairs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"case_a" uuid,
	"case_b" uuid,
	"label" text NOT NULL,
	"pair_type" text NOT NULL,
	"split" text NOT NULL,
	"labeled_by" text NOT NULL,
	"labeled_at" timestamp with time zone DEFAULT now() NOT NULL,
	"dataset_version" text NOT NULL,
	"notes" text,
	CONSTRAINT "eval_pairs_label_check" CHECK ("eval_pairs"."label" IN ('same_campaign', 'different_campaign', 'uncertain')),
	CONSTRAINT "eval_pairs_split_check" CHECK ("eval_pairs"."split" IN ('dev', 'holdout'))
);
--> statement-breakpoint
ALTER TABLE "eval_pairs" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "evidence_refs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"case_id" uuid,
	"field_path" text NOT NULL,
	"source" text NOT NULL,
	"file_id" uuid,
	"excerpt" text,
	"provenance" text NOT NULL,
	"level" text NOT NULL,
	"verified_verbatim" boolean,
	CONSTRAINT "evidence_refs_source_check" CHECK ("evidence_refs"."source" IN ('text', 'file')),
	CONSTRAINT "evidence_refs_provenance_check" CHECK ("evidence_refs"."provenance" IN ('in_material', 'reporter_statement', 'inferred')),
	CONSTRAINT "evidence_refs_level_check" CHECK ("evidence_refs"."level" IN ('high', 'medium', 'low'))
);
--> statement-breakpoint
ALTER TABLE "evidence_refs" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "owner_action_packages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"case_id" uuid NOT NULL,
	"recipient" text NOT NULL,
	"template_id" text NOT NULL,
	"template_label" text DEFAULT 'illustrative',
	"content" jsonb NOT NULL,
	"missing_fields" jsonb,
	"redactions" jsonb,
	"status" text DEFAULT 'draft' NOT NULL,
	"created_by" text NOT NULL,
	"reviewed_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "owner_action_packages_recipient_check" CHECK ("owner_action_packages"."recipient" IN ('risk_lead', 'legal')),
	CONSTRAINT "owner_action_packages_status_check" CHECK ("owner_action_packages"."status" IN ('draft', 'reviewed', 'exported'))
);
--> statement-breakpoint
ALTER TABLE "owner_action_packages" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "rate_limits" (
	"key" text NOT NULL,
	"window_start" timestamp with time zone NOT NULL,
	"count" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "rate_limits_key_window_start_pk" PRIMARY KEY("key","window_start")
);
--> statement-breakpoint
ALTER TABLE "rate_limits" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "security_alerts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"rule_code" text NOT NULL,
	"severity" text NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"subject_key" text NOT NULL,
	"event_count" integer NOT NULL,
	"window_start" timestamp with time zone NOT NULL,
	"window_end" timestamp with time zone NOT NULL,
	"first_seen_at" timestamp with time zone NOT NULL,
	"last_seen_at" timestamp with time zone NOT NULL,
	"dedupe_key" text NOT NULL,
	"summary_stats" jsonb,
	"config_version" text,
	"ai_note" jsonb,
	"owner" text,
	"resolution_note" text,
	"resolved_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"closed_at" timestamp with time zone,
	CONSTRAINT "security_alerts_dedupe_key_unique" UNIQUE("dedupe_key"),
	CONSTRAINT "security_alerts_severity_check" CHECK ("security_alerts"."severity" IN ('low', 'medium', 'high')),
	CONSTRAINT "security_alerts_status_check" CHECK ("security_alerts"."status" IN ('open', 'acknowledged', 'closed'))
);
--> statement-breakpoint
ALTER TABLE "security_alerts" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "sim_campaigns" (
	"id" text PRIMARY KEY NOT NULL,
	"scenario_family" text NOT NULL,
	"definition" jsonb NOT NULL,
	"generator_version" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "sim_campaigns" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "sim_variants" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"campaign_id" text,
	"case_id" uuid,
	"variant_type" text NOT NULL,
	"seed" integer NOT NULL,
	"generator_version" text NOT NULL,
	CONSTRAINT "sim_variants_variant_type_check" CHECK ("sim_variants"."variant_type" IN ('base', 'hard_positive', 'hard_negative', 'easy_negative'))
);
--> statement-breakpoint
ALTER TABLE "sim_variants" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "case_files" ADD CONSTRAINT "case_files_case_id_cases_id_fk" FOREIGN KEY ("case_id") REFERENCES "public"."cases"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "case_links" ADD CONSTRAINT "case_links_case_a_cases_id_fk" FOREIGN KEY ("case_a") REFERENCES "public"."cases"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "case_links" ADD CONSTRAINT "case_links_case_b_cases_id_fk" FOREIGN KEY ("case_b") REFERENCES "public"."cases"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entities" ADD CONSTRAINT "entities_case_id_cases_id_fk" FOREIGN KEY ("case_id") REFERENCES "public"."cases"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "eval_pairs" ADD CONSTRAINT "eval_pairs_case_a_cases_id_fk" FOREIGN KEY ("case_a") REFERENCES "public"."cases"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "eval_pairs" ADD CONSTRAINT "eval_pairs_case_b_cases_id_fk" FOREIGN KEY ("case_b") REFERENCES "public"."cases"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evidence_refs" ADD CONSTRAINT "evidence_refs_case_id_cases_id_fk" FOREIGN KEY ("case_id") REFERENCES "public"."cases"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "owner_action_packages" ADD CONSTRAINT "owner_action_packages_case_id_cases_id_fk" FOREIGN KEY ("case_id") REFERENCES "public"."cases"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sim_variants" ADD CONSTRAINT "sim_variants_campaign_id_sim_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."sim_campaigns"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sim_variants" ADD CONSTRAINT "sim_variants_case_id_cases_id_fk" FOREIGN KEY ("case_id") REFERENCES "public"."cases"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "case_links_unordered_pair_idx" ON "case_links" USING btree (LEAST("case_a", "case_b"),GREATEST("case_a", "case_b"));--> statement-breakpoint
CREATE INDEX "entities_type_value_idx" ON "entities" USING btree ("type","value_normalized");--> statement-breakpoint
CREATE INDEX "security_alerts_status_severity_last_seen_idx" ON "security_alerts" USING btree ("status","severity","last_seen_at");