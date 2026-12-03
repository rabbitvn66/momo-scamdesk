import {
  pgTable,
  text,
  boolean,
  timestamp,
  uuid,
  bigint,
  real,
  jsonb,
  integer,
  primaryKey,
  customType,
  index,
  uniqueIndex,
  check,
} from "drizzle-orm/pg-core";
import { sql, SQL, AnyColumn } from "drizzle-orm";

const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType() {
    return "bytea";
  },
});

/**
 * @file schema.ts
 * @description Định nghĩa lược đồ cơ sở dữ liệu Postgres (Supabase) bằng Drizzle ORM theo docs/08_data_design.md.
 * 
 * Quy tắc:
 * 1. CHECK constraints: Bắt buộc cho toàn bộ các cột có tập giá trị cố định theo docs/08 mục 3.
 * 2. Tái sử dụng: Các mảng giá trị enum dùng chung cho cả TypeScript enum và SQL CHECK constraint.
 * 3. RLS: Bật Row Level Security (.enableRLS()) cho toàn bộ 12 bảng cốt lõi.
 */

// ==========================================
// 1. TẬP GIÁ TRỊ CỐ ĐỊNH (ENUM CONSTANTS)
// ==========================================

export const CASE_SOURCES = ["reporter", "seed", "sim"] as const;
export type CaseSource = (typeof CASE_SOURCES)[number];

export const CASE_STATUSES = [
  "processing",
  "needs_confirmation",
  "ready",
  "in_progress",
  "closed",
  "degraded",
] as const;
export type CaseStatus = (typeof CASE_STATUSES)[number];

export const CASE_OUTCOMES = ["confirmed_scam", "not_scam", "unknown"] as const;
export type CaseOutcome = (typeof CASE_OUTCOMES)[number];

export const ENTITY_TYPES = ["account", "phone", "url", "domain"] as const;
export type EntityType = (typeof ENTITY_TYPES)[number];

export const CONFIRMED_BY_TYPES = ["reporter", "analyst"] as const;
export type ConfirmedByType = (typeof CONFIRMED_BY_TYPES)[number];

export const EVIDENCE_SOURCES = ["text", "file"] as const;
export type EvidenceSource = (typeof EVIDENCE_SOURCES)[number];

export const EVIDENCE_PROVENANCES = ["in_material", "reporter_statement", "inferred"] as const;
export type EvidenceProvenance = (typeof EVIDENCE_PROVENANCES)[number];

export const EVIDENCE_LEVELS = ["high", "medium", "low"] as const;
export type EvidenceLevel = (typeof EVIDENCE_LEVELS)[number];

export const LINK_STATUSES = [
  "suspected_link",
  "confirmed_link",
  "rejected_link",
  "removed_link",
] as const;
export type LinkStatus = (typeof LINK_STATUSES)[number];

export const PACKAGE_RECIPIENTS = ["risk_lead", "legal"] as const;
export type PackageRecipient = (typeof PACKAGE_RECIPIENTS)[number];

export const PACKAGE_STATUSES = ["draft", "reviewed", "exported"] as const;
export type PackageStatus = (typeof PACKAGE_STATUSES)[number];

export const AUDIT_ACTORS = ["ai", "analyst", "reporter", "system"] as const;
export type AuditActor = (typeof AUDIT_ACTORS)[number];

export const SIM_VARIANT_TYPES = [
  "base",
  "hard_positive",
  "hard_negative",
  "easy_negative",
] as const;
export type SimVariantType = (typeof SIM_VARIANT_TYPES)[number];

export const EVAL_LABELS = ["same_campaign", "different_campaign", "uncertain"] as const;
export type EvalLabel = (typeof EVAL_LABELS)[number];

export const EVAL_SPLITS = ["dev", "holdout"] as const;
export type EvalSplit = (typeof EVAL_SPLITS)[number];

/**
 * Helper tạo biểu thức SQL CHECK cho cột enum:
 * Nếu nullable = true: cho phép col IS NULL OR col IN (...)
 */
export function buildCheckConstraint(
  column: AnyColumn,
  values: readonly string[],
  options?: { nullable?: boolean }
): SQL {
  const inList = sql.raw(values.map((v) => `'${v}'`).join(", "));
  if (options?.nullable) {
    return sql`${column} IS NULL OR ${column} IN (${inList})`;
  }
  return sql`${column} IN (${inList})`;
}

// ==========================================
// 2. ĐỊNH NGHĨA CÁC BẢNG (12 BẢNG)
// ==========================================

