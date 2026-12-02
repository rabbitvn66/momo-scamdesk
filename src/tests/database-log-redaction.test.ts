import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db/client", () => ({
  db: new Proxy({}, {
    get() { throw new Error("PRIVATE-DATABASE-URL-and-query-parameters"); },
  }),
}));

import { countOpenSecurityAlerts, listSecurityAlerts, getSecurityAlertById, updateSecurityAlertStatus, saveSecurityAlertAiNote } from "@/lib/db/queries/securityAlerts";
import { countNewSecurityReports, listSecurityReports, getSecurityReportById } from "@/lib/db/queries/securityReports";
import { countPendingAdvisories, listAdvisories, getAdvisoryById } from "@/lib/db/queries/advisories";
import { countDistinctEligibleCasesForEntity, setEntitiesLookupEligible, revokeAllCaseIndicators } from "@/lib/db/queries/indicators";
import { getPublicAlertsAggregate } from "@/lib/db/queries/alerts";
import { getOpsSummary } from "@/lib/db/queries/ops";
import { checkRateLimit } from "@/lib/ratelimit";

const id = "00000000-0000-4000-8000-000000000001";
afterEach(() => vi.restoreAllMocks());

describe("Database failures keep private connection and query content out of logs", () => {
  it.each([
    ["security count", () => countOpenSecurityAlerts()],
    ["security list", () => listSecurityAlerts()],
    ["security detail", () => getSecurityAlertById(id)],
    ["security mutation", () => updateSecurityAlertStatus(id, { status: "open" })],
    ["security note", () => saveSecurityAlertAiNote(id, {})],
    ["reports count", () => countNewSecurityReports()],
    ["reports list", () => listSecurityReports()],
    ["reports detail", () => getSecurityReportById(id)],
    ["advisory count", () => countPendingAdvisories()],
    ["advisory list", () => listAdvisories()],
    ["advisory detail", () => getAdvisoryById(id)],
    ["indicator count", () => countDistinctEligibleCasesForEntity("account", "DEMO-ACC-0012")],
    ["indicator mutation", () => setEntitiesLookupEligible(id, [id], false)],
    ["indicator revocation", () => revokeAllCaseIndicators(id)],
    ["public alerts", () => getPublicAlertsAggregate()],
    ["operations summary", () => getOpsSummary()],
    ["request rate limit", () => checkRateLimit("demo")],
  ] as const)("%s", async (_name, run) => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    await expect(run()).resolves.toBeDefined();
    expect(log).toHaveBeenCalled();
    expect(log.mock.calls.flat().join(" ")).not.toContain("PRIVATE-DATABASE");
    for (const call of log.mock.calls) expect(call).toHaveLength(1);
  });
});
