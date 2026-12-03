import { generateStructured } from "@/lib/ai/adapter";
import { explainPrecheck, isExplanationSafe } from "@/lib/precheck/explain";
import { scorePrecheck } from "@/lib/precheck/score";
import { analyzeUrl, extractUrls, type UrlFinding } from "@/lib/precheck/url-check";
import type { DefenseFixture } from "./fixtures-schema";
import { AssessmentSchema, ResultSchema, type DefenseResult } from "./model";
import { digest } from "./identity";
import { evaluate } from "./evaluate";

export function errorResult(fixture: DefenseFixture, message: string, duration = 0): DefenseResult {
  return { fixture_id: fixture.id, fixture_hash: digest(fixture), fixture_version: fixture.version,
    status: "error", classification: "error", baseline: null, actual: null, missing_signals: [], extra_signals: [],
    ai_status: "not_requested", ai_reason: null, explanation: null, duration_ms: duration, error: message };
}

/** Production URL analysis and scoring with fixed synthetic intelligence; no operational API/DB calls. */
export function ruleAssessment(fixture: Pick<DefenseFixture, "input" | "intelligence">) {
  const findings: UrlFinding[] = [];
  const candidates = [fixture.input.link, ...extractUrls(fixture.input.memo)];
  for (const candidate of candidates) {
    if (!candidate || findings.length >= 3) continue;
    const finding = analyzeUrl(candidate, { assumeHostIfNoScheme: candidate === fixture.input.link });
    if (finding && !findings.some(item => item.host === finding.host)) findings.push(finding);
  }
  const intel = fixture.intelligence;
  return scorePrecheck(fixture.input, { available: intel.available, matched: intel.available && intel.recipient_confirmed }, findings,
    { available: intel.available, matched: findings.length > 0 && intel.available && intel.domain_confirmed });
}

export async function runFixture(fixture: DefenseFixture, mode: "rules" | "ai", timeoutMs = 40_000): Promise<DefenseResult> {
  const start = Date.now();
  const baseline = ruleAssessment(fixture);
  let aiStatus: DefenseResult["ai_status"] = "not_requested";
  let reason: string | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const work = async () => {
      const actual = mode === "rules" ? baseline : await explainPrecheck(fixture.input, baseline, {
        generateFn: async params => {
          // Only production input/signals reach AI; expected labels, rationale and fixture ID never do.
          aiStatus = "fallback"; reason = "provider_error";
          const response = await generateStructured({ schema: params.schema, system: params.system, input: params.user,
            cacheKey: `defense-lab:${digest({ system: params.system, input: params.user, model: process.env.GEMINI_MODEL })}`, timeoutMs: 15_000 });
          aiStatus = response.success ? (isExplanationSafe(response.data.explanation_vi) ? (response.cached ? "cached" : "success") : "fallback")
            : response.reason === "timeout" ? "timeout" : "fallback";
          reason = response.success ? aiStatus === "fallback" ? "unsafe_explanation" : null : response.reason ?? "provider_error";
          return response;
        },
      });
      const fallback = mode === "ai" && (aiStatus === "fallback" || aiStatus === "timeout");
      return ResultSchema.parse({ fixture_id: fixture.id, fixture_hash: digest(fixture), fixture_version: fixture.version,
        ...evaluate(fixture, actual, fallback), baseline: AssessmentSchema.parse(baseline), actual: AssessmentSchema.parse(actual),
        ai_status: aiStatus, ai_reason: reason,
        explanation: "explanation_vi" in actual ? actual.explanation_vi : null,
        duration_ms: Date.now() - start, error: null });
    };
    return await Promise.race([work(), new Promise<DefenseResult>(resolve => {
      timer = setTimeout(() => resolve({ ...errorResult(fixture, "Hết thời gian kiểm thử.", Date.now() - start),
        ai_status: mode === "ai" ? "timeout" : "not_requested", ai_reason: "timeout" }), timeoutMs);
    })]);
  } catch {
    return { ...errorResult(fixture, "Không thể thực thi tình huống; không ghi lỗi nội bộ.", Date.now() - start), baseline: AssessmentSchema.parse(baseline), ai_status: aiStatus, ai_reason: reason };
  } finally { if (timer) clearTimeout(timer); }
}
