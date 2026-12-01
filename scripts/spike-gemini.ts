/**
 * scripts/spike-gemini.ts — TASK T6: Đo hiệu năng Gemini API (Spike)
 *
 * Chạy: npm run spike:gemini
 * (Tương đương: tsx --env-file=.env.local scripts/spike-gemini.ts)
 *
 * Yêu cầu:
 *   - Yêu cầu cả GEMINI_API_KEY và GEMINI_MODEL (không có giá trị mặc định cho model).
 *   - Thiếu biến nào in thông báo rõ và thoát mã khác 0.
 *   - Không đọc, in hoặc sao chép nội dung .env.local.
 *   - 6 cấu hình, mỗi cấu hình 5 lần liên tiếp:
 *       (a) Văn bản ngắn → JSON structured output
 *       (b) Ảnh + văn bản → JSON extraction
 *       (c) Ảnh → đọc số tài khoản / số tiền / thời gian
 *   - Ghi nhận thời gian phản hồi và trạng thái parse JSON cho từng lần.
 *   - Phân loại lỗi: 429, 503, timeout, parse_error và lỗi khác.
 *   - Che mọi chuỗi có dạng API key trong thông báo lỗi.
 *   - Bảng tóm tắt min / avg / max và số lỗi theo loại.
 *   - Không in toàn văn response.
 *   - Không import vào src/.
 */

import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

// ---------------------------------------------------------------------------
// 1. Kiểm tra biến môi trường (không có default value, không đọc file .env)
// ---------------------------------------------------------------------------
const GEMINI_API_KEY = process.env["GEMINI_API_KEY"];
const GEMINI_MODEL = process.env["GEMINI_MODEL"];

let hasEnvError = false;
if (!GEMINI_API_KEY) {
  console.error("❌ Thiếu biến môi trường GEMINI_API_KEY.");
  hasEnvError = true;
}
if (!GEMINI_MODEL) {
  console.error("❌ Thiếu biến môi trường GEMINI_MODEL.");
  hasEnvError = true;
}
if (hasEnvError || !GEMINI_API_KEY || !GEMINI_MODEL) {
  console.error(
    "   Vui lòng cung cấp cả GEMINI_API_KEY và GEMINI_MODEL (ví dụ: qua .env.local).\n" +
      "   Chạy: npm run spike:gemini",
  );
  process.exit(1);
}

// Type narrowing cho TypeScript strict
const MODEL_NAME: string = GEMINI_MODEL;
const API_KEY: string = GEMINI_API_KEY;

// ---------------------------------------------------------------------------
// 2. Import SDK chính thức @google/genai (v3.6.1)
// ---------------------------------------------------------------------------
import { GoogleGenAI, createPartFromBase64 } from "@google/genai";

// ---------------------------------------------------------------------------
// 3. Helpers: che API key & phân loại lỗi
// ---------------------------------------------------------------------------

/** Che chuỗi dài ≥ 20 ký tự trông giống API key khỏi thông điệp lỗi */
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

/** Phân loại lỗi theo tiêu chuẩn TASK T6 */
function classifyError(err: unknown): { code: string; message: string } {
  const status = extractHttpStatus(err);
  if (status === 429) {
    return { code: "429 (rate limited)", message: "HTTP 429 Too Many Requests" };
  }
  if (status === 503) {
    return { code: "503 (unavailable)", message: "HTTP 503 Service Unavailable" };
  }
  if (status !== null) {
    return { code: `http_${status}`, message: `HTTP ${status}` };
  }
  if (err instanceof Error) {
    const msg = err.message.toLowerCase();
    if (err.name === "AbortError" || msg.includes("abort") || msg.includes("timeout") || msg.includes("deadline")) {
      return { code: "timeout", message: "Request timed out" };
    }
    if (msg.includes("json") || msg.includes("parse") || msg.includes("syntaxerror")) {
      return { code: "parse_error", message: redactKey(err.message.slice(0, 80)) };
    }
    return { code: "other_error", message: redactKey(err.message.slice(0, 80)) };
  }
  return { code: "unknown_error", message: "Unknown error occurred" };
}

