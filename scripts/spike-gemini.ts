/**
 * scripts/spike-gemini.ts — T6 Spike: Đo hiệu năng Gemini API
 *
 * Chạy: npm run spike:gemini
 *
 * Phép đo:
 *   (a) Văn bản ngắn → JSON structured output
 *   (b) Ảnh + văn bản → JSON extraction
 *   (c) Ảnh chỉ đọc số tài khoản / số tiền / thời gian
 *
 * Mỗi phép đo chạy 3 lần liên tiếp.
 * In bảng tóm tắt min / avg / max và loại lỗi.
 *
 * KHÔNG import file này vào src/.
 * KHÔNG đọc / in nội dung .env.local.
 * KHÔNG hardcode API key.
 */

import fs from "node:fs";
import path from "node:path";

// ---------------------------------------------------------------------------
// 1. Validate env vars TRƯỚC khi import SDK (tránh SDK crash trước khi báo lỗi)
// ---------------------------------------------------------------------------
const GEMINI_API_KEY = process.env["GEMINI_API_KEY"];
const GEMINI_MODEL = process.env["GEMINI_MODEL"] ?? "gemini-1.5-flash";

if (!GEMINI_API_KEY) {
  console.error(
    "❌ Thiếu biến môi trường GEMINI_API_KEY.\n" +
      "   Chạy với: tsx --env-file=.env.local scripts/spike-gemini.ts",
  );
  process.exit(1);
}

// ---------------------------------------------------------------------------
// 2. Import SDK (đã xác nhận @google/genai v3.6.1 có export này)
// ---------------------------------------------------------------------------
import { GoogleGenAI, createPartFromBase64 } from "@google/genai";

// ---------------------------------------------------------------------------
// 3. Helpers
// ---------------------------------------------------------------------------

/** Che chuỗi dài ≥ 20 ký tự trông như API key khỏi thông điệp lỗi */
function redactKey(msg: string): string {
  return msg.replace(/[A-Za-z0-9_-]{20,}/g, "[REDACTED]");
}

/** Lấy HTTP status code từ ApiError nếu có */
function extractHttpStatus(err: unknown): number | null {
  if (
    err !== null &&
    typeof err === "object" &&
    "status" in err &&
    typeof (err as Record<string, unknown>)["status"] === "number"
  ) {
    return (err as Record<string, unknown>)["status"] as number;
  }
  return null;
}

/** Phân loại lỗi thành nhãn ngắn gọn */
function classifyError(err: unknown): string {
  const status = extractHttpStatus(err);
  if (status === 429) return "rate_limited(429)";
  if (status === 503) return "unavailable(503)";
  if (status !== null) return `http_${status}`;
  if (err instanceof Error) {
    if (err.message.includes("timeout")) return "timeout";
    if (err.message.includes("parse") || err.message.includes("JSON"))
      return "parse_error";
    return `error:${redactKey(err.message.slice(0, 60))}`;
  }
  return "unknown";
}

interface RunResult {
  durationMs: number;
  ok: boolean;
  errorLabel?: string;
}

async function timedRun(fn: () => Promise<void>): Promise<RunResult> {
  const start = Date.now();
  try {
    await fn();
    return { durationMs: Date.now() - start, ok: true };
  } catch (err) {
    return {
      durationMs: Date.now() - start,
      ok: false,
      errorLabel: classifyError(err),
    };
  }
}

function summarize(label: string, results: RunResult[]): void {
  const durations = results.map((r) => r.durationMs);
  const errors = results.filter((r) => !r.ok);
  const min = Math.min(...durations);
  const max = Math.max(...durations);
  const avg = Math.round(durations.reduce((a, b) => a + b, 0) / durations.length);

  const errorSummary =
    errors.length === 0
      ? "—"
      : errors.map((e) => e.errorLabel ?? "unknown").join(", ");

  console.log(
    `  ${label.padEnd(44)} | min ${min}ms | avg ${avg}ms | max ${max}ms | lỗi: ${errors.length}/${results.length} ${errorSummary}`,
  );
}

// ---------------------------------------------------------------------------
// 4. JSON schema objects cho SDK (không dùng Zod ở đây; validate sau JSON.parse)
// ---------------------------------------------------------------------------

