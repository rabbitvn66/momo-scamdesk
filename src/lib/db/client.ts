import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

/**
 * @file client.ts
 * @description Khởi tạo kết nối Supabase Postgres bằng driver postgres-js tối ưu cho môi trường serverless Next.js.
 * 
 * Lưu ý khi dùng với Supabase trên serverless (Vercel / Next.js):
 * - Sử dụng connection string dạng Pooler (cổng 6543) hoặc Direct (cổng 5432).
 * - Cấu hình max: 1 để tránh cạn kiệt connection pool trong môi trường serverless.
 */

const connectionString = process.env.DATABASE_URL || "";

// Khởi tạo client an toàn cho serverless (max: 1 connection per lambda container)
const client = postgres(connectionString, {
  prepare: false,
  max: 1,
});

export const db = drizzle(client, { schema });
