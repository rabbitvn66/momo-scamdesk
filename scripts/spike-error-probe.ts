/** One-shot synthetic 429 diagnostic. Never prints credentials or response content. */
import { GoogleGenAI } from "@google/genai";

const apiKey = process.env["GEMINI_API_KEY"];
const model = process.env["GEMINI_MODEL"];
if (!apiKey || !model) process.exit(1);
const modelName: string = model;

async function main() {
const client = new GoogleGenAI({ apiKey });
for (let attempt = 1; attempt <= 25; attempt++) {
try {
  await client.models.generateContent({ model: modelName, contents: [{ text: "DEMO synthetic ping" }] });
} catch (error: unknown) {
  const record = error !== null && typeof error === "object" ? error as Record<string, unknown> : {};
  const rawMessage = error instanceof Error ? error.message : "unknown";
  const message = rawMessage.replace(/[A-Za-z0-9_-]{20,}/g, "[REDACTED]").slice(0, 900);
  const headers = record["headers"];
  const retryAfter = headers && typeof headers === "object" && "get" in headers &&
    typeof headers.get === "function" ? headers.get("retry-after") : undefined;
  console.info(JSON.stringify({ attempt, status: record["status"], fields: Object.keys(record), retryAfter,
    message }));
  if (record["status"] === 429) return;
}
}
console.info("no_429_after_25_requests");
}

main().catch(() => { process.exitCode = 1; });
