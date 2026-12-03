-- TASK 042/043: internal-only tables. Apply only after review; test on isolated DB first.
CREATE TABLE "helpdesk_requests" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "reference" text NOT NULL UNIQUE,
  "source" text NOT NULL,
  "summary" text NOT NULL,
  "priority" text DEFAULT 'medium' NOT NULL,
  "status" text DEFAULT 'open' NOT NULL,
  "assignee" text,
  "security_alert_id" uuid REFERENCES "security_alerts"("id"),
  "case_id" uuid REFERENCES "cases"("id"),
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL,
  "is_synthetic" boolean DEFAULT true NOT NULL,
  CONSTRAINT "helpdesk_requests_source_check" CHECK ("source" IN ('internal', 'security_alert', 'drill')),
  CONSTRAINT "helpdesk_requests_priority_check" CHECK ("priority" IN ('low', 'medium', 'high')),
  CONSTRAINT "helpdesk_requests_status_check" CHECK ("status" IN ('open', 'in_progress', 'resolved')),
  CONSTRAINT "helpdesk_requests_synthetic_check" CHECK ("is_synthetic" = true)
);
--> statement-breakpoint
CREATE INDEX "helpdesk_requests_status_created_idx" ON "helpdesk_requests" ("status", "created_at");
--> statement-breakpoint
CREATE TABLE "security_drill_runs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "status" text DEFAULT 'draft' NOT NULL,
  "created_by" text NOT NULL,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "started_at" timestamptz,
  "ended_at" timestamptz,
  "is_synthetic" boolean DEFAULT true NOT NULL,
  CONSTRAINT "security_drill_runs_status_check" CHECK ("status" IN ('draft', 'active', 'completed', 'ended')),
  CONSTRAINT "security_drill_runs_synthetic_check" CHECK ("is_synthetic" = true)
);
--> statement-breakpoint
CREATE INDEX "security_drill_runs_status_created_idx" ON "security_drill_runs" ("status", "created_at");
--> statement-breakpoint
CREATE TABLE "security_drill_scenarios" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "run_id" uuid NOT NULL REFERENCES "security_drill_runs"("id"),
  "type" text NOT NULL,
  "status" text DEFAULT 'pending' NOT NULL,
  "input" jsonb NOT NULL,
  "ground_truth" jsonb NOT NULL,
  "detection" jsonb,
  "ai_result" jsonb,
  "drill_assignment_id" uuid REFERENCES "drill_assignments"("id"),
  "defense_run_id" uuid REFERENCES "defense_test_runs"("id"),
  "helpdesk_request_id" uuid REFERENCES "helpdesk_requests"("id"),
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "completed_at" timestamptz,
  "is_synthetic" boolean DEFAULT true NOT NULL,
  CONSTRAINT "security_drill_scenarios_type_check" CHECK ("type" IN ('scam_report', 'transfer_precheck', 'security_event', 'helpdesk')),
  CONSTRAINT "security_drill_scenarios_status_check" CHECK ("status" IN ('pending', 'queued', 'in_progress', 'completed', 'missed', 'error')),
  CONSTRAINT "security_drill_scenarios_synthetic_check" CHECK ("is_synthetic" = true)
);
--> statement-breakpoint
CREATE INDEX "security_drill_scenarios_run_status_idx" ON "security_drill_scenarios" ("run_id", "status");
--> statement-breakpoint
ALTER TABLE "helpdesk_requests" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "security_drill_runs" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "security_drill_scenarios" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
REVOKE ALL ON TABLE "helpdesk_requests", "security_drill_runs", "security_drill_scenarios" FROM PUBLIC;
--> statement-breakpoint
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE "helpdesk_requests", "security_drill_runs", "security_drill_scenarios" FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON TABLE "helpdesk_requests", "security_drill_runs", "security_drill_scenarios" FROM authenticated;
  END IF;
END $$;
