import { execFileSync } from "node:child_process";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { z } from "zod";
import { scorePrecheck } from "../src/lib/precheck/score";
import { PRECHECK_CONFIG_V1 } from "../src/lib/precheck/config";
import { analyzeUrl, type UrlFinding } from "../src/lib/precheck/url-check";
import { PrecheckInputSchema } from "../src/lib/precheck/types";
import { SECURITY_RULES_V1, SECURITY_EVENT_CODES } from "../src/lib/security/config";
import { computeBucket, evaluateRuleThreshold } from "../src/lib/security/rules";

const metadata = {
  dataset_version: z.string(),
  labeled_by: z.string(),
  labeled_before_run: z.literal(true),
};
const precheckCase = z.object({
  id: z.string(), amount_vnd: z.number().optional(), typical_amount_vnd: z.number().nullable().optional(),
  first_time_recipient: z.boolean().optional(), guided_by_third_party: z.boolean().optional(),
  memo: z.string().optional(), intel_matched: z.boolean().optional(), intel_available: z.boolean().optional(),
  url_confirmed: z.boolean().optional(), url_signals: z.array(z.string()).optional(),
  expected_level: z.enum(["low", "medium", "high"]), expected_signals: z.array(z.string()),
});
const precheckData = z.object({ ...metadata, defaults: precheckCase.omit({ id: true, expected_level: true, expected_signals: true }), cases: z.array(precheckCase).min(60) });
const urlData = z.object({ ...metadata, shorteners: z.array(z.string()), cases: z.array(z.object({
  id: z.string(), value: z.string(), assume_host: z.boolean().optional(),
  expected_host: z.string().nullable(), expected_signals: z.array(z.string()),
})).min(40) });
const securityData = z.object({ ...metadata, default_now: z.string().datetime(), cases: z.array(z.object({
  id: z.string(), now: z.string().datetime().optional(), events: z.array(z.object({
    code: z.enum(SECURITY_EVENT_CODES), count: z.number().int().nonnegative(),
    age_minutes: z.number().nonnegative().optional(), distinct_targets: z.number().int().nonnegative().optional(),
  })), expected_alerts: z.array(z.object({ rule_code: z.string(), severity: z.enum(["low", "medium", "high"]) })),
})).min(25) });

function readDataset<T>(file: string, schema: z.ZodType<T>): T {
  return schema.parse(JSON.parse(readFileSync(resolve(file), "utf8")));
}

