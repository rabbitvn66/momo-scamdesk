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

import { SCENARIOS, generateVariantsFromScenario } from "../src/lib/sim/variants";
import { saveSimVariants } from "../src/lib/db/queries/sim";

export async function generateVariants(): Promise<void> {
  const variants = SCENARIOS.flatMap((scenario) => generateVariantsFromScenario(scenario.id));
  const result = await saveSimVariants(variants);
  process.stdout.write(`Tạo mới ${result.inserted}, giữ nguyên ${result.unchanged} biến thể synthetic từ ${SCENARIOS.length} họ kịch bản.\n`);
}

if (require.main === module) {
  generateVariants().then(() => process.exit(0)).catch((error: unknown) => {
    process.stderr.write(`Không thể lưu biến thể: ${error instanceof Error ? error.message : String(error)}\n`);
    process.exit(1);
  });
}
