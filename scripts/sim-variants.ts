/**
 * @file sim-variants.ts
 * @description Script sinh biến thể kịch bản từ thư viện simulator (W12).
 * Chạy lệnh: `pnpm sim:variants`
 * 
 * Nhiệm vụ:
 * 1. Đọc các họ kịch bản gốc trong `src/lib/sim/scenarios/`
 * 2. Sinh các biến thể: base, hard_positive, hard_negative, easy_negative
 * 3. Gắn nhãn synthetic và lưu vào sim_variants / sim_campaigns
 */

export async function generateVariants(): Promise<void> {
  console.log("=== SINH BIẾN THỂ KỊCH BẢN SIMULATOR ===");
  // Logic sinh biến thể synthetic
}

if (require.main === module) {
  generateVariants().catch(console.error);
}
