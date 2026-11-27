import { sql } from "drizzle-orm";
import { db } from "../src/lib/db/client";

/**
 * @file db-verify.ts
 * @description Kiểm tra kết nối trực tiếp đến Supabase Postgres bằng script dòng lệnh.
 * Chạy lệnh: `npm run db:verify`
 */

async function verifyDatabase(): Promise<void> {
  console.log("=== KIỂM TRA KẾT NỐI SUPABASE POSTGRES ===");
  try {
    const start = Date.now();
    await db.execute(sql`select 1`);
    const elapsed = Date.now() - start;
    console.log(`Kết nối thành công tới Database trong ${elapsed}ms.`);
    process.exit(0);
  } catch (err) {
    console.error("Lỗi kết nối cơ sở dữ liệu:", err);
    process.exit(1);
  }
}

verifyDatabase().catch((err) => {
  console.error("Unhandled error:", err);
  process.exit(1);
});