// ---------------------------------------------------------------------------
// 4. Kết quả & đo lường
// ---------------------------------------------------------------------------
interface SingleRunResult {
  runIndex: number;
  durationMs: number;
  callOk: boolean;
  parseOk: boolean;
  errorCode?: string;
  errorMessage?: string;
  promptTokens?: number;
  outputTokens?: number;
}

interface TokenUsage { promptTokens?: number; outputTokens?: number }

async function executeSingleRun(
  runIndex: number,
  taskFn: (signal: AbortSignal) => Promise<TokenUsage>,
): Promise<SingleRunResult> {
  const start = Date.now();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20_000);
  try {
    const usage = await taskFn(controller.signal);
    const durationMs = Date.now() - start;
    return {
      runIndex,
      durationMs,
      callOk: true,
      parseOk: true,
      ...usage,
    };
  } catch (err) {
    const durationMs = Date.now() - start;
    const classified = classifyError(err);
    const isParseErr = classified.code === "parse_error";
    return {
      runIndex,
      durationMs,
      callOk: !isParseErr,
      parseOk: false,
      errorCode: classified.code,
      errorMessage: classified.message,
    };
  } finally {
    clearTimeout(timeout);
  }
}

function summarizeResults(label: string, runs: SingleRunResult[]): void {
  const durations = runs.map((r) => r.durationMs);
  const min = Math.min(...durations);
  const max = Math.max(...durations);
  const avg = Math.round(durations.reduce((a, b) => a + b, 0) / durations.length);
  const sorted = [...durations].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)];

  const errorCounts = new Map<string, number>();
  let totalErrors = 0;
  for (const r of runs) {
    if (!r.callOk || !r.parseOk) {
      totalErrors++;
      const code = r.errorCode ?? "unknown";
      errorCounts.set(code, (errorCounts.get(code) ?? 0) + 1);
    }
  }

  const errorBreakdown =
    totalErrors === 0
      ? "0 lỗi"
      : Array.from(errorCounts.entries())
          .map(([code, count]) => `${count}× [${code}]`)
          .join(", ");

  console.log(
    `  ${label.padEnd(42)} | min: ${String(min).padStart(5)}ms | median: ${String(median).padStart(5)}ms | avg: ${String(avg).padStart(5)}ms | max: ${String(max).padStart(5)}ms | ${errorBreakdown}`,
  );
}

function tokenText(run: SingleRunResult): string {
  return `tokens in/out: ${run.promptTokens ?? "?"}/${run.outputTokens ?? "?"}`;
}

// ---------------------------------------------------------------------------
// 5. JSON Schemas cho Structured Output (JSON Schema object cho SDK)
// ---------------------------------------------------------------------------
const SCHEMA_A = {
  type: "OBJECT",
  properties: {
    tactic_type: { type: "STRING", description: "Loại tactic nhận diện được" },
    confidence_level: { type: "STRING", enum: ["high", "medium", "low"] },
    summary_vi: { type: "STRING", description: "Tóm tắt ngắn gọn bằng tiếng Việt" },
  },
  required: ["tactic_type", "confidence_level", "summary_vi"],
};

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
// 6. Tạo & đảm bảo ảnh synthetic (100% synthetic, không thương hiệu, không tên người)
// ---------------------------------------------------------------------------
const SPIKE_DIR = path.join(process.cwd(), "data", "samples", "spike");
const IMAGE_PATH = path.join(SPIKE_DIR, "fake-transfer-screenshot.png");