/** Schema (a): phân loại ngắn gọn */
const SCHEMA_A = {
  type: "OBJECT",
  properties: {
    tactic_type: {
      type: "STRING",
      description: "Loại tactic phát hiện được",
    },
    confidence_level: {
      type: "STRING",
      enum: ["high", "medium", "low"],
    },
    summary_vi: {
      type: "STRING",
      description: "Tóm tắt bằng tiếng Việt",
    },
  },
  required: ["tactic_type", "confidence_level", "summary_vi"],
};

/** Schema (b): trích xuất từ ảnh + văn bản */
const SCHEMA_B = {
  type: "OBJECT",
  properties: {
    sender_account: { type: "STRING" },
    receiver_account: { type: "STRING" },
    amount_raw: { type: "STRING" },
    timestamp_raw: { type: "STRING" },
    tactic_type: { type: "STRING" },
    is_synthetic: { type: "BOOLEAN" },
  },
  required: [
    "sender_account",
    "receiver_account",
    "amount_raw",
    "timestamp_raw",
    "tactic_type",
    "is_synthetic",
  ],
};

/** Schema (c): chỉ đọc số tài khoản / số tiền / thời gian */
const SCHEMA_C = {
  type: "OBJECT",
  properties: {
    account_numbers: {
      type: "ARRAY",
      items: { type: "STRING" },
    },
    amount: { type: "STRING" },
    transaction_time: { type: "STRING" },
  },
  required: ["account_numbers", "amount", "transaction_time"],
};

// ---------------------------------------------------------------------------
// 5. Khởi tạo SDK
// ---------------------------------------------------------------------------
const ai = new GoogleGenAI({ apiKey: GEMINI_API_KEY });

// ---------------------------------------------------------------------------
// 6. Đọc ảnh synthetic
// ---------------------------------------------------------------------------
const IMAGE_PATH = path.join(
  process.cwd(),
  "data",
  "samples",
  "spike",
  "fake-transfer-screenshot.png",
);

function loadImageBase64(): string {
  if (!fs.existsSync(IMAGE_PATH)) {
    console.error(
      `❌ Không tìm thấy ảnh spike: ${IMAGE_PATH}\n` +
        "   Chạy trước: tsx scripts/create-spike-fixtures.ts",
    );
    process.exit(1);
  }
  return fs.readFileSync(IMAGE_PATH).toString("base64");
}

// ---------------------------------------------------------------------------
// 7. Các phép đo
// ---------------------------------------------------------------------------

/** (a) Văn bản ngắn → JSON structured output */
async function measureTextToJson(): Promise<void> {
  const response = await ai.models.generateContent({
    model: GEMINI_MODEL,
    contents: [
      {
        text:
          "Phân tích đoạn tin nhắn synthetic sau và trả về JSON:\n\n" +
          '"""[DEMO] Cảnh sát mạng DEMO thông báo tài khoản DEMO-ACC-9999 ' +
          "bị điều tra. Yêu cầu chuyển 20,000,000 DEMO-VND vào DEMO-ACC-5678 " +
          'để xác minh. Đây là dữ liệu synthetic, is_synthetic=true."""',
      },
    ],
    config: {
      responseMimeType: "application/json",
      responseSchema: SCHEMA_A as Parameters<
        typeof ai.models.generateContent
      >[0]["config"] extends { responseSchema?: infer S } ? S : never,
    },
  });

  const text = response.text;
  if (!text) throw new Error("Empty response from Gemini");
  JSON.parse(text); // validate parseable
}

/** (b) Ảnh + văn bản → JSON extraction */
async function measureImageTextToJson(imageBase64: string): Promise<void> {
  const imagePart = createPartFromBase64(imageBase64, "image/png");
  const response = await ai.models.generateContent({
    model: GEMINI_MODEL,
    contents: [
      imagePart,
      {
        text:
          "Trích xuất thông tin từ ảnh chụp màn hình giao dịch synthetic bên trên. " +
          "Chú ý: Tất cả dữ liệu là SYNTHETIC (is_synthetic=true). " +
          "Trả về JSON theo schema đã cho.",
      },
    ],
    config: {
      responseMimeType: "application/json",
      responseSchema: SCHEMA_B as Parameters<
        typeof ai.models.generateContent
      >[0]["config"] extends { responseSchema?: infer S } ? S : never,
    },
  });

  const text = response.text;
  if (!text) throw new Error("Empty response from Gemini");
  JSON.parse(text);
}