// 1. Bảng ca báo cáo (cases)
export const cases = pgTable(
  "cases",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    access_token: text("access_token"),
    source: text("source", { enum: CASE_SOURCES }).notNull().default("reporter"),
    is_synthetic: boolean("is_synthetic").notNull().default(true),
    status: text("status", { enum: CASE_STATUSES }).notNull().default("processing"),
    raw_text: text("raw_text"),
    summary: text("summary"),
    tactic_profile: jsonb("tactic_profile"),
    scenario_family: text("scenario_family"),
    amount_vnd: bigint("amount_vnd", { mode: "number" }),
    transaction_time: timestamp("transaction_time", { withTimezone: true }),
    field_state: jsonb("field_state"),
    urgency_score: real("urgency_score"),
    owner: text("owner"),
    due_at: timestamp("due_at", { withTimezone: true }),
    outcome: text("outcome", { enum: CASE_OUTCOMES }),
    prompt_version: text("prompt_version"),
    model_name: text("model_name"),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    closed_at: timestamp("closed_at", { withTimezone: true }),
  },
  (table) => [
    check("cases_source_check", buildCheckConstraint(table.source, CASE_SOURCES)),
    check("cases_status_check", buildCheckConstraint(table.status, CASE_STATUSES)),
    check("cases_outcome_check", buildCheckConstraint(table.outcome, CASE_OUTCOMES, { nullable: true })),
  ]
).enableRLS();

// 2. Bảng tệp đính kèm (case_files)
export const caseFiles = pgTable(
  "case_files",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    case_id: uuid("case_id").references(() => cases.id, { onDelete: "cascade" }),
    mime_type: text("mime_type").notNull(),
    size_bytes: integer("size_bytes").notNull(),
    data: bytea("data"),
    delete_after: timestamp("delete_after", { withTimezone: true }),
    deleted_at: timestamp("deleted_at", { withTimezone: true }),
  }
).enableRLS();

// 3. Bảng định danh trích xuất (entities)
export const entities = pgTable(
  "entities",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    case_id: uuid("case_id").references(() => cases.id, { onDelete: "cascade" }),
    type: text("type", { enum: ENTITY_TYPES }).notNull(),
    value_normalized: text("value_normalized").notNull(),
    value_masked: text("value_masked").notNull(),
    bank: text("bank"),
    needs_confirmation: boolean("needs_confirmation").default(false),
    confirmed_by: text("confirmed_by", { enum: CONFIRMED_BY_TYPES }),
    lookup_eligible: boolean("lookup_eligible").default(false),
  },
  (table) => [
    index("entities_type_value_idx").on(table.type, table.value_normalized),
    check("entities_type_check", buildCheckConstraint(table.type, ENTITY_TYPES)),
    check(
      "entities_confirmed_by_check",
      buildCheckConstraint(table.confirmed_by, CONFIRMED_BY_TYPES, { nullable: true })
    ),
  ]
).enableRLS();

// 4. Bảng tham chiếu bằng chứng (evidence_refs)
export const evidenceRefs = pgTable(
  "evidence_refs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    case_id: uuid("case_id").references(() => cases.id, { onDelete: "cascade" }),
    field_path: text("field_path").notNull(),
    source: text("source", { enum: EVIDENCE_SOURCES }).notNull(),
    file_id: uuid("file_id"),
    excerpt: text("excerpt"),
    provenance: text("provenance", { enum: EVIDENCE_PROVENANCES }).notNull(),
    level: text("level", { enum: EVIDENCE_LEVELS }).notNull(),
    verified_verbatim: boolean("verified_verbatim"),
  },
  (table) => [
    check("evidence_refs_source_check", buildCheckConstraint(table.source, EVIDENCE_SOURCES)),
    check(
      "evidence_refs_provenance_check",
      buildCheckConstraint(table.provenance, EVIDENCE_PROVENANCES)
    ),
    check("evidence_refs_level_check", buildCheckConstraint(table.level, EVIDENCE_LEVELS)),
  ]
).enableRLS();

