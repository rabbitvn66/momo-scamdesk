import fs from "node:fs";
import path from "node:path";
import { eq, inArray } from "drizzle-orm";
import { db } from "../src/lib/db/client";
import { cases, entities, evidenceRefs, auditEvents } from "../src/lib/db/schema";
import { transformSeedCase, RawSeedCase } from "../src/lib/seed/loader";

/**
 * @file seed.ts
 * @description Script nạp dữ liệu ca nền synthetic vào Supabase Postgres (W2, T4).
 * 
 * Quy tắc bắt buộc:
 * - Mọi bản ghi nạp vào phải có `is_synthetic = true` và `source = 'seed'`.
 * - Toàn bộ định danh dùng tiền tố DEMO (ví dụ DEMO-ACC-*, DEMO-PHONE-*) và domain .example.
 * - Idempotent: chạy nhiều lần không duplicate.
 * - Hỗ trợ cờ `--reset`: chỉ xóa các bản ghi có `source = 'seed'`, không xóa ca người dùng tạo.
 * - Ghi audit event với actor = 'system', action = 'seed_database', target_type = 'database'.
 */

export async function runSeed(): Promise<void> {
  const isReset = process.argv.includes("--reset");
  console.log(`=== BẮT ĐẦU NẠP DỮ LIỆU SEED (100% SYNTHETIC)${isReset ? " [CỜ --RESET ĐƯỢC BẬT]" : ""} ===`);

  // 1. Đọc dữ liệu từ data/seed/cases.seed.json
  const seedPath = path.resolve(process.cwd(), "data/seed/cases.seed.json");
  if (!fs.existsSync(seedPath)) {
    throw new Error(`Không tìm thấy file seed tại: ${seedPath}`);
  }

  const fileContent = fs.readFileSync(seedPath, "utf-8");
  const rawCases: RawSeedCase[] = JSON.parse(fileContent);

  if (!Array.isArray(rawCases) || rawCases.length === 0) {
    console.log("File seed trống hoặc không chứa danh sách hợp lệ. Kết thúc.");
    return;
  }

  console.log(`Tìm thấy ${rawCases.length} ca trong file seed. Đang xác thực và chuyển đổi...`);

  const transformedCases = rawCases.map((rc) => transformSeedCase(rc));

  // 2. Xử lý --reset nếu có: Chỉ xóa ca có source = 'seed'
  if (isReset) {
    console.log("Đang dọn dẹp các ca seed cũ (source = 'seed')...");
    const existingSeedCases = await db
      .select({ id: cases.id })
      .from(cases)
      .where(eq(cases.source, "seed"));

    const seedCaseIds = existingSeedCases.map((c) => c.id);
    if (seedCaseIds.length > 0) {
      await db.delete(evidenceRefs).where(inArray(evidenceRefs.case_id, seedCaseIds));
      await db.delete(entities).where(inArray(entities.case_id, seedCaseIds));
      await db.delete(cases).where(inArray(cases.id, seedCaseIds));
      console.log(`Đã xóa ${seedCaseIds.length} ca seed cũ.`);
    }
  }

  // 3. Tiến hành insert (idempotent: onConflictDoNothing)
  let insertedCasesCount = 0;
  let insertedEntitiesCount = 0;
  let insertedEvidenceCount = 0;

  for (const item of transformedCases) {
    // Insert case
    const caseResult = await db
      .insert(cases)
      .values(item.caseRecord)
      .onConflictDoNothing({ target: cases.id })
      .returning({ id: cases.id });

    if (caseResult.length > 0) {
      insertedCasesCount++;

      // Insert entities
      if (item.entities.length > 0) {
        await db.insert(entities).values(item.entities);
        insertedEntitiesCount += item.entities.length;
      }

      // Insert evidence_refs
      if (item.evidenceRefs.length > 0) {
        await db.insert(evidenceRefs).values(item.evidenceRefs);
        insertedEvidenceCount += item.evidenceRefs.length;
      }
    }
  }

  console.log(
    `Nạp hoàn tất: +${insertedCasesCount} cases, +${insertedEntitiesCount} entities, +${insertedEvidenceCount} evidence refs.`
  );

  // 4. Ghi audit event với actor = 'system', action = 'seed_database'
  await db.insert(auditEvents).values({
    id: crypto.randomUUID(),
    actor: "system",
    action: "seed_database",
    target_type: "database",
    target_id: "seed",
    detail: {
      is_reset: isReset,
      total_seed_cases: rawCases.length,
      inserted_cases: insertedCasesCount,
      inserted_entities: insertedEntitiesCount,
      inserted_evidence: insertedEvidenceCount,
      timestamp: new Date().toISOString(),
    },
  });

  console.log("Đã ghi nhận audit_event thành công.");
  console.log("=== HOÀN TẤT SEED ===");
}

// Chạy trực tiếp qua tsx scripts/seed.ts hoặc node
if (typeof require !== "undefined" && require.main === module) {
  runSeed()
    .then(() => {
      process.exit(0);
    })
    .catch((err) => {
      console.error("Lỗi khi chạy seed:", err);
      process.exit(1);
    });
}
