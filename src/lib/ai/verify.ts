/**
 * @file verify.ts
 * @description Kiểm tra xác định sau trích xuất AI (W6).
 * 
 * 3 luật bắt buộc:
 * 1. Excerpt nguyên văn: Với input văn bản, excerpt phải xuất hiện nguyên văn (chuẩn hóa whitespace). Nếu không khớp -> loại evidence, hạ level xuống "low".
 * 2. Hai lần đọc chữ số: Với ảnh chứa số tài khoản/số tiền, đối chiếu 2 lần đọc độc lập. Nếu lệch -> gắn cờ needs_confirmation = true.
 * 3. Kiểm tra định dạng: Chuẩn hóa và validate độ dài số tài khoản, số điện thoại.
 */

export function verifyVerbatimExcerpt(fullText: string, excerpt: string): boolean {
  if (!excerpt || !fullText) return false;
  const normalize = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();
  return normalize(fullText).includes(normalize(excerpt));
}

export function compareDigitReadings(read1: string, read2: string): boolean {
  const cleanDigits = (s: string) => s.replace(/\D/g, "");
  return cleanDigits(read1) === cleanDigits(read2) && cleanDigits(read1).length > 0;
}
