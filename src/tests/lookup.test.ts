import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { POST } from "@/app/api/lookup/route";
import { hasEligibleIndicator } from "@/lib/db/queries/entities";
import { checkRateLimit, hashIp } from "@/lib/ratelimit";
import { generateStructured } from "@/lib/ai/adapter";
import { LookupInputSchema, lookupCandidates, LOOKUP_NOTICE } from "@/lib/lookup/model";
import { recordSecurityEvent, computeTargetHash } from "@/lib/security/events";
import { lookupConfirmedDomain } from "@/lib/db/queries/precheck";

vi.mock("@/lib/db/queries/entities", () => ({ hasEligibleIndicator: vi.fn() }));
vi.mock("@/lib/ratelimit", () => ({ hashIp: vi.fn(() => "DEMO-HASH"), checkRateLimit: vi.fn() }));
vi.mock("@/lib/ai/adapter", () => ({ generateStructured: vi.fn() }));
vi.mock("@/lib/security/events", () => ({ recordSecurityEvent: vi.fn(), computeTargetHash: vi.fn(() => "DEMO-TARGET-HASH") }));
vi.mock("@/lib/db/queries/precheck", () => ({ lookupConfirmedDomain: vi.fn() }));

beforeEach(() => {
  vi.mocked(hasEligibleIndicator).mockResolvedValue(false);
  vi.mocked(recordSecurityEvent).mockResolvedValue(undefined);
  vi.mocked(lookupConfirmedDomain).mockResolvedValue({ available: true, matched: false });
  vi.mocked(checkRateLimit).mockResolvedValue({
    allowed: true,
    remaining: 10,
    resetAt: new Date(Date.now() + 60000),
  });
});
afterEach(() => {
  expect(generateStructured).not.toHaveBeenCalled();
  vi.clearAllMocks();
});
const request = (body: unknown) =>
  POST(
    new NextRequest("http://localhost/api/lookup", {
      method: "POST",
      headers: { "x-forwarded-for": "192.0.2.12, 192.0.2.13" },
      body: JSON.stringify(body),
    })
  );

describe("lookup validation and normalization", () => {
  it("reuses account, phone and domain normalization without fuzzy matching", () => {
    expect(
      lookupCandidates(LookupInputSchema.parse({ identifier: " demo-acc-0012 ", type: "account" }))
    ).toEqual([{ type: "account", normalized: "DEMO-ACC-0012" }]);
    expect(lookupCandidates({ identifier: "https://demo.example/path", type: "domain" })).toEqual([
      { type: "domain", normalized: "demo.example" },
    ]);
    expect(lookupCandidates({ identifier: "DEMO-PHONE-0007", type: "phone" })).toEqual([
      { type: "phone", normalized: "DEMO-PHONE-0007" },
    ]);
    expect(lookupCandidates({ identifier: "?", type: "phone" })).toEqual([]);
  });
  it.each([
    {},
    { identifier: " " },
    { identifier: "x".repeat(513) },
    { identifier: "DEMO-ACC-01", type: "email" },
    { identifier: "DEMO-ACC-01", case_id: "DEMO-PRIVATE" },
  ])("rejects invalid request %j", async (input) => {
    expect((await request(input)).status).toBe(400);
    expect(hasEligibleIndicator).not.toHaveBeenCalled();
  });
});

describe("lookup API", () => {
  it("returns a confirmed indicator without exposing case details or echoing input", async () => {
    vi.mocked(hasEligibleIndicator).mockResolvedValue(true);
    const response = await request({ identifier: "DEMO-ACC-0012", type: "account" });
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body).toEqual({
      result: "known_confirmed_indicator",
      notice: LOOKUP_NOTICE,
      is_synthetic: true,
    });
    expect(JSON.stringify(body)).not.toContain("DEMO-ACC-0012");
    expect(hashIp).toHaveBeenCalledWith("192.0.2.12");
    expect(checkRateLimit).toHaveBeenCalledWith("lookup:DEMO-HASH");
  });
  it("keeps identifier-only input compatible and warns that no match is not safety", async () => {
    const response = await request({ identifier: "DEMO-ACC-UNLISTED" });
    expect(await response.json()).toMatchObject({
      result: "no_confirmed_match",
      notice: expect.stringContaining("Không có kết quả ≠ an toàn"),
    });
  });
  it("rate limits before querying indicators and includes Retry-After", async () => {
    vi.mocked(checkRateLimit).mockResolvedValue({
      allowed: false,
      remaining: 0,
      resetAt: new Date(Date.now() + 60000),
    });
    const response = await request({ identifier: "DEMO-ACC-0012" });
    expect(response.status).toBe(429);
    expect(Number(response.headers.get("Retry-After"))).toBeGreaterThan(0);
    expect(await response.json()).toMatchObject({
      result: "temporarily_unavailable",
      error: { code: "rate_limited" },
    });
    expect(hasEligibleIndicator).not.toHaveBeenCalled();
  });
  it("returns unavailable on DB failure without pretending there is no match", async () => {
    vi.mocked(hasEligibleIndicator).mockRejectedValue(new Error("DEMO-PRIVATE-CONNECTION"));
    const response = await request({ identifier: "DEMO-ACC-0012" });
    expect(response.status).toBe(503);
    const body = await response.json();
    expect(body).toMatchObject({
      result: "temporarily_unavailable",
      error: { code: "db_unavailable" },
    });
    expect(JSON.stringify(body)).not.toContain("DEMO-PRIVATE-CONNECTION");
  });
  it("rejects malformed JSON with a standard error body", async () => {
    const response = await POST(
      new NextRequest("http://localhost/api/lookup", { method: "POST", body: "{" })
    );
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: { code: "invalid_input" } });
  });
});