// Minimal font bitmap 5×7 cho ASCII printable
const FONT: Record<string, number[]> = {
  " ": [0, 0, 0, 0, 0, 0, 0],
  "-": [0, 0, 0, 31, 0, 0, 0],
  ":": [0, 4, 0, 0, 0, 4, 0],
  "[": [14, 8, 8, 8, 8, 8, 14],
  "]": [14, 2, 2, 2, 2, 2, 14],
  "=": [0, 0, 31, 0, 31, 0, 0],
  ".": [0, 0, 0, 0, 0, 0, 4],
  ",": [0, 0, 0, 0, 0, 4, 8],
  "0": [14, 17, 19, 21, 25, 17, 14],
  "1": [4, 12, 4, 4, 4, 4, 14],
  "2": [14, 17, 1, 6, 8, 16, 31],
  "3": [31, 1, 2, 6, 1, 17, 14],
  "4": [2, 6, 10, 18, 31, 2, 2],
  "5": [31, 16, 30, 1, 1, 17, 14],
  "6": [6, 8, 16, 30, 17, 17, 14],
  "7": [31, 1, 2, 4, 8, 8, 8],
  "8": [14, 17, 17, 14, 17, 17, 14],
  "9": [14, 17, 17, 15, 1, 2, 12],
  A: [4, 10, 17, 17, 31, 17, 17],
  B: [30, 17, 17, 30, 17, 17, 30],
  C: [14, 17, 16, 16, 16, 17, 14],
  D: [30, 9, 9, 9, 9, 9, 30],
  E: [31, 16, 16, 30, 16, 16, 31],
  F: [31, 16, 16, 30, 16, 16, 16],
  G: [14, 17, 16, 23, 17, 17, 14],
  H: [17, 17, 17, 31, 17, 17, 17],
  I: [14, 4, 4, 4, 4, 4, 14],
  J: [7, 2, 2, 2, 2, 18, 12],
  K: [17, 18, 20, 24, 20, 18, 17],
  L: [16, 16, 16, 16, 16, 16, 31],
  M: [17, 27, 21, 21, 17, 17, 17],
  N: [17, 25, 25, 21, 19, 19, 17],
  O: [14, 17, 17, 17, 17, 17, 14],
  P: [30, 17, 17, 30, 16, 16, 16],
  Q: [14, 17, 17, 17, 21, 18, 13],
  R: [30, 17, 17, 30, 20, 18, 17],
  S: [15, 16, 16, 14, 1, 1, 30],
  T: [31, 4, 4, 4, 4, 4, 4],
  U: [17, 17, 17, 17, 17, 17, 14],
  V: [17, 17, 17, 17, 17, 10, 4],
  W: [17, 17, 21, 21, 21, 21, 10],
  X: [17, 17, 10, 4, 10, 17, 17],
  Y: [17, 17, 10, 4, 4, 4, 4],
  Z: [31, 1, 2, 4, 8, 16, 31],
  a: [0, 0, 14, 1, 15, 17, 15],
  c: [0, 0, 14, 16, 16, 17, 14],
  e: [0, 0, 14, 17, 31, 16, 14],
  h: [16, 16, 30, 17, 17, 17, 17],
  i: [4, 0, 12, 4, 4, 4, 14],
  l: [12, 4, 4, 4, 4, 4, 14],
  n: [0, 0, 30, 17, 17, 17, 17],
  o: [0, 0, 14, 17, 17, 17, 14],
  r: [0, 0, 22, 24, 16, 16, 16],
  s: [0, 0, 14, 16, 14, 1, 30],
  t: [8, 8, 28, 8, 8, 9, 6],
  u: [0, 0, 17, 17, 17, 17, 15],
  y: [0, 0, 17, 17, 15, 1, 14],
};

