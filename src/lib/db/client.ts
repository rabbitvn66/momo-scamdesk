import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

/**
 * Kết nối Supabase Postgres cho môi trường serverless.
 * - DATABASE_URL: transaction pooler (cổng 6543) trên Vercel.
 * - prepare: false bắt buộc với pooler transaction mode.
 * - max: 1 để mỗi lambda giữ một kết nối.
 * Kết nối được tạo lười khi dùng lần đầu, không khi import module.
 */

type Db = PostgresJsDatabase<typeof schema>;

let _db: Db | undefined;

export function getDb(): Db {
  if (!_db) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("Thiếu DATABASE_URL kết nối Supabase Postgres");
    _db = drizzle(postgres(url, { prepare: false, max: 1 }), { schema });
  }
  return _db;
}

/**
 * Proxy giữ tương thích với code import `db` trực tiếp.
 * Mọi thao tác đều chuyển tiếp tới getDb(), nên kết nối chỉ mở khi thực sự truy vấn.
 */
export const db = new Proxy({} as Db, {
  get(_target, prop) {
    const instance = getDb();
    const value = Reflect.get(instance, prop, instance);
    return typeof value === "function" ? value.bind(instance) : value;
  },
});