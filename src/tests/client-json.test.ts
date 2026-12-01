import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { fetchClient, readClientJson, retryAfterMessage } from "@/lib/client/json";

afterEach(() => vi.unstubAllGlobals());
describe("client failure handling", () => {
  it("rejects malformed JSON and schema mismatches", async () => {
    for (const response of [new Response("broken"), Response.json({ wrong: true })]) {
      await expect(readClientJson(response, z.object({ id: z.string() }))).rejects.toThrow("Phản hồi không hợp lệ");
    }
  });
  it("shows the API message and Retry-After for 429", async () => {
    const response = Response.json({ error: { code: "rate_limited", message: "Quá nhiều yêu cầu." } },
      { status: 429, headers: { "Retry-After": "45" } });
    await expect(readClientJson(response, z.unknown())).rejects.toThrow("Quá nhiều yêu cầu. Vui lòng chờ 45 giây");
  });
  it("does not render a raw 5xx response", async () => {
    await expect(readClientJson(new Response("DEMO-private", { status: 503 }), z.unknown()))
      .rejects.toThrow("Không thể hoàn tất yêu cầu");
  });
  it("localizes network failure and preserves cancellation", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    await expect(fetchClient("/api/cases")).rejects.toThrow("Không thể kết nối");
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new DOMException("cancelled", "AbortError")));
    await expect(fetchClient("/api/cases")).rejects.toMatchObject({ name: "AbortError" });
  });
  it("supports HTTP-date Retry-After and ignores invalid/past values", () => {
    expect(retryAfterMessage("Tue, 01 Dec 2026 00:01:00 GMT", Date.parse("2026-12-01T00:00:00Z"))).toContain("60 giây");
    expect(retryAfterMessage("bad")).toBe("");
    expect(retryAfterMessage("0")).toBe("");
  });
});
