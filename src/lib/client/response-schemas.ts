import { z } from "zod";

export const ReporterReviewSchema = z.object({
  summary: z.string().nullable(), status: z.string(),
  entities: z.array(z.object({
    id: z.string(), type: z.string(), value: z.string(), bank: z.string().nullable(),
    needs_confirmation: z.boolean(),
  })),
  needs_confirmation_fields: z.array(z.string()), degraded: z.boolean(), notices: z.array(z.string()),
  amount_vnd: z.number().nullable().optional(), transaction_time: z.string().nullable().optional(),
});

export const PrecheckResponseSchema = z.object({
  assessment_token: z.string().min(1).optional(),
  level: z.enum(["low", "medium", "high"]), score: z.number(),
  signals: z.array(z.object({ code: z.string(), points: z.number(), reason_vi: z.string() })),
  config_version: z.string(), illustrative: z.literal(true), intel_available: z.boolean(),
  matched_scenario_family: z.string().optional(),
  url_findings: z.array(z.object({ host_defanged: z.string(), signals: z.array(z.string()) })).optional(),
  friction: z.array(z.object({
    type: z.enum(["reminder", "countdown", "pause", "refer", "confirm_risk"]),
    label_vi: z.string(), description_vi: z.string(), countdown_seconds: z.number().optional(),
  })),
  explanation_vi: z.string().optional(), degraded: z.boolean().optional(),
});
