-- TASK 036: two isolated tables approved by owner on 03/12/2026.
-- Apply to an isolated test DB first. Do not run on Production without owner deployment approval.
CREATE TABLE "defense_test_runs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "created_by" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "document" jsonb NOT NULL,
  "is_synthetic" boolean DEFAULT true NOT NULL,
  CONSTRAINT "defense_test_runs_synthetic_check" CHECK ("is_synthetic" = true)
);
--> statement-breakpoint
CREATE INDEX "defense_test_runs_admin_created_idx" ON "defense_test_runs" ("created_by", "created_at");
--> statement-breakpoint
CREATE TABLE "defense_proposals" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "run_id" uuid NOT NULL REFERENCES "defense_test_runs"("id") ON DELETE CASCADE,
  "status" text DEFAULT 'open' NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "document" jsonb NOT NULL,
  "is_synthetic" boolean DEFAULT true NOT NULL,
  CONSTRAINT "defense_proposals_synthetic_check" CHECK ("is_synthetic" = true),
  CONSTRAINT "defense_proposals_status_check" CHECK ("status" IN ('open', 'reviewed', 'accepted', 'rejected', 'verified'))
);
--> statement-breakpoint
CREATE INDEX "defense_proposals_run_idx" ON "defense_proposals" ("run_id");
--> statement-breakpoint
ALTER TABLE "defense_test_runs" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "defense_proposals" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
REVOKE ALL ON TABLE "defense_test_runs", "defense_proposals" FROM PUBLIC;
--> statement-breakpoint
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE "defense_test_runs", "defense_proposals" FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE "defense_test_runs", "defense_proposals" FROM authenticated;
  END IF;
END $$;
