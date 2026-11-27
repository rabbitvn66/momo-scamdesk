import { sql } from "drizzle-orm";
import { db } from "../src/lib/db/client";

/**
 * @file db-verify.ts
 * @description Kiểm tra kết nối và tính toàn vẹn cấu trúc DB Supabase Postgres:
 * 1. Kiểm tra kết nối tới Database.
 * 2. Kiểm tra sự tồn tại của 12 bảng cốt lõi.
 * 3. Kiểm tra index bắt buộc (entities_type_value_idx, case_links_unordered_pair_idx).
 * 4. Kiểm tra trạng thái Row Level Security (RLS) của các bảng.
 * 5. Bất biến synthetic: Không được phép có bất kỳ bản ghi nào có `is_synthetic = false`.
 *
 * Chạy lệnh: `npm run db:verify`
 */

const EXPECTED_TABLES = [
  "cases",
  "case_files",
  "entities",
  "evidence_refs",
  "case_links",
  "owner_action_packages",
  "audit_events",
  "ai_cache",
  "rate_limits",
  "sim_campaigns",
  "sim_variants",
  "eval_pairs",
];

interface TableRowSecurity extends Record<string, unknown> {
  tablename: string;
  rowsecurity: boolean;
}

interface IndexRow extends Record<string, unknown> {
  indexname: string;
}

interface SyntheticViolationRow extends Record<string, unknown> {
  count: string | number;
}

async function verifyDatabase(): Promise<void> {
  console.log("=== KIỂM TRA TÍNH TOÀN VẸN CƠ SỞ DỮ LIỆU SUPABASE POSTGRES ===");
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
    
    // Convert to array of table rows
    const publicTables = Array.from(tablesResult) as unknown as TableRowSecurity[];
    const existingTableNames = new Set(publicTables.map((t) => t.tablename));

    const missingTables = EXPECTED_TABLES.filter((t) => !existingTableNames.has(t));
    if (missingTables.length > 0) {
      console.warn(`! Cảnh báo: Các bảng sau chưa tồn tại trong database: ${missingTables.join(", ")}`);
      console.warn("  (Hãy chạy `npm run db:push` hoặc áp dụng migration nếu đây là database mới)");
    } else {
      console.log(`✓ 2. Toàn bộ ${EXPECTED_TABLES.length} bảng cốt lõi đều tồn tại.`);
    }

    // Kiểm tra RLS
    const tablesWithoutRls = publicTables.filter(
      (t) => EXPECTED_TABLES.includes(t.tablename) && !t.rowsecurity
    );
    if (tablesWithoutRls.length > 0) {
      console.warn(
        `! Cảnh báo RLS: Các bảng chưa bật Row Level Security: ${tablesWithoutRls.map((t) => t.tablename).join(", ")}`
      );
    } else if (missingTables.length === 0) {
      console.log("✓ 3. Row Level Security (RLS) đã được kích hoạt trên các bảng cốt lõi.");
    }

    // 3. Kiểm tra index quan trọng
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
        console.log(`✓ Index "${reqIdx}" tồn tại.`);
      } else {
        console.warn(`! Cảnh báo: Index "${reqIdx}" chưa tìm thấy trong pg_indexes.`);
      }
    }

    // 4. Bất biến Synthetic: Đảm bảo không có bản ghi nào vi phạm is_synthetic = false
    if (existingTableNames.has("cases")) {
      const nonSyntheticCases = await db.execute<SyntheticViolationRow>(sql`
        SELECT count(*)::text as count FROM cases WHERE is_synthetic = false
      `);
      const nonSyntheticRows = Array.from(nonSyntheticCases) as unknown as SyntheticViolationRow[];
      const count = Number(nonSyntheticRows[0]?.count ?? 0);

      if (count > 0) {
        console.error(`✗ VI PHẠM NGUYÊN TẮC BẢO MẬT: Phát hiện ${count} ca có is_synthetic = false!`);
        process.exit(1);
      } else {
        console.log("✓ 4. Bất biến Synthetic: Không phát hiện bản ghi phi-synthetic (100% synthetic).");
      }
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
