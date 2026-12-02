import fs from "node:fs";
import path from "node:path";
import { and, eq, inArray, like } from "drizzle-orm";
import { db } from "../src/lib/db/client";
import { cases, entities, evidenceRefs, auditEvents } from "../src/lib/db/schema";
import { transformSeedCase, RawSeedCase } from "../src/lib/seed/loader";

/**
 * @file seed.ts
 * @description Script nạp dữ liệu ca nền synthetic vào Supabase Postgres (W2, T4, T4b).
 * 
 * Quy tắc bắt buộc:
 * - Mọi bản ghi nạp vào phải có `is_synthetic = true` và `source = 'seed'`.
 * - Toàn bộ định danh dùng tiền tố DEMO (ví dụ DEMO-ACC-*, DEMO-PHONE-*) và domain .example.
 * - Toàn bộ thao tác ghi của seed (và của --reset) nằm trong MỘT Transaction duy nhất.
 * - Idempotent: chạy nhiều lần không duplicate cases, entities, evidence_refs (dùng deterministic ID và onConflictDoNothing).
 * - Cờ `--reset`: chỉ xóa các bản ghi của ca có `source = 'seed'` (xóa bảng con trước, sau đó xóa cases).
 * - Cờ `--refresh-content`: cập nhật nội dung/evidence của ca synthetic seed hiện có;
 *   giữ trạng thái, kết luận, thời điểm, owner và entities đã được analyst xử lý.
 * - Ghi audit event với actor = 'system', action = 'seed_database', target_type = 'database'.
 */