// 5. Bảng liên kết giữa các ca (case_links)
export const caseLinks = pgTable(
  "case_links",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    case_a: uuid("case_a").references(() => cases.id, { onDelete: "cascade" }).notNull(),
    case_b: uuid("case_b").references(() => cases.id, { onDelete: "cascade" }).notNull(),
    status: text("status", { enum: LINK_STATUSES }).notNull().default("suspected_link"),
    score: real("score").notNull(),
    shared_indicators: jsonb("shared_indicators"),
    field_results: jsonb("field_results"),
    counter_evidence: jsonb("counter_evidence"),
    config_version: text("config_version").notNull(),
    prompt_version: text("prompt_version"),
    decided_by: text("decided_by"),
    decision_reason: text("decision_reason"),
    decided_at: timestamp("decided_at", { withTimezone: true }),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("case_links_unordered_pair_idx").on(
      sql`LEAST(${table.case_a}, ${table.case_b})`,
      sql`GREATEST(${table.case_a}, ${table.case_b})`
    ),
    check("case_links_status_check", buildCheckConstraint(table.status, LINK_STATUSES)),
  ]
).enableRLS();

// 6. Bảng gói đề nghị hành động (owner_action_packages)
export const ownerActionPackages = pgTable(
  "owner_action_packages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    case_id: uuid("case_id").references(() => cases.id, { onDelete: "cascade" }).notNull(),
    recipient: text("recipient", { enum: PACKAGE_RECIPIENTS }).notNull(),
    template_id: text("template_id").notNull(),
    template_label: text("template_label").default("illustrative"),
    content: jsonb("content").notNull(),
    missing_fields: jsonb("missing_fields"),
    redactions: jsonb("redactions"),
    status: text("status", { enum: PACKAGE_STATUSES }).notNull().default("draft"),
    created_by: text("created_by").notNull(),
    reviewed_by: text("reviewed_by"),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    check("owner_action_packages_recipient_check", buildCheckConstraint(table.recipient, PACKAGE_RECIPIENTS)),
    check("owner_action_packages_status_check", buildCheckConstraint(table.status, PACKAGE_STATUSES)),
  ]
).enableRLS();

// 7. Bảng nhật ký kiểm toán (audit_events)
export const auditEvents = pgTable(
  "audit_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    actor: text("actor", { enum: AUDIT_ACTORS }).notNull(),
    action: text("action").notNull(),
    target_type: text("target_type").notNull(),
    target_id: text("target_id").notNull(),
    detail: jsonb("detail"),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    check("audit_events_actor_check", buildCheckConstraint(table.actor, AUDIT_ACTORS)),
  ]
).enableRLS();

// 8. Cache AI (ai_cache)
export const aiCache = pgTable("ai_cache", {
  key: text("key").primaryKey(),
  response: jsonb("response").notNull(),
  prompt_version: text("prompt_version"),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}).enableRLS();

// 9. Rate Limits (rate_limits)
export const rateLimits = pgTable(
  "rate_limits",
  {
    key: text("key").notNull(),
    window_start: timestamp("window_start", { withTimezone: true }).notNull(),
    count: integer("count").notNull().default(1),
  },
  (table) => [
    primaryKey({ columns: [table.key, table.window_start] })
  ]
).enableRLS();

// 10. Simulator Campaign (sim_campaigns)
export const simCampaigns = pgTable("sim_campaigns", {
  id: text("id").primaryKey(),
  scenario_family: text("scenario_family").notNull(),
  definition: jsonb("definition").notNull(),
  generator_version: text("generator_version").notNull(),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}).enableRLS();

// 11. Simulator Variants (sim_variants)
export const simVariants = pgTable(
  "sim_variants",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    campaign_id: text("campaign_id").references(() => simCampaigns.id),
    case_id: uuid("case_id").references(() => cases.id),
    variant_type: text("variant_type", { enum: SIM_VARIANT_TYPES }).notNull(),
    seed: integer("seed").notNull(),
    generator_version: text("generator_version").notNull(),
  },
  (table) => [
    check("sim_variants_variant_type_check", buildCheckConstraint(table.variant_type, SIM_VARIANT_TYPES)),
  ]
).enableRLS();

// 12. Bộ đánh giá (eval_pairs)
export const evalPairs = pgTable(
  "eval_pairs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    case_a: uuid("case_a").references(() => cases.id),
    case_b: uuid("case_b").references(() => cases.id),
    label: text("label", { enum: EVAL_LABELS }).notNull(),
    pair_type: text("pair_type").notNull(),
    split: text("split", { enum: EVAL_SPLITS }).notNull(),
    labeled_by: text("labeled_by").notNull(),
    labeled_at: timestamp("labeled_at", { withTimezone: true }).defaultNow().notNull(),
    dataset_version: text("dataset_version").notNull(),
    notes: text("notes"),
  },
  (table) => [
    check("eval_pairs_label_check", buildCheckConstraint(table.label, EVAL_LABELS)),
    check("eval_pairs_split_check", buildCheckConstraint(table.split, EVAL_SPLITS)),
  ]
).enableRLS();