describe("lookup security and shared URL analysis", () => {
  it.each([
    ["account", "DEMO-ACC-046"], ["phone", "DEMO-PHONE-046"],
    ["domain", "demo.example"], ["url", "https://demo.example/DEMO"],
  ] as const)("covers match, no-match and invalid input for %s", async (type, identifier) => {
    for (const matched of [false, true]) {
      vi.mocked(hasEligibleIndicator).mockResolvedValue(matched);
      vi.mocked(lookupConfirmedDomain).mockResolvedValue({ available: true, matched });
      const response = await request({ type, identifier });
      expect(response.status).toBe(200);
      const body = await response.json();
      expect(body.result).toBe(matched ? "known_confirmed_indicator" : "no_confirmed_match");
      expect(body).not.toHaveProperty("case_id");
      expect(body).not.toHaveProperty("identifier");
    }
    const invalid = await request({ type, identifier: "?" });
    expect(invalid.status).toBe(400);
    expect(await invalid.json()).toMatchObject({ error: { code: "invalid_input" } });
  });

  it.each(["account", "phone"] as const)("hashes normalized %s without recording raw input", async type => {
    const identifier = type === "account" ? "demo-acc-SENTINEL" : "demo-phone-SENTINEL";
    expect((await request({ identifier, type })).status).toBe(200);
    expect(computeTargetHash).toHaveBeenCalledWith(identifier.toUpperCase());
    expect(recordSecurityEvent).toHaveBeenCalledWith({ code: "sec_indicator_probe", ipHash: "DEMO-HASH", meta: { scope: "lookup", target_hash: "DEMO-TARGET-HASH" } });
    expect(JSON.stringify(vi.mocked(recordSecurityEvent).mock.calls)).not.toContain(identifier);
  });
  it.each(["domain", "url"] as const)("uses shared %s matching and defangs only the host", async type => {
    vi.mocked(lookupConfirmedDomain).mockResolvedValue({ available: true, matched: true, scenario_family: "SENTINEL-PRIVATE-CASE" });
    const response = await request({ identifier: type === "url" ? "https://a.demo.example/private" : "a.demo.example", type });
    expect(await response.json()).toEqual({ result: "known_confirmed_indicator", defanged_host: "a[.]demo[.]example", notice: LOOKUP_NOTICE, is_synthetic: true });
    expect(lookupConfirmedDomain).toHaveBeenCalledWith(["a.demo.example", "demo.example"]);
    expect(hasEligibleIndicator).not.toHaveBeenCalled();
  });
  it("security event failures do not break lookup", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(recordSecurityEvent).mockRejectedValue(new Error("SENTINEL-SECRET"));
    expect((await request({ identifier: "DEMO-ACC-01" })).status).toBe(200);
    expect(JSON.stringify(log.mock.calls)).not.toContain("SENTINEL-SECRET");
    log.mockRestore();
  });
  it("records throttling and distinguishes a domain DB failure from no match", async () => {
    vi.mocked(checkRateLimit).mockResolvedValue({ allowed: false, remaining: 0, resetAt: new Date(Date.now() + 60000) });
    expect((await request({ identifier: "DEMO-ACC-01" })).status).toBe(429);
    expect(recordSecurityEvent).toHaveBeenCalledWith(expect.objectContaining({ code: "sec_rate_limited", meta: { scope: "lookup" } }));
    vi.mocked(checkRateLimit).mockResolvedValue({ allowed: true, remaining: 1, resetAt: new Date() });
    vi.mocked(lookupConfirmedDomain).mockResolvedValue({ available: false, matched: false });
    expect((await request({ identifier: "demo.example", type: "domain" })).status).toBe(503);
  });
});
