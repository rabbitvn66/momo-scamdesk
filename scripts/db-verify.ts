import { sql } from "drizzle-orm";
import { db } from "../src/lib/db/client";

/**
 * @file db-verify.ts
 * @description Kiểm tra kết nối và tính toàn vẹn cấu trúc DB Supabase Postgres:
 * 1. Kiểm tra kết nối tới Database.
 * 2. Kiểm tra sự tồn tại của 12 bảng cốt lõi.
 * 3. Kiểm tra trạng thái Row Level Security (RLS) của TẤT CẢ các bảng (báo lỗi nếu thiếu bảng nào).
 * 4. Kiểm tra các CHECK constraint đã tồn tại trong DB (thoát mã khác 0 nếu thiếu).
 * 5. Kiểm tra index bắt buộc (entities_type_value_idx, case_links_unordered_pair_idx).
 * 6. Bất biến synthetic: Không được phép có bất kỳ bản ghi nào có `is_synthetic = false`.
 *
 * Chạy lệnh: `npm run db:verify`
 */

export const EXPECTED_TABLES = [
  "cases",
  "case_files",
  "entities",
  "evidence_refs",
  "case_links",
  "owner_action_packages",
  "audit_events",
  "ai_cache",
  "rate_limits",
  "security_alerts",
  "security_reports",
  "advisories",
  "sim_campaigns",
  "sim_variants",
  "eval_pairs",
] as const;

export const EXPECTED_CHECK_CONSTRAINTS = [
  "cases_source_check",
  "cases_status_check",
  "cases_outcome_check",
  "entities_type_check",
  "entities_confirmed_by_check",
  "evidence_refs_source_check",
  "evidence_refs_provenance_check",
  "evidence_refs_level_check",
  "case_links_status_check",
  "owner_action_packages_recipient_check",
  "owner_action_packages_status_check",
  "audit_events_actor_check",
  "sim_variants_variant_type_check",
  "eval_pairs_label_check",
  "eval_pairs_split_check",
] as const;

interface TableRowSecurity extends Record<string, unknown> {
  tablename: string;
  rowsecurity: boolean;
}

interface ConstraintRow extends Record<string, unknown> {
  conname: string;
}

interface IndexRow extends Record<string, unknown> {
  indexname: string;
}

interface SyntheticViolationRow extends Record<string, unknown> {
  count: string | number;
}

async function verifyDatabase(): Promise<void> {
  console.log("=== KIỂM TRA TÍNH TOÀN VẸN CƠ SỞ DỮ LIỆU SUPABASE POSTGRES ===");
  let hasError = false;

  try {
    // 1. Kiểm tra kết nối
    const start = Date.now();
    await db.execute(sql`SELECT 1`);
    const elapsed = Date.now() - start;
    console.log(`✓ 1. Kết nối thành công tới Database trong ${elapsed}ms.`);

    // 2. Kiểm tra 12 bảng cốt lõi và RLS
    const tablesResult = await db.execute<TableRowSecurity>(sql`
      SELECT tablename, rowsecurity 
      FROM pg_tables 
      WHERE schemaname = 'public'
    `);
    
    const publicTables = Array.from(tablesResult) as unknown as TableRowSecurity[];
    const existingTableMap = new Map(publicTables.map((t) => [t.tablename, t.rowsecurity]));

    const missingTables = EXPECTED_TABLES.filter((t) => !existingTableMap.has(t));
    if (missingTables.length > 0) {
      console.error(`✗ LỖI: Các bảng cốt lõi sau chưa tồn tại trong database: ${missingTables.join(", ")}`);
      hasError = true;
    } else {
      console.log(`✓ 2. Toàn bộ ${EXPECTED_TABLES.length} bảng cốt lõi đều tồn tại.`);
    }

    // Kiểm tra RLS trên tất cả bảng cốt lõi
    const tablesWithoutRls = EXPECTED_TABLES.filter((t) => {
      return existingTableMap.has(t) && !existingTableMap.get(t);
    });

    if (tablesWithoutRls.length > 0) {
      console.error(`✗ LỖI RLS: Các bảng chưa bật Row Level Security: ${tablesWithoutRls.join(", ")}`);
      hasError = true;
    } else if (missingTables.length === 0) {
      console.log(`✓ 3. Row Level Security (RLS) đã được kích hoạt trên toàn bộ ${EXPECTED_TABLES.length} bảng.`);
    }

    // 3. Kiểm tra các CHECK constraints
    const constraintsResult = await db.execute<ConstraintRow>(sql`
      SELECT conname 
      FROM pg_constraint 
      WHERE contype = 'c'
    `);
    const constraints = Array.from(constraintsResult) as unknown as ConstraintRow[];
    const existingConstraints = new Set(constraints.map((c) => c.conname));

    const missingChecks = EXPECTED_CHECK_CONSTRAINTS.filter((chk) => !existingConstraints.has(chk));
    if (missingChecks.length > 0) {
      console.error(`✗ LỖI: Các CHECK constraint sau chưa tồn tại trong database: ${missingChecks.join(", ")}`);
      hasError = true;
    } else {
      console.log(`✓ 4. Toàn bộ ${EXPECTED_CHECK_CONSTRAINTS.length} CHECK constraints đều tồn tại đầy đủ.`);
    }

    // 4. Kiểm tra indexes quan trọng
    const indexesResult = await db.execute<IndexRow>(sql`
      SELECT indexname 
      FROM pg_indexes 
      WHERE schemaname = 'public'
    `);
    const indexes = Array.from(indexesResult) as unknown as IndexRow[];
    const indexNames = new Set(indexes.map((i) => i.indexname));

    const requiredIndexes = [
      "entities_type_value_idx",
      "case_links_unordered_pair_idx",
    ];
    for (const reqIdx of requiredIndexes) {
      if (indexNames.has(reqIdx)) {
        console.log(`✓ 5. Index "${reqIdx}" tồn tại.`);
      } else {
        console.error(`✗ LỖI: Index "${reqIdx}" chưa tìm thấy trong pg_indexes.`);
        hasError = true;
      }
    }

    // 5. Bất biến Synthetic: Đảm bảo không có bản ghi nào vi phạm is_synthetic = false
    if (existingTableMap.has("cases")) {
      const nonSyntheticCases = await db.execute<SyntheticViolationRow>(sql`
        SELECT count(*)::text as count FROM cases WHERE is_synthetic = false
      `);
      const nonSyntheticRows = Array.from(nonSyntheticCases) as unknown as SyntheticViolationRow[];
      const count = Number(nonSyntheticRows[0]?.count ?? 0);

      if (count > 0) {
        console.error(`✗ VI PHẠM NGUYÊN TẮC BẢO MẬT: Phát hiện ${count} ca có is_synthetic = false!`);
        hasError = true;
      } else {
        console.log("✓ 6. Bất biến Synthetic: Không phát hiện bản ghi phi-synthetic (100% synthetic).");
      }
    }

    if (hasError) {
      console.error("=== KIỂM TRA THẤT BẠI: CƠ SỞ DỮ LIỆU CHƯA ĐẠT CHUẨN ===");
      process.exit(1);
    }

    console.log("=== KIỂM TRA HOÀN TẤT VÀ HỢP LỆ ===");
    process.exit(0);
  } catch (err) {
    console.error("Lỗi khi kiểm tra cơ sở dữ liệu:", err);
    process.exit(1);
  }
}

if (typeof require !== "undefined" && require.main === module) {
  verifyDatabase().catch((err) => {
    console.error("Unhandled error:", err);
    process.exit(1);
  });
}
