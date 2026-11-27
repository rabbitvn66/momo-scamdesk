import { defineConfig } from "drizzle-kit";
import { loadEnvConfig } from "@next/env";

// Đọc biến môi trường từ .env.local và .env theo chuẩn Next.js
loadEnvConfig(process.cwd());

export default defineConfig({
  schema: "./src/lib/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.DATABASE_URL || "",
  },
});
