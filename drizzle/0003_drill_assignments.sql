CREATE TABLE "drill_assignments" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "scenario_version" text NOT NULL,
  "status" text DEFAULT 'pending' NOT NULL,
  "created_by" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "started_at" timestamp with time zone,
  "completed_at" timestamp with time zone,
  "result" jsonb,
  "is_synthetic" boolean DEFAULT true NOT NULL,
  CONSTRAINT "drill_assignments_status_check" CHECK ("status" IN ('pending', 'in_progress', 'completed', 'cancelled')),
  CONSTRAINT "drill_assignments_synthetic_check" CHECK ("is_synthetic" = true)
);
--> statement-breakpoint
ALTER TABLE "drill_assignments" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
REVOKE ALL ON TABLE "drill_assignments" FROM anon, authenticated;
--> statement-breakpoint
CREATE INDEX "drill_assignments_status_created_idx" ON "drill_assignments" ("status", "created_at");
