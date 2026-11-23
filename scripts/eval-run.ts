/**
 * @file eval-run.ts
 * @description Script chạy bộ đánh giá mô hình và thuật toán matching (W13).
 * Chạy lệnh: `pnpm eval:run`
 * 
 * Nhiệm vụ:
 * 1. Đọc tập cặp đánh giá từ data/eval/pairs.dev.json hoặc pairs.holdout.json
 * 2. Chạy thuật toán matching (lib/matching/pipeline.ts)
 * 3. Tính ma trận nhầm lẫn: precision, recall, f1_score
 * 4. So sánh với baseline chỉ-khớp-định-danh
 * 5. Xuất kết quả ra `reports/eval-results.json`
 */

export async function runEvaluation(): Promise<void> {
  console.log("=== CHẠY BỘ ĐÁNH GIÁ MATCHING ===");
  // Logic evaluate
}

if (require.main === module) {
  runEvaluation().catch(console.error);
}
