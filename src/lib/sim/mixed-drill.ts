import { randomInt, randomUUID } from "node:crypto";
import { z } from "zod";
import demoCasesRaw from "../../../data/seed/cases.demo.json";
import { generateStructured, type LLMResponse } from "@/lib/ai/adapter";
import { extractCaseDetails } from "@/lib/ai/extract";
import { TacticProfileSchema } from "@/lib/ai/schemas/tactic-profile";
import { compareFreeTextFields } from "@/lib/ai/compare";
import { compareEnumFields } from "@/lib/matching/fields";
import { buildSyntheticRarityMap } from "@/lib/matching/rarity";
import { assemblePairAssessment, hasAnyFreeTextField } from "@/lib/matching/pipeline";
import { MATCHING_CONFIG_V1 } from "@/lib/matching/config";
import { RED_BATCH_PROMPT } from "@/lib/ai/prompts/red-batch.v1";
import { DEFENSE_FIXTURES } from "@/lib/defense-lab/fixtures";
import { ruleAssessment } from "@/lib/defense-lab/runner";
import { classify } from "@/lib/defense-lab/evaluate";
import { explainPrecheck, isExplanationSafe } from "@/lib/precheck/explain";
import { SECURITY_RULES_V1, type SecurityRuleDefinition } from "@/lib/security/config";
import { evaluateRuleThreshold } from "@/lib/security/rules";
import { generateSecurityTriageNote, isSecurityNoteSafe } from "@/lib/security/explain";
import { MixedInputSchema, DetectionSchema, type MixedInput, type Detection, type Truth, type ReportCheckpoint } from "./mixed-drill-schema";