type CaseResult = { id: string; expected: unknown; actual: unknown; match: boolean; note?: string };
type SuiteResult = { dataset_version: string; config_version: string; total: number; matched: number; mismatches: CaseResult[] };
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export function runRuleRegression() {
  const precheck = readDataset("data/eval/precheck-regression.json", precheckData);
  const urls = readDataset("data/eval/url-regression.json", urlData);
  const security = readDataset("data/eval/security-rules-regression.json", securityData);
  const pResults: CaseResult[] = [];
  const matrix: Record<string, Record<string, number>> = {
    low: { low: 0, medium: 0, high: 0 }, medium: { low: 0, medium: 0, high: 0 }, high: { low: 0, medium: 0, high: 0 },
  };
  for (const item of precheck.cases) {
    const data = { ...precheck.defaults, ...item };
    const input = PrecheckInputSchema.parse({
      recipient: data.intel_matched ? "DEMO-ACC-0301" : `DEMO-ACC-${item.id}`,
      amount_vnd: data.amount_vnd, memo: data.memo,
      context: { typical_amount_vnd: data.typical_amount_vnd, first_time_recipient: data.first_time_recipient, guided_by_third_party: data.guided_by_third_party },
    });
    const findings: UrlFinding[] = data.url_signals ? [{ host: "signal.example", signals: data.url_signals }] : [];
    const actualResult = scorePrecheck(input, { available: data.intel_available ?? true, matched: data.intel_matched ?? false }, findings,
      data.url_confirmed ? { available: true, matched: true } : undefined);
    const expected = { level: item.expected_level, signals: item.expected_signals };
    const actual = { level: actualResult.level, signals: actualResult.signals.map((s) => s.code) };
    matrix[item.expected_level][actualResult.level] += 1;
    pResults.push({ id: item.id, expected, actual, match: same(expected, actual) });
  }
  const uResults: CaseResult[] = urls.cases.map((item) => {
    const finding = analyzeUrl(item.value, { assumeHostIfNoScheme: item.assume_host, shorteners: new Set(urls.shorteners) });
    const expected = { host: item.expected_host, signals: item.expected_signals };
    const actual = { host: finding?.host ?? null, signals: finding?.signals ?? [] };
    return { id: item.id, expected, actual, match: same(expected, actual) };
  });
  const sResults: CaseResult[] = security.cases.map((item) => {
    const now = new Date(item.now ?? security.default_now);
    const expanded = item.events.flatMap((group) => Array.from({ length: group.count }, (_, i) => ({
      code: group.code, at: new Date(now.getTime() - (group.age_minutes ?? 0) * 60_000),
      target: group.distinct_targets ? `DEMO-TARGET-${i % group.distinct_targets}` : null,
    })));
    const actual = SECURITY_RULES_V1.rules.flatMap((rule) => {
      const start = now.getTime() - rule.window_minutes * 60_000;
      const rows = expanded.filter((e) => (rule.source_codes as readonly string[]).includes(e.code) && e.at.getTime() >= start);
      const countsByCode: Record<string, number> = {};
      for (const row of rows) countsByCode[row.code] = (countsByCode[row.code] ?? 0) + 1;
      const result = evaluateRuleThreshold(rule, { eventCount: rows.length, distinctTargets: new Set(rows.map((e) => e.target).filter(Boolean)).size, countsByCode });
      return result ? [{ rule_code: rule.rule_code, severity: result.severity }] : [];
    });
    const expected = item.expected_alerts;
    return { id: item.id, expected, actual, match: same(expected, actual), note: `bucket_10m=${computeBucket(now, 10)}` };
  });
  const suite = (results: CaseResult[], datasetVersion: string, configVersion: string): SuiteResult => ({
    dataset_version: datasetVersion, config_version: configVersion, total: results.length,
    matched: results.filter((r) => r.match).length, mismatches: results.filter((r) => !r.match),
  });
  return { banner: "HỒI QUY SO VỚI ĐẶC TẢ, KHÔNG PHẢI ĐỘ CHÍNH XÁC THỰC TẾ",
    precheck: suite(pResults, precheck.dataset_version, PRECHECK_CONFIG_V1.config_version),
    url: suite(uResults, urls.dataset_version, PRECHECK_CONFIG_V1.config_version),
    security: suite(sResults, security.dataset_version, SECURITY_RULES_V1.config_version), matrix };
}

if (process.argv[1]?.endsWith("regression-rules.ts")) {
  const result = runRuleRegression();
  const commit = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
  const report = { ...result, commit, run_at_utc: new Date().toISOString() };
  const lines = [result.banner, ...(["precheck", "url", "security"] as const).map((key) => `${key}: ${result[key].matched}/${result[key].total} khớp; ${result[key].mismatches.length} không khớp`),
    "Ma trận Precheck (kỳ vọng → thực tế):", JSON.stringify(result.matrix),
    ...(["precheck", "url", "security"] as const).flatMap((key) => result[key].mismatches.map((m) => `${key}/${m.id}: expected=${JSON.stringify(m.expected)} actual=${JSON.stringify(m.actual)}`))];
  process.stdout.write(lines.join("\n") + "\n");
  mkdirSync("reports", { recursive: true });
  writeFileSync("reports/rules-regression.json", JSON.stringify(report, null, 2) + "\n");
  writeFileSync("reports/rules-regression.md", `# Hồi quy luật xác định\n\n${result.banner}\n\nCommit: \`${commit}\`; chạy UTC: ${report.run_at_utc}.\nConfig: Precheck ${result.precheck.config_version}; URL ${result.url.config_version}; bảo mật ${result.security.config_version}.\n\n${lines.slice(1).map((line) => `- ${line}`).join("\n")}\n\n## Câu hỏi đặc tả\n\nU30: nhãn ban đầu kỳ vọng host sau dấu gạch chéo ngược là userinfo. URL parser hiện hành chuẩn hóa \\ thành dấu phân cách đường dẫn và trả host safe.example. Đây là nhãn sai hoặc đặc tả chưa rõ, không có bằng chứng là lỗi code. Giữ nguyên nhãn v1 và baseline 1; nếu đổi nhãn phải bump phiên bản và commit riêng.\n`);
}
