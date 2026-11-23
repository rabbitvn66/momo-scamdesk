import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "./schema";

/**
 * @file client.ts
 * @description Khởi tạo kết nối Neon Postgres bằng neon-http driver tối ưu cho môi trường serverless Next.js.
 */

const connectionString = process.env.DATABASE_URL || "";

// Khởi tạo sql client an toàn (tránh vỡ khi build time nếu chưa có DATABASE_URL)
const sql = neon(connectionString);

export const db = drizzle(sql, { schema });