export const SECURITY_ALERT_SEVERITIES = ["low", "medium", "high"] as const;
export type SecurityAlertSeverity = (typeof SECURITY_ALERT_SEVERITIES)[number];

export const SECURITY_ALERT_STATUSES = ["open", "acknowledged", "closed"] as const;
export type SecurityAlertStatus = (typeof SECURITY_ALERT_STATUSES)[number];

// 13. Cảnh báo bảo mật hệ thống (security_alerts - ngoại lệ D10 theo D23)
export const securityAlerts = pgTable(
  "security_alerts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    rule_code: text("rule_code").notNull(),
    severity: text("severity", { enum: SECURITY_ALERT_SEVERITIES }).notNull(),
    status: text("status", { enum: SECURITY_ALERT_STATUSES }).notNull().default("open"),
    subject_key: text("subject_key").notNull(),
    event_count: integer("event_count").notNull(),
    window_start: timestamp("window_start", { withTimezone: true }).notNull(),
    window_end: timestamp("window_end", { withTimezone: true }).notNull(),
    first_seen_at: timestamp("first_seen_at", { withTimezone: true }).notNull(),
    last_seen_at: timestamp("last_seen_at", { withTimezone: true }).notNull(),
    dedupe_key: text("dedupe_key").notNull().unique(),
    summary_stats: jsonb("summary_stats"),
    config_version: text("config_version"),
    ai_note: jsonb("ai_note"),
    owner: text("owner"),
    resolution_note: text("resolution_note"),
    resolved_by: text("resolved_by"),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    closed_at: timestamp("closed_at", { withTimezone: true }),
  },
  (table) => [
    check("security_alerts_severity_check", buildCheckConstraint(table.severity, SECURITY_ALERT_SEVERITIES)),
    check("security_alerts_status_check", buildCheckConstraint(table.status, SECURITY_ALERT_STATUSES)),
    index("security_alerts_status_severity_last_seen_idx").on(
      table.status,
      table.severity,
      table.last_seen_at
    ),
  ]
).enableRLS();

export const SECURITY_REPORT_CATEGORIES = [
  "vulnerability",
  "suspicious_activity",
  "data_exposure",
  "abuse",
  "other",
] as const;
export type SecurityReportCategory = (typeof SECURITY_REPORT_CATEGORIES)[number];

export const SECURITY_REPORT_AREAS = [
  "report_page",
  "precheck",
  "alerts",
  "analyst_area",
  "api",
  "other",
] as const;
export type SecurityReportArea = (typeof SECURITY_REPORT_AREAS)[number];

export const SECURITY_REPORT_SEVERITIES = ["low", "medium", "high"] as const;
export type SecurityReportSeverity = (typeof SECURITY_REPORT_SEVERITIES)[number];

export const SECURITY_REPORT_STATUSES = ["new", "acknowledged", "closed"] as const;
export type SecurityReportStatus = (typeof SECURITY_REPORT_STATUSES)[number];

// 14. Báo cáo sự cố bảo mật công khai (security_reports - ngoại lệ D10 theo D26)
export const securityReports = pgTable(
  "security_reports",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    category: text("category", { enum: SECURITY_REPORT_CATEGORIES }).notNull(),
    area: text("area", { enum: SECURITY_REPORT_AREAS }).notNull(),
    reporter_severity: text("reporter_severity", {
      enum: SECURITY_REPORT_SEVERITIES,
    }).notNull(),
    description: text("description").notNull(),
    status: text("status", { enum: SECURITY_REPORT_STATUSES })
      .notNull()
      .default("new"),
    subject_key: text("subject_key").notNull(),
    resolution_note: text("resolution_note"),
    resolved_by: text("resolved_by"),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    closed_at: timestamp("closed_at", { withTimezone: true }),
    delete_after: timestamp("delete_after", { withTimezone: true }).notNull(),
  },
  (table) => [
    check(
      "security_reports_category_check",
      buildCheckConstraint(table.category, SECURITY_REPORT_CATEGORIES)
    ),
    check(
      "security_reports_area_check",
      buildCheckConstraint(table.area, SECURITY_REPORT_AREAS)
    ),
    check(
      "security_reports_severity_check",
      buildCheckConstraint(table.reporter_severity, SECURITY_REPORT_SEVERITIES)
    ),
    check(
      "security_reports_status_check",
      buildCheckConstraint(table.status, SECURITY_REPORT_STATUSES)
    ),
    check(
      "security_reports_description_len_check",
      sql`char_length(${table.description}) <= 1000`
    ),
    index("security_reports_status_created_idx").on(table.status, table.created_at),
  ]
).enableRLS();

