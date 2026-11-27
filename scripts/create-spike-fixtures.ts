/**
 * scripts/create-spike-fixtures.ts
 *
 * Tạo ảnh synthetic PNG cho spike Gemini.
 * Dùng thuần Node.js (zlib built-in) — không dep mới.
 * Chạy: tsx scripts/create-spike-fixtures.ts
 */

import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const OUT_DIR = path.join(process.cwd(), "data", "samples", "spike");

// ---------------------------------------------------------------------------
// Minimal PNG encoder (không cần thư viện)
// ---------------------------------------------------------------------------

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

function chunk(type: string, data: Buffer): Buffer {
  const typeBytes = Buffer.from(type, "ascii");
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBytes, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([len, typeBytes, data, crcBuf]);
}

/**
 * Tạo PNG RGBA width×height với callback fillPixel(x,y) → [r,g,b,a].
 */
function encodePng(
  width: number,
  height: number,
  fillPixel: (x: number, y: number) => [number, number, number, number],
): Buffer {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  // IHDR
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  // Raw pixel data (filter byte 0 per row)
  const rowSize = 1 + width * 3;
  const raw = Buffer.alloc(height * rowSize);
  for (let y = 0; y < height; y++) {
    raw[y * rowSize] = 0; // filter None
    for (let x = 0; x < width; x++) {
      const [r, g, b] = fillPixel(x, y);
      const offset = y * rowSize + 1 + x * 3;
      raw[offset] = r;
      raw[offset + 1] = g;
      raw[offset + 2] = b;
    }
  }

  const compressed = zlib.deflateSync(raw);
  const iend = Buffer.alloc(0);

  return Buffer.concat([
    signature,
    chunk("IHDR", ihdr),
    chunk("IDAT", compressed),
    chunk("IEND", iend),
  ]);
}

// ---------------------------------------------------------------------------
// Bitmap font 5×7 cho các ký tự ASCII printable
// ---------------------------------------------------------------------------
// Mỗi ký tự là mảng 7 giá trị bitmask (bit cao = cột trái)
const FONT5X7: Record<string, number[]> = {
  " ": [0, 0, 0, 0, 0, 0, 0],
  "!": [4, 4, 4, 4, 0, 0, 4],
  '"': [10, 10, 0, 0, 0, 0, 0],
  "#": [10, 31, 10, 10, 31, 10, 0],
  $: [4, 15, 20, 14, 5, 30, 4],
  "%": [24, 25, 2, 4, 8, 19, 3],
  "&": [12, 18, 20, 8, 21, 18, 13],
  "'": [4, 4, 0, 0, 0, 0, 0],
  "(": [2, 4, 8, 8, 8, 4, 2],
  ")": [8, 4, 2, 2, 2, 4, 8],
  "*": [0, 4, 21, 14, 21, 4, 0],
  "+": [0, 4, 4, 31, 4, 4, 0],
  ",": [0, 0, 0, 0, 0, 4, 8],
  "-": [0, 0, 0, 31, 0, 0, 0],
  ".": [0, 0, 0, 0, 0, 0, 4],
  "/": [1, 2, 2, 4, 8, 8, 16],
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
  ":": [0, 4, 0, 0, 0, 4, 0],
  ";": [0, 4, 0, 0, 4, 4, 8],
  "<": [2, 4, 8, 16, 8, 4, 2],
  "=": [0, 0, 31, 0, 31, 0, 0],
  ">": [8, 4, 2, 1, 2, 4, 8],
  "?": [14, 17, 1, 2, 4, 0, 4],
  "@": [14, 17, 1, 13, 21, 21, 14],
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
  "[": [14, 8, 8, 8, 8, 8, 14],
  "\\": [16, 8, 8, 4, 2, 2, 1],
  "]": [14, 2, 2, 2, 2, 2, 14],
  "^": [4, 10, 17, 0, 0, 0, 0],
  _: [0, 0, 0, 0, 0, 0, 31],
  "`": [8, 4, 0, 0, 0, 0, 0],
  a: [0, 0, 14, 1, 15, 17, 15],
  b: [16, 16, 30, 17, 17, 17, 30],
  c: [0, 0, 14, 16, 16, 17, 14],
  d: [1, 1, 15, 17, 17, 17, 15],
  e: [0, 0, 14, 17, 31, 16, 14],
  f: [6, 8, 8, 28, 8, 8, 8],
  g: [0, 15, 17, 17, 15, 1, 14],
  h: [16, 16, 30, 17, 17, 17, 17],
  i: [4, 0, 12, 4, 4, 4, 14],
  j: [2, 0, 6, 2, 2, 18, 12],
  k: [16, 16, 18, 20, 24, 20, 18],
  l: [12, 4, 4, 4, 4, 4, 14],
  m: [0, 0, 26, 21, 21, 17, 17],
  n: [0, 0, 30, 17, 17, 17, 17],
  o: [0, 0, 14, 17, 17, 17, 14],
  p: [0, 0, 30, 17, 30, 16, 16],
  q: [0, 0, 15, 17, 15, 1, 1],
  r: [0, 0, 22, 24, 16, 16, 16],
  s: [0, 0, 14, 16, 14, 1, 30],
  t: [8, 8, 28, 8, 8, 9, 6],
  u: [0, 0, 17, 17, 17, 17, 15],
  v: [0, 0, 17, 17, 17, 10, 4],
  w: [0, 0, 17, 21, 21, 21, 10],
  x: [0, 0, 17, 10, 4, 10, 17],
  y: [0, 0, 17, 17, 15, 1, 14],
  z: [0, 0, 31, 2, 4, 8, 31],
  "{": [6, 8, 8, 24, 8, 8, 6],
  "|": [4, 4, 4, 4, 4, 4, 4],
  "}": [24, 4, 4, 3, 4, 4, 24],
  "~": [0, 8, 21, 2, 0, 0, 0],
};

