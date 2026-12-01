import { afterEach, expect, it, vi } from "vitest";

vi.mock("@/lib/db/client", () => ({ db: {
  select: () => ({ from: () => ({ where: () => Promise.reject(new Error("DEMO-private-query")) }) }),
} }));
vi.mock("@/lib/db/queries/audit", () => ({
  logAuditEvent: () => Promise.reject(new Error("DEMO-private-query")),
}));

import { audit } from "@/lib/audit";
import { recordSecurityEvent } from "@/lib/security/events";

afterEach(() => vi.restoreAllMocks());

it("audit failure stays non-fatal and does not log raw database errors", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
  await expect(audit({ actor: "system", action: "DEMO", targetType: "case", targetId: "DEMO" })).resolves.toBeUndefined();
  expect(log).toHaveBeenCalled();
  expect(log.mock.calls.flat().map(String).join(" ")).not.toContain("DEMO-private-query");
});

it("security event and rule failures do not log raw database errors", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
  await expect(recordSecurityEvent({ code: "sec_indicator_probe", ipHash: "DEMO-hash" })).resolves.toBeUndefined();
  expect(log).toHaveBeenCalled();
  expect(log.mock.calls.flat().map(String).join(" ")).not.toContain("DEMO-private-query");
});
