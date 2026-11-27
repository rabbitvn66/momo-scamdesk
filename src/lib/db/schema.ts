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
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType() {
    return "bytea";
  },
});

/**
 * @file schema.ts
 * @description Định nghĩa lược đồ cơ sở dữ liệu Postgres (Supabase) bằng Drizzle ORM theo docs/08_data_design.md.
 */

// Bảng ca báo cáo
export const cases = pgTable("cases", {
  id: uuid("id").primaryKey().defaultRandom(),
  access_token: text("access_token"),
  source: text("source", { enum: ["reporter", "seed", "sim"] }).notNull().default("reporter"),
  is_synthetic: boolean("is_synthetic").notNull().default(true),
  status: text("status", {
    enum: ["processing", "needs_confirmation", "ready", "in_progress", "closed", "degraded"],
  }).notNull().default("processing"),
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
  outcome: text("outcome", { enum: ["confirmed_scam", "not_scam", "unknown"] }),
  prompt_version: text("prompt_version"),
  model_name: text("model_name"),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updated_at: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  closed_at: timestamp("closed_at", { withTimezone: true }),
});

// Bảng tệp đính kèm (ảnh đã nén lưu dạng bytea)
export const caseFiles = pgTable("case_files", {
  id: uuid("id").primaryKey().defaultRandom(),
  case_id: uuid("case_id").references(() => cases.id, { onDelete: "cascade" }),
  mime_type: text("mime_type").notNull(),
  size_bytes: integer("size_bytes").notNull(),
  data: bytea("data"),
  delete_after: timestamp("delete_after", { withTimezone: true }),
  deleted_at: timestamp("deleted_at", { withTimezone: true }),
});

// Bảng định danh trích xuất
export const entities = pgTable(
  "entities",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    case_id: uuid("case_id").references(() => cases.id, { onDelete: "cascade" }),
    type: text("type", { enum: ["account", "phone", "url", "domain"] }).notNull(),
    value_normalized: text("value_normalized").notNull(),
    value_masked: text("value_masked").notNull(),
    bank: text("bank"),
    needs_confirmation: boolean("needs_confirmation").default(false),
    confirmed_by: text("confirmed_by", { enum: ["reporter", "analyst"] }),
    lookup_eligible: boolean("lookup_eligible").default(false),
  },
  (table) => [
    index("entities_type_value_idx").on(table.type, table.value_normalized),
  ]
);

// Bảng tham chiếu bằng chứng
export const evidenceRefs = pgTable("evidence_refs", {
  id: uuid("id").primaryKey().defaultRandom(),
  case_id: uuid("case_id").references(() => cases.id, { onDelete: "cascade" }),
  field_path: text("field_path").notNull(),
  source: text("source", { enum: ["text", "file"] }).notNull(),
  file_id: uuid("file_id"),
  excerpt: text("excerpt"),
  provenance: text("provenance", { enum: ["in_material", "reporter_statement", "inferred"] }).notNull(),
  level: text("level", { enum: ["high", "medium", "low"] }).notNull(),
  verified_verbatim: boolean("verified_verbatim"),
});

// Bảng liên kết giữa các ca
export const caseLinks = pgTable(
  "case_links",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    case_a: uuid("case_a").references(() => cases.id, { onDelete: "cascade" }).notNull(),
    case_b: uuid("case_b").references(() => cases.id, { onDelete: "cascade" }).notNull(),
    status: text("status", {
      enum: ["suspected_link", "confirmed_link", "rejected_link", "removed_link"],
    }).notNull().default("suspected_link"),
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
  ]
);

// Bảng gói đề nghị hành động
export const ownerActionPackages = pgTable("owner_action_packages", {
  id: uuid("id").primaryKey().defaultRandom(),
  case_id: uuid("case_id").references(() => cases.id, { onDelete: "cascade" }).notNull(),
  recipient: text("recipient", { enum: ["risk_lead", "legal"] }).notNull(),
  template_id: text("template_id").notNull(),
  template_label: text("template_label").default("illustrative"),
  content: jsonb("content").notNull(),
  missing_fields: jsonb("missing_fields"),
  redactions: jsonb("redactions"),
  status: text("status", { enum: ["draft", "reviewed", "exported"] }).notNull().default("draft"),
  created_by: text("created_by").notNull(),
  reviewed_by: text("reviewed_by"),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

// Bảng nhật ký kiểm toán (Audit Events)
export const auditEvents = pgTable("audit_events", {
  id: uuid("id").primaryKey().defaultRandom(),
  actor: text("actor", { enum: ["ai", "analyst", "reporter", "system"] }).notNull(),
  action: text("action").notNull(),
  target_type: text("target_type").notNull(),
  target_id: text("target_id").notNull(),
  detail: jsonb("detail"),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

// Cache AI
export const aiCache = pgTable("ai_cache", {
  key: text("key").primaryKey(),
  response: jsonb("response").notNull(),
  prompt_version: text("prompt_version"),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

// Rate Limits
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
);

// Simulator
export const simCampaigns = pgTable("sim_campaigns", {
  id: text("id").primaryKey(),
  scenario_family: text("scenario_family").notNull(),
  definition: jsonb("definition").notNull(),
  generator_version: text("generator_version").notNull(),
  created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const simVariants = pgTable("sim_variants", {
  id: uuid("id").primaryKey().defaultRandom(),
  campaign_id: text("campaign_id").references(() => simCampaigns.id),
  case_id: uuid("case_id").references(() => cases.id),
  variant_type: text("variant_type", {
    enum: ["base", "hard_positive", "hard_negative", "easy_negative"],
  }).notNull(),
  seed: integer("seed").notNull(),
  generator_version: text("generator_version").notNull(),
});

// Bộ đánh giá
export const evalPairs = pgTable("eval_pairs", {
  id: uuid("id").primaryKey().defaultRandom(),
  case_a: uuid("case_a").references(() => cases.id),
  case_b: uuid("case_b").references(() => cases.id),
  label: text("label", { enum: ["same_campaign", "different_campaign", "uncertain"] }).notNull(),
  pair_type: text("pair_type").notNull(),
  split: text("split", { enum: ["dev", "holdout"] }).notNull(),
  labeled_by: text("labeled_by").notNull(),
  labeled_at: timestamp("labeled_at", { withTimezone: true }).defaultNow().notNull(),
  dataset_version: text("dataset_version").notNull(),
  notes: text("notes"),
});
