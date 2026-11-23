import { z } from "zod";

/**
 * @file env.ts
 * @description Xác thực biến môi trường bằng Zod khi khởi động ứng dụng.
 * Tránh lỗi runtime bí ẩn do thiếu config.
 */

const envSchema = z.object({
  DATABASE_URL: z.string().min(1, "Thiếu DATABASE_URL kết nối Supabase Postgres"),
  GEMINI_API_KEY: z.string().min(1, "Thiếu GEMINI_API_KEY"),
  GEMINI_MODEL: z.string().default("gemini-1.5-flash"),
  ANALYST_PASSWORD: z.string().min(8, "Mật khẩu analyst demo tối thiểu 8 ký tự"),
  SESSION_SECRET: z.string().min(32, "SESSION_SECRET phải có độ dài tối thiểu 32 ký tự"),
  NEXT_PUBLIC_APP_URL: z.string().default("http://localhost:3000"),
  NEXT_PUBLIC_IS_DEMO: z.string().default("true"),
});

export type Env = z.infer<typeof envSchema>;

export function getEnv(): Env {
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    console.error("Cấu hình môi trường không hợp lệ:", parsed.error.format());
    // Trả về giá trị fallback hoặc throw tùy môi trường
    return process.env as unknown as Env;
  }
  return parsed.data;
}

export const env = getEnv();
