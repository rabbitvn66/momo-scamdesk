import { beforeEach, describe, expect, it, vi } from "vitest";
import { generateStructured } from "@/lib/ai/adapter";
import { DrillVariantSetSchema, generateDrillVariants, renderDrillMessages } from "@/lib/sim/drill-variant";
import { RED_HELPDESK_PROMPT_V1 } from "@/lib/ai/prompts/red-helpdesk.v1";

vi.mock("@/lib/ai/adapter", () => ({ generateStructured: vi.fn() }));
beforeEach(() => vi.clearAllMocks());

describe("allowlisted Red AI for staff helpdesk", () => {
  it("accepts a validated adapter response and renders only server templates", async () => {
    vi.mocked(generateStructured).mockResolvedValue({ success: true, cached: false, degraded: false, data: {
      variants: [{ reference: "YC-30101", topic: "device", pressure: "queue" }],
    } });
    const generated = await generateDrillVariants(1);
    expect(generated.aiStatus).toBe("success");
    expect(generateStructured).toHaveBeenCalledWith(expect.objectContaining({ system: RED_HELPDESK_PROMPT_V1 }));
    const messages = renderDrillMessages(generated.variants[0]);
    expect(messages[0]).toContain("thiết bị làm việc");
    expect(messages[1]).toContain("Hàng đợi hỗ trợ");
    expect(messages.join(" ")).not.toMatch(/https?:|OTP|mật khẩu|thanh toán|DEMO-/i);
  });
  it("uses a fresh cache scope for each newly generated batch", async () => {
    vi.mocked(generateStructured).mockResolvedValue({ success: false, data: null, degraded: true, error: "Unavailable", reason: "no_api_key" });
    await generateDrillVariants(2);
    await generateDrillVariants(2);
    const [first, second] = vi.mocked(generateStructured).mock.calls;
    expect(first[0].cacheKey).toMatch(/^drill-batch:/);
    expect(second[0].cacheKey).toMatch(/^drill-batch:/);
    expect(first[0].cacheKey).not.toBe(second[0].cacheKey);
  });
  it("falls back with an honest status when the model is unavailable or violates the allowlist", async () => {
    vi.mocked(generateStructured).mockResolvedValueOnce({ success: false, data: null, degraded: true, error: "Unavailable", reason: "no_api_key" });
    const unavailable = await generateDrillVariants(3);
    expect(unavailable).toMatchObject({ aiStatus: "fallback", reason: "no_api_key" });
    expect(new Set(unavailable.variants.map(item => item.reference)).size).toBe(3);
    vi.mocked(generateStructured).mockResolvedValueOnce({ success: true, cached: false, degraded: false, data: {
      variants: [{ reference: "YC-30101", topic: "https://bad.example", pressure: "queue" }],
    } });
    expect(await generateDrillVariants(1)).toMatchObject({ aiStatus: "fallback", reason: "invalid_output" });
    expect(DrillVariantSetSchema.safeParse({ variants: [{ reference: "YC-30101", topic: "device", pressure: "queue", exploit: "x" }] }).success).toBe(false);
  });
});
