import { expect, it, vi } from "vitest";

const generate = vi.hoisted(() => vi.fn());
vi.mock("@google/genai", () => ({
  GoogleGenAI: class { models = { generateContent: generate }; },
  createPartFromBase64: vi.fn(),
}));
import { GeminiLLMClient } from "@/lib/ai/llm-client";

it("provider safety refusal becomes a bounded non-throwing failure", async () => {
  generate.mockResolvedValue({ text: undefined, promptFeedback: { blockReason: "SAFETY" } });
  const client = new GeminiLLMClient({ apiKey: "DEMO-key", model: "DEMO-model", maxRetries: 0 });
  await expect(client.generate({ system: "DEMO-system", input: "DEMO-input" }))
    .resolves.toMatchObject({ success: false, reason: "provider_error" });
  expect(generate).toHaveBeenCalledTimes(1);
});