function crc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of buf) {
    crc ^= byte;
    for (let j = 0; j < 8; j++) {
      crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const typeBytes = Buffer.from(type, "ascii");
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBytes, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([len, typeBytes, data, crcBuf]);
}

/** Tạo ảnh PNG synthetic: CHỈ dùng DEMO-ACC-xxxx, số tiền bịa, chữ DEMO. Không brand, không tên người. */
function generateSyntheticPng(): Buffer {
  const W = 460;
  const H = 320;
  const pixels = new Uint8Array(W * H * 3).fill(245);

  const drawRect = (
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    r: number,
    g: number,
    b: number,
  ) => {
    for (let y = Math.max(0, y0); y < Math.min(H, y1); y++) {
      for (let x = Math.max(0, x0); x < Math.min(W, x1); x++) {
        const off = (y * W + x) * 3;
        pixels[off] = r;
        pixels[off + 1] = g;
        pixels[off + 2] = b;
      }
    }
  };

  // Header banner
  drawRect(0, 0, W, 48, 40, 50, 70);

  // Card 1
  drawRect(16, 60, W - 16, 170, 255, 255, 255);

  // Card 2
  drawRect(16, 180, W - 16, 260, 235, 245, 235);

  // Text renderer
  const drawText = (
    text: string,
    startX: number,
    startY: number,
    color: [number, number, number],
  ) => {
    let cx = startX;
    for (const ch of text) {
      const glyph = FONT[ch] ?? [0, 0, 0, 0, 0, 0, 0];
      for (let row = 0; row < 7; row++) {
        const bits = glyph[row] ?? 0;
        for (let col = 4; col >= 0; col--) {
          if (bits & (1 << col)) {
            const px = cx + (4 - col);
            const py = startY + row;
            if (px >= 0 && px < W && py >= 0 && py < H) {
              const off = (py * W + px) * 3;
              pixels[off] = color[0];
              pixels[off + 1] = color[1];
              pixels[off + 2] = color[2];
            }
          }
        }
      }
      cx += 6;
    }
  };

  const WHITE: [number, number, number] = [255, 255, 255];
  const DARK: [number, number, number] = [30, 30, 30];
  const GREEN: [number, number, number] = [0, 120, 0];
  const GRAY: [number, number, number] = [100, 100, 100];

  // Header (chỉ chữ DEMO)
  drawText("[DEMO] SCAMDESK SIMULATOR", 20, 14, WHITE);
  drawText("DEMO INTERNAL SYSTEM", 20, 28, WHITE);

  // Card 1: thông tin giao dịch giả định (không tên người, không brand ngân hàng)
  drawText("DEMO TRANSACTION DETAIL", 28, 72, GRAY);
  drawText("FROM: DEMO-ACC-7742", 28, 90, DARK);
  drawText("TO:   DEMO-ACC-0012", 28, 106, DARK);
  drawText("AMOUNT: 50,000,000 DEMO", 28, 122, GREEN);
  drawText("TIME: 2026-11-20 14:30:05", 28, 138, DARK);
  drawText("REF:  DEMO-TXN-20261120-9981", 28, 154, GRAY);

  // Card 2: xác nhận tài khoản đích
  drawText("DEMO VERIFICATION STATUS", 28, 192, GRAY);
  drawText("TARGET: DEMO-ACC-5678", 28, 208, DARK);
  drawText("STATUS: DEMO CONFIRMED", 28, 224, GREEN);
  drawText("is_synthetic=true", 28, 240, GRAY);

  // Footer
  drawText("[SYNTHETIC DATA - DEMO ONLY]", 20, 276, GRAY);
  drawText("NO REAL BRANDS. NO REAL NAMES.", 20, 292, GRAY);

  // PNG Assembly
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8;
  ihdr[9] = 2; // RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const rowSize = 1 + W * 3;
  const raw = Buffer.alloc(H * rowSize);
  for (let y = 0; y < H; y++) {
    raw[y * rowSize] = 0;
    for (let x = 0; x < W; x++) {
      const srcOff = (y * W + x) * 3;
      const dstOff = y * rowSize + 1 + x * 3;
      raw[dstOff] = pixels[srcOff]!;
      raw[dstOff + 1] = pixels[srcOff + 1]!;
      raw[dstOff + 2] = pixels[srcOff + 2]!;
    }
  }

  const compressed = zlib.deflateSync(raw);
  return Buffer.concat([
    signature,
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", compressed),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

function ensureSyntheticImage(): string {
  fs.mkdirSync(SPIKE_DIR, { recursive: true });
  const pngData = generateSyntheticPng();
  fs.writeFileSync(IMAGE_PATH, pngData);
  return pngData.toString("base64");
}

/** Tăng kích thước payload PNG bằng metadata synthetic để đo giới hạn truyền tải.
 * Kích thước raster giữ nguyên; kết quả này không đo chi phí xử lý thêm pixel. */
function imagePayloadAtSize(targetBytes: number): string {
  const base = generateSyntheticPng();
  const paddingBytes = targetBytes - base.length - 12 - "Synthetic\0".length;
  if (paddingBytes < 0) throw new Error("Ảnh gốc lớn hơn kích thước mục tiêu");
  const metadata = Buffer.concat([Buffer.from("Synthetic\0"), Buffer.alloc(paddingBytes, 65)]);
  const padded = Buffer.concat([base.subarray(0, -12), pngChunk("tEXt", metadata), base.subarray(-12)]);
  return padded.toString("base64");
}

// ---------------------------------------------------------------------------
// 7. Khởi tạo SDK & các hàm đo
// ---------------------------------------------------------------------------
const ai = new GoogleGenAI({ apiKey: API_KEY });

/** (a) Văn bản ngắn synthetic → JSON structured output */
function makeTextPrompt(): string {
  return (
    '"""[DEMO] He thong DEMO thong bao yeu cau kiem tra giao dich DEMO-ACC-9999. ' +
    "Yeu cau chuyen 20,000,000 DEMO vao DEMO-ACC-5678 de doi chieu xac minh. " +
    'Du lieu la synthetic, is_synthetic=true."""\n\n').repeat(5) +
    "Phân tích đoạn tin nhắn trên và trả về kết quả định dạng JSON:";
}

async function measureTextToJson(signal: AbortSignal): Promise<TokenUsage> {
  const prompt = makeTextPrompt();

  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: [{ text: prompt }],
    config: {
      responseMimeType: "application/json",
      abortSignal: signal,
      responseSchema: SCHEMA_A as Parameters<
        typeof ai.models.generateContent
      >[0]["config"] extends { responseSchema?: infer S }
        ? S
        : never,
    },
  });

  const text = response.text;
  if (!text) throw new Error("Empty response from Gemini");
  JSON.parse(text); // Kiểm tra parse JSON hợp lệ; không in toàn văn response
  return { promptTokens: response.usageMetadata?.promptTokenCount,
    outputTokens: response.usageMetadata?.candidatesTokenCount };
}

/** Cùng prompt nhưng không truyền responseSchema: đối chứng JSON + parse cục bộ. */
async function measureTextToJsonPlain(signal: AbortSignal): Promise<TokenUsage> {
  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: [{ text: makeTextPrompt() }],
    config: { responseMimeType: "application/json", abortSignal: signal },
  });
  if (!response.text) throw new Error("Empty response from Gemini");
  JSON.parse(response.text);
  return { promptTokens: response.usageMetadata?.promptTokenCount,
    outputTokens: response.usageMetadata?.candidatesTokenCount };
}

