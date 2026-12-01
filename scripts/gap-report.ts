/**
 * @file gap-report.ts
 * @description Script phân tích các biến thể qua mặt được hệ thống và xuất báo cáo markdown (W13).
 * Chạy lệnh: `pnpm gap:report`
 * 
 * Nhiệm vụ:
 * 1. Phân tích các ca False Negative từ eval-results.json
 * 2. Nhận diện các thủ đoạn biến thể mới
 * 3. Xuất file `reports/gap-report.md`
 */

import fs from "node:fs";
import path from "node:path";
import { z } from "zod";

const ResultSchema = z.object({
  status: z.literal("completed"),
  evaluated_at: z.string(),
  dataset_version: z.string(),
  evaluated_pairs: z.number(),
  excluded_uncertain: z.number(),
  threshold: z.number(),
  metrics: z.object({ tp: z.number(), fp: z.number(), fn: z.number(), tn: z.number() }),
  baseline_exact_match_only: z.object({ tp: z.number(), fp: z.number(), fn: z.number(), tn: z.number() }),
  false_cases: z.array(z.object({ pair_id: z.string(), pair_type: z.string(), label: z.string(), predicted: z.string(), score: z.number(), error_reason: z.string().nullable() })),
});

export async function generateGapReport(): Promise<void> {
  const reportPath = path.join(process.cwd(), "reports/gap-report.md");
  const evalPath = path.join(process.cwd(), "reports/eval-results.json");
  if (!fs.existsSync(evalPath)) {
    fs.writeFileSync(reportPath, "# Gap report — chưa chạy\n\nChưa có kết quả holdout từ pipeline thực. Cần chạy `npm run sim:variants` rồi `npm run eval:run` khi DB và quota Gemini khả dụng. Không có số liệu để báo cáo.\n\nNhãn do nhóm tự gán, không đại diện thực tế. Bộ hiện tại dùng nhãn lineage synthetic trước khi chạy, chưa có người gán nhãn độc lập.\n");
    process.stdout.write("Chưa có eval-results.json; đã ghi trạng thái chưa chạy.\n");
    return;
  }
  const result = ResultSchema.parse(JSON.parse(fs.readFileSync(evalPath, "utf8")));
  const lines = [
    "# Gap report — matching synthetic",
    "",
    "Nhãn do nhóm tự gán, không đại diện thực tế.",
    "",
    `Chạy lúc: ${result.evaluated_at}; dataset ${result.dataset_version}; holdout n=${result.evaluated_pairs}; uncertain loại=${result.excluded_uncertain}; t_suspect=${result.threshold}.`,
    "",
    `Ma trận: TP ${result.metrics.tp}, FP ${result.metrics.fp}, FN ${result.metrics.fn}, TN ${result.metrics.tn}.`,
    `Baseline chỉ khớp định danh: TP ${result.baseline_exact_match_only.tp}, FP ${result.baseline_exact_match_only.fp}, FN ${result.baseline_exact_match_only.fn}, TN ${result.baseline_exact_match_only.tn}.`,
    "",
    "Đây là so sánh cặp qua bước matching thực; chưa đo retrieval K. Cặp được sinh synthetic và nhãn từ campaign lineage, chưa có người gán nhãn độc lập.",
    "",
    "## Ca sai",
    "",
    ...(result.false_cases.length ? result.false_cases.map((item) => `- ${item.pair_id} (${item.pair_type}): ${item.label} → ${item.predicted}, điểm ${item.score}. ${item.error_reason ?? "Chưa rõ nguyên nhân."}`) : ["- Không có ca sai trong lần chạy này."]),
    "",
  ];
  fs.writeFileSync(reportPath, lines.join("\n"));
  process.stdout.write(`Đã ghi ${reportPath} từ kết quả holdout thực.\n`);
}

if (require.main === module) {
  generateGapReport().catch((error: unknown) => {
    process.stderr.write(`Không thể tạo gap report: ${error instanceof Error ? error.message : String(error)}\n`);
    process.exitCode = 1;
  });
}
