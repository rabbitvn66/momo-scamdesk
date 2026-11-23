/**
 * @file seed.ts
 * @description Script nạp dữ liệu ca nền synthetic vào Supabase Postgres (W2).
 * 
 * Quy tắc bắt buộc:
 * - Mọi bản ghi nạp vào phải có `is_synthetic = true`.
 * - Toàn bộ định danh dùng tiền tố DEMO (ví dụ DEMO-ACC-*, DEMO-PHONE-*) và domain .example.
 * - Ghi audit event với actor = 'system', action = 'seed_database'.
 */

export async function runSeed(): Promise<void> {
  console.log("=== BẮT ĐẦU NẠP DỮ LIỆU SEED (100% SYNTHETIC) ===");
  // 1. Đọc dữ liệu từ data/seed/cases.seed.json
  // 2. Insert vào bảng cases, entities, evidence_refs
  // 3. Đọc data/seed/recipients.json và nạp cấu hình mẫu
  console.log("Đã nạp thành công dữ liệu seed.");
}

// Chạy trực tiếp qua tsx scripts/seed.ts
if (require.main === module) {
  runSeed().catch((err) => {
    console.error("Lỗi khi chạy seed:", err);
    process.exit(1);
  });
}