type CatalogEntry = { id: string; input: MixedInput; truth: Truth };
const transferCatalog: CatalogEntry[] = DEFENSE_FIXTURES.map(fixture => ({
  id: fixture.id,
  // Only input and synthetic intelligence cross the evaluator boundary. Expected labels stay separate.
  input: { kind: "transfer_precheck", input: fixture.input, intelligence: fixture.intelligence },
  truth: fixture.expected.truth,
}));
// Frozen independent labels for benign internal activity and suspicious aggregate event sequences.
// No real request, credential, target, URL, or executable payload is generated.
const securityCatalog: CatalogEntry[] = [
  { id: "DEMO-SEC-01", truth: "positive", input: { kind: "security_event", code: "sec_login_failed", event_count: 6, distinct_targets: 1 } },
  { id: "DEMO-SEC-02", truth: "positive", input: { kind: "security_event", code: "sec_upload_rejected", event_count: 5, distinct_targets: 0 } },
  { id: "DEMO-SEC-03", truth: "positive", input: { kind: "security_event", code: "sec_unauthorized_access", event_count: 6, distinct_targets: 3 } },
  { id: "DEMO-SEC-04", truth: "negative", input: { kind: "security_event", code: "sec_login_failed", event_count: 1, distinct_targets: 1 } },
  { id: "DEMO-SEC-05", truth: "negative", input: { kind: "security_event", code: "sec_upload_rejected", event_count: 1, distinct_targets: 0 } },
  { id: "DEMO-SEC-06", truth: "negative", input: { kind: "security_event", code: "sec_unauthorized_access", event_count: 1, distinct_targets: 1 } },
];
const demoCases = z.array(z.object({ id: z.string().uuid(), raw_text: z.string(), tactic_profile: TacticProfileSchema }).passthrough()).parse(demoCasesRaw);
const reference = demoCases.find(item => item.id.endsWith("201"));
if (!reference) throw new Error("Thiếu hồ sơ đối chứng giả lập.");
const reportCatalog: CatalogEntry[] = [
  ...([ ["202", "positive"], ["203", "positive"], ["210", "negative"], ["216", "negative"] ] as const).map(([suffix, truth]) => {
    const report = demoCases.find(item => item.id.endsWith(suffix));
    if (!report) throw new Error("Thiếu báo cáo giả lập được duyệt.");
    return { id: `DEMO-REPORT-${suffix}`, truth,
      input: { kind: "scam_report" as const, is_synthetic: true as const, raw_text: report.raw_text, reference_profile: reference.tactic_profile } };
  }),
];
export const MixedGroupSchema = z.enum(["helpdesk", "transfer_precheck", "security_event", "scam_report"]);
export type MixedGroup = z.infer<typeof MixedGroupSchema>;
const selectSchema = z.object({ ids: z.array(z.string().max(40)).min(1).max(5) }).strict();
export async function generateMixedPlan(types: Exclude<MixedGroup, "helpdesk">[]) {
  if (types.length < 1 || types.length > 5) throw new Error("Đợt cần 1–5 tình huống phân tích.");
  const occurrences: Record<string, number> = {};
  const slots = types.map(type => {
    const index = occurrences[type] ?? 0;
    occurrences[type] = index + 1;
    if (type === "scam_report") return reportCatalog.filter(item => item.truth === (index % 2 === 0 ? "positive" : "negative"));
    const catalog = type === "security_event" ? securityCatalog : transferCatalog;
    const labeled = catalog.filter(item => item.truth === (index % 2 === 0 ? "positive" : "negative"));
    // The first transfer exercise covers an alert the current rules actually emit.
    // Later positive slots still include AI-dependent cases so misses remain observable.
    return type === "transfer_precheck" && index === 0
      ? labeled.filter(item => item.input.kind === "transfer_precheck" && ruleAssessment(item.input).level !== "low")
      : labeled;
  });
  const response = await generateStructured({ schema: selectSchema, system: RED_BATCH_PROMPT,
    input: JSON.stringify({ slots: slots.map(slot => ({ allowed_ids: slot.map(item => item.id) })) }),
    cacheKey: "drill-batch:" + randomUUID(), timeoutMs: 10000 });
  const checked = response.success ? selectSchema.safeParse(response.data) : null;
  const ids = checked?.success ? checked.data.ids : [];
  const valid = ids.length === slots.length && new Set(ids).size === ids.length && ids.every((id, i) => slots[i].some(item => item.id === id));
  const used = new Set<string>();
  const selected = slots.map((slot, i) => {
    const available = slot.filter(item => !used.has(item.id));
    if (!available.length) throw new Error("Danh mục không đủ biến thể khác nhau cho lựa chọn này.");
    const entry = valid ? slot.find(item => item.id === ids[i])! : available[randomInt(available.length)];
    used.add(entry.id);
    return entry;
  });
  return { entries: selected.map(entry => ({ input: MixedInputSchema.parse(entry.input), truth: entry.truth, fixtureId: entry.id })),
    aiStatus: valid && response.success ? (response.cached ? "cached" : "success") : "fallback",
    reason: valid ? null : response.success ? "invalid_output" : response.reason ?? "provider_error" } as const;
}

function aiStatus<T>(response: LLMResponse<T>, safe: boolean): Detection["ai_status"] {
  return response.success ? safe ? response.cached ? "cached" : "success" : "fallback" : response.reason === "timeout" ? "timeout" : "fallback";
}
function aiReason<T>(response: LLMResponse<T>, safe: boolean) {
  return response.success ? safe ? null : "unsafe_explanation" : response.reason ?? "provider_error";
}

function stepStatus<T>(response: LLMResponse<T> | null): NonNullable<Detection["ai_steps"]>["extraction"] {
  if (!response) return "not_requested";
  return response.success ? response.cached ? "cached" : "success" : response.reason === "no_api_key" ? "fallback" : response.reason ?? "provider_error";
}

function aggregateReportStatus(steps: NonNullable<Detection["ai_steps"]>): Detection["ai_status"] {
  if (steps.extraction === "timeout" || steps.comparison === "timeout") return "timeout";
  if ([steps.extraction, steps.comparison].some(status => !["success", "cached", "not_requested"].includes(status))) return "fallback";
  return steps.extraction === "cached" || steps.comparison === "cached" ? "cached" : "success";
}