function getGlyph(ch: string): number[] {
  return FONT5X7[ch] ?? FONT5X7["?"] ?? [31, 31, 31, 31, 31, 31, 31];
}

// ---------------------------------------------------------------------------
// Render lines of text onto pixel buffer
// ---------------------------------------------------------------------------
interface RgbColor {
  r: number;
  g: number;
  b: number;
}

interface TextLine {
  text: string;
  x: number;
  y: number;
  fg: RgbColor;
  scale?: number;
}

function renderLines(
  pixels: Uint8Array, // flat [r,g,b] row-major
  width: number,
  lines: TextLine[],
): void {
  const setPixel = (px: number, py: number, color: RgbColor) => {
    if (px < 0 || py < 0 || px >= width) return;
    const off = (py * width + px) * 3;
    if (off + 2 >= pixels.length) return;
    pixels[off] = color.r;
    pixels[off + 1] = color.g;
    pixels[off + 2] = color.b;
  };

  for (const { text, x, y, fg, scale = 1 } of lines) {
    let cx = x;
    for (const ch of text) {
      const glyph = getGlyph(ch);
      for (let row = 0; row < 7; row++) {
        const bits = glyph[row] ?? 0;
        for (let col = 4; col >= 0; col--) {
          if (bits & (1 << col)) {
            const px = cx + (4 - col) * scale;
            const py = y + row * scale;
            for (let dy = 0; dy < scale; dy++) {
              for (let dx = 0; dx < scale; dx++) {
                setPixel(px + dx, py + dy, fg);
              }
            }
          }
        }
      }
      cx += (5 + 1) * scale; // 5px wide + 1px gap
    }
  }
}