/** (b) Ảnh synthetic + văn bản → JSON extraction */
async function measureImageTextToJson(imageBase64: string, signal: AbortSignal): Promise<TokenUsage> {
  const imagePart = createPartFromBase64(imageBase64, "image/png");
  const prompt =
    "Trích xuất thông tin giao dịch từ ảnh chụp màn hình synthetic. " +
    "Lưu ý: Dữ liệu hoàn toàn là SYNTHETIC (is_synthetic=true). " +
    "Trả về kết quả dưới định dạng JSON theo schema đã cho.";

  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: [imagePart, { text: prompt }],
    config: {
      responseMimeType: "application/json",
      abortSignal: signal,
      responseSchema: SCHEMA_B as Parameters<
        typeof ai.models.generateContent
      >[0]["config"] extends { responseSchema?: infer S }
        ? S
        : never,
    },
  });

  const text = response.text;
  if (!text) throw new Error("Empty response from Gemini");
  JSON.parse(text);
  return { promptTokens: response.usageMetadata?.promptTokenCount,
    outputTokens: response.usageMetadata?.candidatesTokenCount };
}

/** (c) Ảnh synthetic → đọc số tài khoản / số tiền / thời gian */
async function measureImageDigitsOnly(imageBase64: string, signal: AbortSignal): Promise<TokenUsage> {
  const imagePart = createPartFromBase64(imageBase64, "image/png");
  const prompt =
    "Từ ảnh chụp màn hình synthetic bên trên, hãy đọc chính xác:\n" +
    "1. Tất cả định danh tài khoản dạng DEMO-ACC-xxxx xuất hiện trong ảnh\n" +
    "2. Số tiền giao dịch (nguyên văn)\n" +
    "3. Thời gian giao dịch (nguyên văn)\n" +
    "Dữ liệu là SYNTHETIC. Trả về kết quả JSON theo schema.";

  const response = await ai.models.generateContent({
    model: MODEL_NAME,
    contents: [imagePart, { text: prompt }],
    config: {
      responseMimeType: "application/json",
      abortSignal: signal,
      responseSchema: SCHEMA_C as Parameters<
        typeof ai.models.generateContent
      >[0]["config"] extends { responseSchema?: infer S }
        ? S
        : never,
    },
  });

  const text = response.text;
  if (!text) throw new Error("Empty response from Gemini");
  JSON.parse(text);
  return { promptTokens: response.usageMetadata?.promptTokenCount,
    outputTokens: response.usageMetadata?.candidatesTokenCount };
}