/** Blue receives only validated input; never receives expected truth, rubric, or fixture ID. */
export async function evaluateMixedInput(raw: unknown, scope: string, options?: {
  checkpoint?: ReportCheckpoint;
  onCheckpoint?: (checkpoint: ReportCheckpoint) => Promise<void>;
}): Promise<Detection> {
  const started = Date.now();
  const input = MixedInputSchema.parse(raw);
  if (input.kind === "scam_report") {
    let extractionStep: NonNullable<Detection["ai_steps"]>["extraction"] = options?.checkpoint?.extraction.status ?? "not_requested";
    let comparisonStep: NonNullable<Detection["ai_steps"]>["comparison"] = "not_requested";
    let extractionReason: string | null = null;
    let comparisonReason: string | null = null;
    const extracted = options?.checkpoint ? { result: options.checkpoint.extraction.result } :
      await extractCaseDetails({ rawText: input.raw_text, auditScope: "security_drill", cacheKey: scope + ":extract",
        timeoutMs: 12_000, onResponse: response => { extractionStep = stepStatus(response);
          extractionReason = response.success ? null : response.reason ?? "provider_error"; } });
    if (!extracted) return DetectionSchema.parse({ execution: "done", detected: false, severity: "low",
      summary: "Chưa thể trích xuất báo cáo; cần kiểm tra lại khi AI khả dụng.", evidence: [],
      ai_status: aggregateReportStatus({ extraction: extractionStep, comparison: comparisonStep }),
      ai_reason: extractionReason ?? extractionStep, ai_steps: { extraction: extractionStep, comparison: comparisonStep }, engine: "case_extraction",
      evaluation_status: "inconclusive", duration_ms: Date.now() - started });
    if (!options?.checkpoint) await options?.onCheckpoint?.({ extraction: { result: extracted.result,
      status: extractionStep === "not_requested" ? "success" : extractionStep } });
    const enumFields = compareEnumFields(extracted.result.tactic_profile, input.reference_profile);
    const compareNeeded = hasAnyFreeTextField(extracted.result.tactic_profile) && hasAnyFreeTextField(input.reference_profile);
    const freeText = compareNeeded ? await compareFreeTextFields(extracted.result.tactic_profile, input.reference_profile,
      { auditScope: "security_drill", cacheKey: scope, timeoutMs: 12_000,
        onResponse: response => { comparisonStep = stepStatus(response);
          comparisonReason = response.success ? null : response.reason ?? "provider_error"; } }) : null;
    const corpus = demoCases.filter(item => item.is_synthetic).map(item => item.tactic_profile);
    const pair = assemblePairAssessment(enumFields, freeText,
      buildSyntheticRarityMap(extracted.result.tactic_profile, corpus));
    const fields = pair.fieldResults;
    const supportedMatches = fields.filter(field => (field.status === "match" || field.status === "partial_match") && field.evidence_a && field.evidence_b);
    const supportedDifferences = fields.filter(field => field.status === "different" && field.evidence_a && field.evidence_b);
    const enoughEvidence = supportedMatches.length >= 2 || supportedDifferences.length >= 2;
    const inconclusive = (compareNeeded && !freeText) || !enoughEvidence;
    const suspected = !inconclusive && pair.score >= MATCHING_CONFIG_V1.t_suspect && supportedMatches.length >= 2;
    const steps = { extraction: extractionStep, comparison: comparisonStep };
    return DetectionSchema.parse({ execution: "done", detected: suspected, severity: suspected ? "medium" : "low",
      summary: `Báo cáo: ${extracted.result.summary} Mức tương đồng thủ đoạn: ${(pair.score * 100).toFixed(1)}%. Đây không phải kết luận cùng đối tượng; chuyên viên cần kiểm tra bằng chứng liên kết.`,
      evidence: fields.filter(field => field.status !== "unknown").map(field => field.reason).slice(0, 16),
      counter_evidence: pair.counterEvidence,
      tactic_similarity: inconclusive ? "insufficient_evidence" : suspected ? "suspected" : "different",
      ai_status: aggregateReportStatus(steps), ai_reason: compareNeeded && !freeText ? comparisonReason ?? comparisonStep : null, ai_steps: steps,
      evaluation_status: inconclusive ? "inconclusive" : "evaluated",
      engine: "case_extraction", duration_ms: Date.now() - started });
  }
  if (input.kind === "transfer_precheck") {
    const baseline = ruleAssessment(input);
    let status: Detection["ai_status"] = "fallback";
    let reason: string | null = "provider_error";
    let validSignals = false;
    const enhanced = await explainPrecheck(input.input, baseline, { generateFn: async params => {
      const response = await generateStructured({ system: params.system, input: params.user, schema: params.schema,
        auditScope: "security_drill", cacheKey: scope, timeoutMs: 10000 });
      const safe = response.success && isExplanationSafe(response.data.explanation_vi);
      validSignals = response.success;
      status = aiStatus(response, safe); reason = aiReason(response, safe);
      return response;
    } });
    const actual = validSignals ? enhanced : baseline;
    return DetectionSchema.parse({ execution: "done", detected: actual.level !== "low", severity: actual.level,
      summary: validSignals ? enhanced.explanation_vi : "Đánh giá theo các tín hiệu quy tắc. Cần chuyên viên đối chiếu bằng chứng.",
      evidence: [`Số tiền: ${input.input.amount_vnd.toLocaleString("vi-VN")} đồng`, `Người nhận: ${input.input.recipient}`,
        ...actual.signals.map(signal => signal.reason_vi), ...(input.input.memo ? [input.input.memo] : [])],
      ai_status: status, ai_reason: reason, engine: "precheck", duration_ms: Date.now() - started });
  }
  const countsByCode = { [input.code]: input.event_count };
  const rules: readonly SecurityRuleDefinition[] = SECURITY_RULES_V1.rules;
  const matches = rules.filter(rule => rule.source_codes.includes(input.code)).map(rule => ({
    rule, trigger: evaluateRuleThreshold(rule, { eventCount: input.event_count, distinctTargets: input.distinct_targets, countsByCode }),
  })).filter(item => item.trigger !== null);
  const match = matches[0];
  if (!match || !match.trigger) return DetectionSchema.parse({ execution: "done", detected: false, severity: "low",
    summary: "Không ghi nhận cảnh báo từ luật đang áp dụng.", evidence: [], ai_status: "not_requested", ai_reason: null,
    engine: "security_rules", duration_ms: Date.now() - started });
  let status: Detection["ai_status"] = "fallback";
  let reason: string | null = "provider_error";
  const note = await generateSecurityTriageNote({ rule_code: match.rule.rule_code, severity: match.trigger.severity,
    event_count: input.event_count, summary_stats: { window_minutes: match.rule.window_minutes,
      distinct_targets: input.distinct_targets, counts_by_code: countsByCode } }, { generateFn: async params => {
    const response = await generateStructured({ ...params, auditScope: "security_drill", cacheKey: scope, timeoutMs: 10000 });
    const safe = response.success && isSecurityNoteSafe(response.data.summary_vi);
    status = aiStatus(response, safe); reason = aiReason(response, safe); return response;
  } });
  const accepted = (status as Detection["ai_status"]) === "success" || (status as Detection["ai_status"]) === "cached";
  return DetectionSchema.parse({ execution: "done", detected: true, severity: match.trigger.severity,
    summary: accepted ? note.summary_vi : match.rule.label_vi + ". Cần đối chiếu nhật ký và kiểm tra cấu hình liên quan.",
    evidence: [match.rule.label_vi, `${input.event_count} sự kiện trong cửa sổ theo dõi.`],
    ai_status: status, ai_reason: reason, engine: "security_rules", duration_ms: Date.now() - started });
}

/** Classification is performed only after execution, with frozen independent ground truth. */
export function classifyDetection(truth: Truth, detection: Detection) {
  if (detection.evaluation_status === "inconclusive") return "inconclusive";
  return classify(truth, detection.detected ? "medium" : "low");
}