export const ADVISORY_STATUSES = [
  "suggested",
  "draft",
  "published",
  "rejected",
  "archived",
] as const;
export type AdvisoryStatus = (typeof ADVISORY_STATUSES)[number];

export const ADVISORY_AUDIENCES = ["public", "staff"] as const;
export type AdvisoryAudience = (typeof ADVISORY_AUDIENCES)[number];

export const ADVISORY_CATEGORIES = ["fraud", "cyber"] as const;
export type AdvisoryCategory = (typeof ADVISORY_CATEGORIES)[number];

export const ADVISORY_ORIGINS = [
  "system_cases",
  "system_security",
  "news",
  "manual",
] as const;
export type AdvisoryOrigin = (typeof ADVISORY_ORIGINS)[number];

// 15. Bảng tin cảnh báo sống (advisories - ngoại lệ D10 lần ba theo D28)
export const advisories = pgTable(
  "advisories",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    dedupe_key: text("dedupe_key").notNull().unique(),
    status: text("status", { enum: ADVISORY_STATUSES }).notNull().default("suggested"),
    audience: text("audience", { enum: ADVISORY_AUDIENCES }).notNull().default("public"),
    category: text("category", { enum: ADVISORY_CATEGORIES }).notNull().default("fraud"),
    origin: text("origin", { enum: ADVISORY_ORIGINS }).notNull(),
    scenario_family: text("scenario_family"),
    title: text("title").notNull(),
    content: jsonb("content").notNull(),
    evidence: jsonb("evidence"),
    sources: jsonb("sources"),
    ai_meta: jsonb("ai_meta"),
    review_note: text("review_note"),
    created_by: text("created_by"),
    published_by: text("published_by"),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    published_at: timestamp("published_at", { withTimezone: true }),
    expires_at: timestamp("expires_at", { withTimezone: true }),
  },
  (table) => [
    check(
      "advisories_status_check",
      buildCheckConstraint(table.status, ADVISORY_STATUSES)
    ),
    check(
      "advisories_audience_check",
      buildCheckConstraint(table.audience, ADVISORY_AUDIENCES)
    ),
    check(
      "advisories_category_check",
      buildCheckConstraint(table.category, ADVISORY_CATEGORIES)
    ),
    check(
      "advisories_origin_check",
      buildCheckConstraint(table.origin, ADVISORY_ORIGINS)
    ),
    index("advisories_status_audience_published_idx").on(
      table.status,
      table.audience,
      table.published_at
    ),
  ]
).enableRLS();

export const DRILL_STATUSES = ["pending", "in_progress", "completed", "cancelled"] as const;

// Ngoại lệ chốt bài 02/12: chỉ admin tạo đợt, analyst nhận việc trong ứng dụng.
export const drillAssignments = pgTable(
  "drill_assignments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    scenario_version: text("scenario_version").notNull(),
    status: text("status", { enum: DRILL_STATUSES }).notNull().default("pending"),
    created_by: text("created_by").notNull(),
    created_at: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    started_at: timestamp("started_at", { withTimezone: true }),
    completed_at: timestamp("completed_at", { withTimezone: true }),
    result: jsonb("result"),
    is_synthetic: boolean("is_synthetic").notNull().default(true),
  },
  (table) => [
    check("drill_assignments_status_check", buildCheckConstraint(table.status, DRILL_STATUSES)),
    check("drill_assignments_synthetic_check", sql`${table.is_synthetic} = true`),
    index("drill_assignments_status_created_idx").on(table.status, table.created_at),
  ]
).enableRLS();

// TASK 036: owner-approved isolated Lab storage; never a business case or signal.
export const defenseTestRuns = pgTable("defense_test_runs", {
  id: uuid("id").primaryKey().defaultRandom(),
  created_by: text("created_by").notNull(),
  created_at: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  document: jsonb("document").notNull(),
  is_synthetic: boolean("is_synthetic").notNull().default(true),
}, table => [
  check("defense_test_runs_synthetic_check", sql`${table.is_synthetic} = true`),
  index("defense_test_runs_admin_created_idx").on(table.created_by, table.created_at),
]).enableRLS();

