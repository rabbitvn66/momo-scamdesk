import type { Page } from "@playwright/test";

export function precheckResponse(level: "low" | "medium" | "high") {
  return {
    level, score: level === "high" ? 100 : level === "medium" ? 35 : 0,
    signals: [], config_version: "precheck_config_v2", illustrative: true,
    intel_available: true, degraded: true, explanation_vi: "Giải thích mẫu cho giao dịch synthetic.",
    friction: [], url_findings: [{ host_defanged: "demo[.]example", signals: ["url_not_https"] }],
  };
}

export async function fillPrecheck(page: Page) {
  await page.locator("#recipient").fill("DEMO-ACC-0301");
  await page.locator("#amount_vnd").fill("1000000");
  await page.getByRole("button", { name: "Kiểm tra rủi ro (mô phỏng)" }).click();
}