/** (c) Ảnh → đọc số tài khoản / số tiền / thời gian */
async function measureImageDigitsOnly(imageBase64: string): Promise<void> {
  const imagePart = createPartFromBase64(imageBase64, "image/png");
  const response = await ai.models.generateContent({
    model: GEMINI_MODEL,
    contents: [
      imagePart,
      {
        text:
          "Từ ảnh chụp màn hình giao dịch synthetic, hãy đọc chính xác:\n" +
          "1. Tất cả số tài khoản xuất hiện trong ảnh\n" +
          "2. Số tiền giao dịch (nguyên văn)\n" +
          "3. Thời gian giao dịch (nguyên văn)\n" +
          "Dữ liệu là SYNTHETIC. Trả về JSON theo schema.",
      },
    ],
    config: {
      responseMimeType: "application/json",
      responseSchema: SCHEMA_C as Parameters<
        typeof ai.models.generateContent
      >[0]["config"] extends { responseSchema?: infer S } ? S : never,
    },
  });

  const text = response.text;
  if (!text) throw new Error("Empty response from Gemini");
  JSON.parse(text);
}

// ---------------------------------------------------------------------------
// 8. Main: chạy 3 phép đo × 3 lần
// ---------------------------------------------------------------------------
const RUNS_PER_MEASURE = 3;

async function main(): Promise<void> {
  console.log("\n🔬 ScamDesk — Spike Gemini API");
  console.log(`   Model: ${GEMINI_MODEL}`);
  console.log(`   Phép đo × lần: 3 × ${RUNS_PER_MEASURE}`);
  console.log(`   Ảnh: ${IMAGE_PATH}`);
  console.log("   [SYNTHETIC DATA — không có dữ liệu thật]\n");

  const imageBase64 = loadImageBase64();

  // --- (a) ---
  console.log("⏱  (a) Văn bản → JSON structured output");
  const resultsA: RunResult[] = [];
  for (let i = 0; i < RUNS_PER_MEASURE; i++) {
    process.stdout.write(`   Lần ${i + 1}/${RUNS_PER_MEASURE}... `);
    const r = await timedRun(() => measureTextToJson());
    console.log(r.ok ? `${r.durationMs}ms ✓` : `${r.durationMs}ms ✗ (${r.errorLabel})`);
    resultsA.push(r);
  }

  // --- (b) ---
  console.log("\n⏱  (b) Ảnh + văn bản → JSON extraction");
  const resultsB: RunResult[] = [];
  for (let i = 0; i < RUNS_PER_MEASURE; i++) {
    process.stdout.write(`   Lần ${i + 1}/${RUNS_PER_MEASURE}... `);
    const r = await timedRun(() => measureImageTextToJson(imageBase64));
    console.log(r.ok ? `${r.durationMs}ms ✓` : `${r.durationMs}ms ✗ (${r.errorLabel})`);
    resultsB.push(r);
  }

  // --- (c) ---
  console.log("\n⏱  (c) Ảnh → đọc số tài khoản/số tiền/thời gian");
  const resultsC: RunResult[] = [];
  for (let i = 0; i < RUNS_PER_MEASURE; i++) {
    process.stdout.write(`   Lần ${i + 1}/${RUNS_PER_MEASURE}... `);
    const r = await timedRun(() => measureImageDigitsOnly(imageBase64));
    console.log(r.ok ? `${r.durationMs}ms ✓` : `${r.durationMs}ms ✗ (${r.errorLabel})`);
    resultsC.push(r);
  }

  // --- Bảng tóm tắt ---
  console.log("\n📊 Bảng tóm tắt kết quả spike:\n");
  console.log(
    "  Phép đo                                       | min      | avg      | max      | lỗi",
  );
  console.log(
    "  ---------------------------------------------|----------|----------|----------|----",
  );
  summarize("(a) Văn bản → JSON structured output", resultsA);
  summarize("(b) Ảnh + văn bản → JSON extraction", resultsB);
  summarize("(c) Ảnh → số tài khoản/số tiền/thời gian", resultsC);

  console.log("\n✅ Spike hoàn thành. Điền kết quả vào docs/09_technical_stack.md mục 6.");
  console.log(
    "   Lưu ý: Kết quả trên chỉ là đo thực tế tại thời điểm chạy, không phải SLA.\n",
  );
}

main().catch((err: unknown) => {
  if (err instanceof Error) {
    console.error("❌ Spike thất bại:", redactKey(err.message));
  } else {
    console.error("❌ Spike thất bại với lỗi không xác định");
  }
  process.exit(1);
});
