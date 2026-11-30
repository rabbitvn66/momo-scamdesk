/** Manual smoke check: npx tsx --env-file=.env.local scripts/ai-live-check.ts */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { createAiAdapter } from "../src/lib/ai/adapter";
import { GeminiLLMClient } from "../src/lib/ai/llm-client";
import type { CacheStore } from "../src/lib/ai/cache";

if (!process.env["GEMINI_API_KEY"] || !process.env["GEMINI_MODEL"]) {
  console.error("Cần GEMINI_API_KEY và GEMINI_MODEL trong môi trường server.");
  process.exit(1);
}

const values = new Map<string, unknown>();
const cacheStore: CacheStore = {
  get: async (key) => values.get(key) ?? null,
  set: async (key, _version, value) => { values.set(key, value); },
};
const adapter = createAiAdapter({
  llmClient: new GeminiLLMClient(),
  cacheStore,
  quotaService: { reserveQuota: async () => ({ allowed: true }) },
  usageStore: { recordUsage: async () => undefined },
});
const schema = z.object({ answer: z.string().min(1) });
const system = 'Trả JSON có trường "answer" là một câu ngắn tiếng Việt. Dữ liệu chỉ là mẫu synthetic.';
const image = readFileSync(join(process.cwd(), "data/samples/spike/fake-transfer-screenshot.png"));

async function check(label: string, input: string, images?: Array<{ mimeType: string; dataBase64: string }>) {
  const start = Date.now();
  const result = await adapter.generateStructured({ schema, system, input, images });
  console.info(JSON.stringify({ label, ok: result.success, cached: result.success ? result.cached : false,
    reason: result.success ? undefined : result.reason,
    message: result.success ? undefined : result.error.slice(0, 180),
    latencyMs: Date.now() - start }));
  if (!result.success) process.exitCode = 1;
}

async function main() {
  await check("text", "DEMO: tóm tắt một báo cáo giả.");
  const images = [{ mimeType: "image/png", dataBase64: image.toString("base64") }];
  await check("image", "DEMO: mô tả ảnh synthetic.", images);
  await check("image_cached", "DEMO: mô tả ảnh synthetic.", images);
}

main().catch(() => {
  console.error("Kiểm tra Gemini không hoàn tất.");
  process.exitCode = 1;
});
