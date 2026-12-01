CREATE TABLE "security_reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"category" text NOT NULL,
	"area" text NOT NULL,
	"reporter_severity" text NOT NULL,
	"description" text NOT NULL,
	"status" text DEFAULT 'new' NOT NULL,
	"subject_key" text NOT NULL,
	"resolution_note" text,
	"resolved_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"closed_at" timestamp with time zone,
	"delete_after" timestamp with time zone NOT NULL,
	CONSTRAINT "security_reports_category_check" CHECK ("security_reports"."category" IN ('vulnerability', 'suspicious_activity', 'data_exposure', 'abuse', 'other')),
	CONSTRAINT "security_reports_area_check" CHECK ("security_reports"."area" IN ('report_page', 'precheck', 'alerts', 'analyst_area', 'api', 'other')),
	CONSTRAINT "security_reports_severity_check" CHECK ("security_reports"."reporter_severity" IN ('low', 'medium', 'high')),
	CONSTRAINT "security_reports_status_check" CHECK ("security_reports"."status" IN ('new', 'acknowledged', 'closed')),
	CONSTRAINT "security_reports_description_len_check" CHECK (char_length("security_reports"."description") <= 1000)
);
--> statement-breakpoint
ALTER TABLE "security_reports" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE INDEX "security_reports_status_created_idx" ON "security_reports" USING btree ("status","created_at");