// ---------------------------------------------------------------------------
// 8. Main
// ---------------------------------------------------------------------------
const RUNS_PER_MEASURE = 5;
const SPIKE_ONLY = process.env["SPIKE_ONLY"];

async function main(): Promise<void> {
  console.log("\n🔬 ScamDesk — TASK T6 Spike: Đo hiệu năng Gemini API");
  console.log(`   Model: ${MODEL_NAME}`);
  console.log(`   Phép đo × Số lần: 6 × ${RUNS_PER_MEASURE}`);
  console.log("   [SYNTHETIC DATA ONLY — Không có brand thật, không có tên người]\n");

  const imageBase64 = ensureSyntheticImage();
  const smallImage = imagePayloadAtSize(200 * 1024);
  const mediumImage = imagePayloadAtSize(1024 * 1024);
  const maxImage = imagePayloadAtSize(2 * 1024 * 1024);
  const imageStat = fs.statSync(IMAGE_PATH);
  console.log(
    `🖼  Ảnh synthetic: ${path.relative(process.cwd(), IMAGE_PATH)} (${imageStat.size} bytes, < 2MB)\n`,
  );

  // --- Phép đo (a) ---
  console.log("⏱  Phép đo (a): Văn bản ngắn → JSON structured output");
  const runsA: SingleRunResult[] = [];
  for (let i = 1; i <= (SPIKE_ONLY && SPIKE_ONLY !== "a" ? 0 : RUNS_PER_MEASURE); i++) {
    const result = await executeSingleRun(i, measureTextToJson);
    runsA.push(result);
    if (result.callOk && result.parseOk) {
      console.log(`   Lần ${i}/${RUNS_PER_MEASURE}: ${result.durationMs}ms | ${tokenText(result)} | JSON parse: THÀNH CÔNG ✓`);
    } else {
      console.log(
        `   Lần ${i}/${RUNS_PER_MEASURE}: ${result.durationMs}ms | LỖI: [${result.errorCode}] ${result.errorMessage} ✗`,
      );
    }
  }

  // --- Phép đo (b) ---
  console.log("\n⏱  Phép đo (b): Ảnh + văn bản → JSON extraction");
  const runsB: SingleRunResult[] = [];
  for (let i = 1; i <= (SPIKE_ONLY && SPIKE_ONLY !== "b" ? 0 : RUNS_PER_MEASURE); i++) {
    const result = await executeSingleRun(i, (signal) => measureImageTextToJson(smallImage, signal));
    runsB.push(result);
    if (result.callOk && result.parseOk) {
      console.log(`   Lần ${i}/${RUNS_PER_MEASURE}: ${result.durationMs}ms | ${tokenText(result)} | JSON parse: THÀNH CÔNG ✓`);
    } else {
      console.log(
        `   Lần ${i}/${RUNS_PER_MEASURE}: ${result.durationMs}ms | LỖI: [${result.errorCode}] ${result.errorMessage} ✗`,
      );
    }
  }

  // --- Phép đo (c) ---
  console.log("\n⏱  Phép đo (c): Ảnh → đọc số tài khoản/số tiền/thời gian");
  const runsC: SingleRunResult[] = [];
  for (let i = 1; i <= (SPIKE_ONLY && SPIKE_ONLY !== "c" ? 0 : RUNS_PER_MEASURE); i++) {
    const result = await executeSingleRun(i, (signal) => measureImageDigitsOnly(imageBase64, signal));
    runsC.push(result);
    if (result.callOk && result.parseOk) {
      console.log(`   Lần ${i}/${RUNS_PER_MEASURE}: ${result.durationMs}ms | ${tokenText(result)} | JSON parse: THÀNH CÔNG ✓`);
    } else {
      console.log(
        `   Lần ${i}/${RUNS_PER_MEASURE}: ${result.durationMs}ms | LỖI: [${result.errorCode}] ${result.errorMessage} ✗`,
      );
    }
  }

  // --- Bảng tóm tắt ---
  console.log("\n📊 Bảng tóm tắt kết quả spike:\n");
  console.log(
    "  Phép đo                                    | min       | avg       | max       | Số lỗi theo loại",
  );
  console.log(
    "  -------------------------------------------|-----------|-----------|-----------|------------------",
  );
  if (runsA.length) summarizeResults("(a) Văn bản → JSON structured output", runsA);
  if (runsB.length) summarizeResults("(b) Ảnh + văn bản → JSON extraction", runsB);
  if (runsC.length) summarizeResults("(c) Ảnh → số tài khoản/số tiền/thời gian", runsC);

  for (const [label, taskFn] of [
    ["(d) Ảnh payload 1 MB → JSON", (signal: AbortSignal) => measureImageTextToJson(mediumImage, signal)],
    ["(e) Ảnh payload 2 MB → JSON", (signal: AbortSignal) => measureImageTextToJson(maxImage, signal)],
    ["(f) Văn bản → JSON thường", measureTextToJsonPlain],
  ] as const) {
    if (SPIKE_ONLY && !label.startsWith(`(${SPIKE_ONLY})`)) continue;
    const runs: SingleRunResult[] = [];
    for (let i = 1; i <= RUNS_PER_MEASURE; i++) {
      const result = await executeSingleRun(i, taskFn);
      runs.push(result);
      console.log(`   ${label}, lần ${i}: ${result.durationMs}ms | ${tokenText(result)} | ${result.errorCode ?? "OK"}`);
    }
    summarizeResults(label, runs);
  }

  console.log(
    "\n✅ Hoàn thành đo spike. Vui lòng ghi nhận các chỉ số đo thực tế vào docs/09_technical_stack.md mục 6.\n",
  );
}

main().catch((err: unknown) => {
  if (err instanceof Error) {
    console.error("❌ Spike thất bại ngoài dự kiến:", redactKey(err.message));
  } else {
    console.error("❌ Spike thất bại ngoài dự kiến với lỗi không xác định.");
  }
  process.exit(1);
});
