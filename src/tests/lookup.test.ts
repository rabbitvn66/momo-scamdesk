import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { POST } from "@/app/api/lookup/route";
import { hasEligibleIndicator } from "@/lib/db/queries/entities";
import { checkRateLimit, hashIp } from "@/lib/ratelimit";
import { generateStructured } from "@/lib/ai/adapter";
import { LookupInputSchema, lookupCandidates, LOOKUP_NOTICE } from "@/lib/lookup/model";

vi.mock("@/lib/db/queries/entities", () => ({ hasEligibleIndicator: vi.fn() }));
vi.mock("@/lib/ratelimit", () => ({ hashIp: vi.fn(() => "DEMO-HASH"), checkRateLimit: vi.fn() }));
vi.mock("@/lib/ai/adapter", () => ({ generateStructured: vi.fn() }));

beforeEach(() => {
  vi.mocked(hasEligibleIndicator).mockResolvedValue(false);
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
      headers: { "x-forwarded-for": "DEMO-IP, DEMO-PROXY" },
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
    expect(hashIp).toHaveBeenCalledWith("DEMO-IP");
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