export async function runSeed(): Promise<void> {
  const isReset = process.argv.includes("--reset");
  const refreshContent = process.argv.includes("--refresh-content");
  if (isReset && refreshContent) {
    throw new Error("Chỉ chọn một trong --reset hoặc --refresh-content.");
  }
  console.log(`=== BẮT ĐẦU NẠP DỮ LIỆU SEED (100% SYNTHETIC)${isReset ? " [CỜ --RESET ĐƯỢC BẬT]" : ""} ===`);

  // Giữ nguyên kho seed gốc; nạp thêm kho demo bằng cùng cơ chế ID xác định.
  const seedFiles = ["cases.seed.json", "cases.demo.json"];
  const rawCases: RawSeedCase[] = seedFiles.flatMap((file) => {
    const seedPath = path.resolve(process.cwd(), "data/seed", file);
    if (!fs.existsSync(seedPath)) throw new Error(`Không tìm thấy file seed tại: ${seedPath}`);
    return JSON.parse(fs.readFileSync(seedPath, "utf-8")) as RawSeedCase[];
  });

  if (!Array.isArray(rawCases) || rawCases.length === 0) {
    console.log("File seed trống hoặc không chứa danh sách hợp lệ. Kết thúc.");
    return;
  }

  console.log(`Tìm thấy ${rawCases.length} ca trong file seed. Đang xác thực và chuyển đổi...`);

  // Thẩm tra và chuyển đổi toàn bộ trước khi mở transaction
  const transformedCases = rawCases.map((rc) => transformSeedCase(rc));

  // 2. Chạy toàn bộ thao tác ghi trong MỘT Transaction
  await db.transaction(async (tx) => {
    // A. Xử lý --reset nếu có: Xóa bảng con trước (evidence_refs, entities), sau đó xóa cases
    if (isReset) {
      console.log("[Tx] Đang dọn dẹp các ca seed cũ (source = 'seed')...");
      const existingSeedCases = await tx
        .select({ id: cases.id })
        .from(cases)
        .where(eq(cases.source, "seed"));

      const seedCaseIds = existingSeedCases.map((c) => c.id);
      if (seedCaseIds.length > 0) {
        // Thứ tự xóa: bảng con trước, bảng cha sau
        await tx.delete(evidenceRefs).where(inArray(evidenceRefs.case_id, seedCaseIds));
        await tx.delete(entities).where(inArray(entities.case_id, seedCaseIds));
        await tx.delete(cases).where(inArray(cases.id, seedCaseIds));
        console.log(`[Tx] Đã xóa ${seedCaseIds.length} ca seed cũ và các dữ liệu liên quan.`);
      }
    }

    // B. Tiến hành insert (idempotent: deterministic id + onConflictDoNothing)
    let insertedCasesCount = 0;
    let insertedEntitiesCount = 0;
    let insertedEvidenceCount = 0;
    let refreshedCasesCount = 0;
    let skippedCasesCount = 0;

    for (const item of transformedCases) {
      // Insert case
      const caseResult = await tx
        .insert(cases)
        .values(item.caseRecord)
        .onConflictDoNothing({ target: cases.id })
        .returning({ id: cases.id });

      const isNewCase = caseResult.length > 0;
      if (isNewCase) {
        insertedCasesCount++;
      }

      let refreshed = false;
      if (!isNewCase && refreshContent) {
        const record = item.caseRecord;
        const updated = await tx.update(cases).set({
          raw_text: record.raw_text,
          summary: record.summary,
          tactic_profile: record.tactic_profile,
          amount_vnd: record.amount_vnd,
          transaction_time: record.transaction_time,
          prompt_version: record.prompt_version,
          model_name: record.model_name,
        }).where(and(
          eq(cases.id, record.id),
          eq(cases.source, "seed"),
          eq(cases.is_synthetic, true),
        )).returning({ id: cases.id });
        refreshed = updated.length > 0;
        if (refreshed) {
          refreshedCasesCount++;
          // Bằng chứng của profile phải khớp văn bản mới; không xóa dữ liệu
          // quyết định liên kết, gói đề nghị, audit hoặc các trường ngoài profile.
          await tx.delete(evidenceRefs).where(and(
            eq(evidenceRefs.case_id, record.id),
            like(evidenceRefs.field_path, "tactic_profile.%"),
          ));
        }
      }
      if (!isNewCase && !refreshed) {
        skippedCasesCount++;
        continue;
      }

      // Giữ nguyên mọi quyết định xác nhận/promote entity của ca đã có.
      if (isNewCase && item.entities.length > 0) {
        const entRes = await tx
          .insert(entities)
          .values(item.entities)
          .onConflictDoNothing({ target: entities.id })
          .returning({ id: entities.id });
        insertedEntitiesCount += entRes.length;
      }

      if (item.evidenceRefs.length > 0) {
        const evRes = await tx
          .insert(evidenceRefs)
          .values(item.evidenceRefs)
          .onConflictDoNothing({ target: evidenceRefs.id })
          .returning({ id: evidenceRefs.id });
        insertedEvidenceCount += evRes.length;
      }
    }

    console.log(
      `[Tx] Nạp hoàn tất: +${insertedCasesCount} cases mới, ${refreshedCasesCount} ca cập nhật nội dung, ${skippedCasesCount} ca giữ nguyên; +${insertedEntitiesCount} entities, +${insertedEvidenceCount} evidence refs.`
    );

    // C. Ghi audit event trong cùng Transaction
    await tx.insert(auditEvents).values({
      id: crypto.randomUUID(),
      actor: "system",
      action: "seed_database",
      target_type: "database",
      target_id: "seed",
      detail: {
        is_reset: isReset,
        refresh_content: refreshContent,
        total_seed_cases: rawCases.length,
        inserted_cases: insertedCasesCount,
        inserted_entities: insertedEntitiesCount,
        inserted_evidence: insertedEvidenceCount,
        refreshed_cases: refreshedCasesCount,
        skipped_cases: skippedCasesCount,
        timestamp: new Date().toISOString(),
      },
    });

    console.log("[Tx] Đã ghi nhận audit_event thành công trong transaction.");
  });

  console.log("=== HOÀN TẤT SEED (TRANSACTION COMMITTED) ===");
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