export const defenseProposals = pgTable("defense_proposals", {
  id: uuid("id").primaryKey().defaultRandom(),
  run_id: uuid("run_id").notNull().references(() => defenseTestRuns.id, { onDelete: "cascade" }),
  status: text("status").notNull().default("open"),
  created_at: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  document: jsonb("document").notNull(),
  is_synthetic: boolean("is_synthetic").notNull().default(true),
}, table => [
  check("defense_proposals_synthetic_check", sql`${table.is_synthetic} = true`),
  check("defense_proposals_status_check", sql`${table.status} IN ('open', 'reviewed', 'accepted', 'rejected', 'verified')`),
  index("defense_proposals_run_idx").on(table.run_id),
]).enableRLS();

// Internal support is separate from public scam reports and security telemetry.
export const helpdeskRequests = pgTable("helpdesk_requests", {
  id: uuid("id").primaryKey().defaultRandom(),
  reference: text("reference").notNull().unique(),
  source: text("source", { enum: ["internal", "security_alert", "drill"] }).notNull(),
  summary: text("summary").notNull(),
  priority: text("priority", { enum: ["low", "medium", "high"] }).notNull().default("medium"),
  status: text("status", { enum: ["open", "in_progress", "resolved"] }).notNull().default("open"),
  assignee: text("assignee"),
  security_alert_id: uuid("security_alert_id").references(() => securityAlerts.id),
  case_id: uuid("case_id").references(() => cases.id),
  created_at: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updated_at: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  is_synthetic: boolean("is_synthetic").notNull().default(true),
}, table => [
  check("helpdesk_requests_source_check", buildCheckConstraint(table.source, ["internal", "security_alert", "drill"])),
  check("helpdesk_requests_priority_check", buildCheckConstraint(table.priority, ["low", "medium", "high"])),
  check("helpdesk_requests_status_check", buildCheckConstraint(table.status, ["open", "in_progress", "resolved"])),
  check("helpdesk_requests_synthetic_check", sql`${table.is_synthetic} = true`),
  index("helpdesk_requests_status_created_idx").on(table.status, table.created_at),
]).enableRLS();

// One run contains many scenarios. Existing drill_assignments and Defense Lab remain intact.
export const securityDrillRuns = pgTable("security_drill_runs", {
  id: uuid("id").primaryKey().defaultRandom(),
  status: text("status", { enum: ["draft", "active", "completed", "ended"] }).notNull().default("draft"),
  created_by: text("created_by").notNull(),
  created_at: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  started_at: timestamp("started_at", { withTimezone: true }),
  ended_at: timestamp("ended_at", { withTimezone: true }),
  is_synthetic: boolean("is_synthetic").notNull().default(true),
}, table => [
  check("security_drill_runs_status_check", buildCheckConstraint(table.status, ["draft", "active", "completed", "ended"])),
  check("security_drill_runs_synthetic_check", sql`${table.is_synthetic} = true`),
  index("security_drill_runs_status_created_idx").on(table.status, table.created_at),
]).enableRLS();

// Ground truth is never selected by analyst-facing queries; database grants deny direct access.
export const securityDrillScenarios = pgTable("security_drill_scenarios", {
  id: uuid("id").primaryKey().defaultRandom(),
  run_id: uuid("run_id").notNull().references(() => securityDrillRuns.id),
  type: text("type", { enum: ["scam_report", "transfer_precheck", "security_event", "helpdesk"] }).notNull(),
  status: text("status", { enum: ["pending", "queued", "in_progress", "completed", "missed", "error"] }).notNull().default("pending"),
  input: jsonb("input").notNull(),
  ground_truth: jsonb("ground_truth").notNull(),
  detection: jsonb("detection"),
  ai_result: jsonb("ai_result"),
  drill_assignment_id: uuid("drill_assignment_id").references(() => drillAssignments.id),
  defense_run_id: uuid("defense_run_id").references(() => defenseTestRuns.id),
  helpdesk_request_id: uuid("helpdesk_request_id").references(() => helpdeskRequests.id),
  created_at: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  completed_at: timestamp("completed_at", { withTimezone: true }),
  is_synthetic: boolean("is_synthetic").notNull().default(true),
}, table => [
  check("security_drill_scenarios_type_check", buildCheckConstraint(table.type, ["scam_report", "transfer_precheck", "security_event", "helpdesk"])),
  check("security_drill_scenarios_status_check", buildCheckConstraint(table.status, ["pending", "queued", "in_progress", "completed", "missed", "error"])),
  check("security_drill_scenarios_synthetic_check", sql`${table.is_synthetic} = true`),
  index("security_drill_scenarios_run_status_idx").on(table.run_id, table.status),
]).enableRLS();