// ---------------------------------------------------------------------------
// Generate synthetic chat screenshot PNG
// ---------------------------------------------------------------------------
function createSyntheticChatPng(): Buffer {
  const W = 480;
  const H = 360;
  const pixels = new Uint8Array(W * H * 3).fill(245); // light gray bg

  // Draw "phone" frame rectangle (darker bg)
  for (let y = 10; y < H - 10; y++) {
    for (let x = 10; x < W - 10; x++) {
      const off = (y * W + x) * 3;
      pixels[off] = 255;
      pixels[off + 1] = 255;
      pixels[off + 2] = 255;
    }
  }

  // Header bar
  for (let y = 10; y < 55; y++) {
    for (let x = 10; x < W - 10; x++) {
      const off = (y * W + x) * 3;
      pixels[off] = 0;
      pixels[off + 1] = 128;
      pixels[off + 2] = 0;
    }
  }

  // Chat bubble (incoming)
  for (let y = 70; y < 160; y++) {
    for (let x = 20; x < 350; x++) {
      const off = (y * W + x) * 3;
      pixels[off] = 230;
      pixels[off + 1] = 230;
      pixels[off + 2] = 230;
    }
  }

  // Amount bubble (outgoing)
  for (let y = 180; y < 270; y++) {
    for (let x = 130; x < W - 20; x++) {
      const off = (y * W + x) * 3;
      pixels[off] = 200;
      pixels[off + 1] = 240;
      pixels[off + 2] = 200;
    }
  }

  // Horizontal line under header
  for (let x = 10; x < W - 10; x++) {
    const off = (55 * W + x) * 3;
    pixels[off] = 180;
    pixels[off + 1] = 180;
    pixels[off + 2] = 180;
  }

  const WHITE: RgbColor = { r: 255, g: 255, b: 255 };
  const DARK: RgbColor = { r: 30, g: 30, b: 30 };
  const GREEN: RgbColor = { r: 0, g: 100, b: 0 };
  const GRAY: RgbColor = { r: 90, g: 90, b: 90 };

  const lines: TextLine[] = [
    // Header
    { text: "[DEMO] SCAMDESK SIMULATOR", x: 20, y: 20, fg: WHITE, scale: 1 },
    { text: "DEMO-BANK INTERNAL", x: 20, y: 36, fg: WHITE, scale: 1 },

    // Incoming message bubble
    { text: "Tin nhan chuyen khoan:", x: 28, y: 76, fg: GRAY, scale: 1 },
    { text: "Tu: DEMO-ACC-7742", x: 28, y: 90, fg: DARK, scale: 1 },
    { text: "Den: DEMO-ACC-0012", x: 28, y: 104, fg: DARK, scale: 1 },
    {
      text: "So tien: 50,000,000 DEMO-VND",
      x: 28,
      y: 118,
      fg: GREEN,
      scale: 1,
    },
    { text: "Thoi gian: 2026-11-20 14:30:05", x: 28, y: 132, fg: DARK, scale: 1 },
    { text: "ND: DEMO noi dung thanh toan", x: 28, y: 146, fg: DARK, scale: 1 },

    // Outgoing bubble
    { text: "Xac nhan giao dich:", x: 138, y: 186, fg: GRAY, scale: 1 },
    { text: "DEMO-TXN-20261120-9981", x: 138, y: 200, fg: DARK, scale: 1 },
    {
      text: "Nguoi nhan: NGUYEN VAN DEMO",
      x: 138,
      y: 214,
      fg: DARK,
      scale: 1,
    },
    {
      text: "STK: 0012345678 (DEMO-BANK)",
      x: 138,
      y: 228,
      fg: DARK,
      scale: 1,
    },
    { text: "Thanh cong luc 14:30:05", x: 138, y: 242, fg: GREEN, scale: 1 },
    { text: "is_synthetic=true", x: 138, y: 258, fg: GRAY, scale: 1 },

    // Footer
    { text: "[SYNTHETIC DATA - DEMO ONLY]", x: 20, y: 310, fg: GRAY, scale: 1 },
    {
      text: "No real users. No real accounts.",
      x: 20,
      y: 326,
      fg: GRAY,
      scale: 1,
    },
  ];

  renderLines(pixels, W, lines);

  // Encode
  return encodePng(W, H, (x, y) => {
    const off = (y * W + x) * 3;
    return [pixels[off], pixels[off + 1], pixels[off + 2], 255];
  });
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------
function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });

  const pngPath = path.join(OUT_DIR, "fake-transfer-screenshot.png");
  const pngData = createSyntheticChatPng();
  fs.writeFileSync(pngPath, pngData);

  console.log(
    `✅ Created: ${path.relative(process.cwd(), pngPath)} (${pngData.length} bytes)`,
  );
  console.log(
    "   [SYNTHETIC] Ảnh không chứa brand thật, không người thật, is_synthetic=true",
  );
}

main();
