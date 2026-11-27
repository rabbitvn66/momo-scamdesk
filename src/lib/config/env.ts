import { z } from "zod";

/**
 * @file env.ts
 * @description Xác thực 8 biến môi trường theo hợp đồng dự án đã chốt.
 * 
 * BẮT BUỘC: Khởi tạo LƯỜI qua hàm getEnv() (không throw và không đọc/validate env ở top-level module),
 * đảm bảo `npm run build` có thể chạy trơn tru ngay cả khi không có file .env.local.
 */

const envSchema = z.object({
  DATABASE_URL: z.string().min(1, "Thiếu DATABASE_URL kết nối Supabase Postgres"),
  GEMINI_API_KEY: z.string().min(1, "Thiếu GEMINI_API_KEY"),
  GEMINI_MODEL: z.string().min(1, "Thiếu GEMINI_MODEL"),
  SESSION_SECRET: z.string().min(32, "SESSION_SECRET phải có độ dài tối thiểu 32 ký tự"),
  ANALYST_DEMO_EMAIL: z.string().min(1, "Thiếu ANALYST_DEMO_EMAIL"),
  ANALYST_DEMO_PASSWORD: z.string().min(8, "ANALYST_DEMO_PASSWORD tối thiểu 8 ký tự"),
  RATE_LIMIT_PER_HOUR: z.coerce.number().int().positive().default(20),
  MAX_UPLOAD_BYTES: z.coerce.number().int().positive().default(2097152),
});

export type Env = z.infer<typeof envSchema>;

/**
 * Đọc và validate biến môi trường khi được gọi (lazy evaluation).
 * Ném lỗi nếu biến môi trường không hợp lệ khi chạy thực tế.
 */
export function getEnv(source: Record<string, string | undefined> = process.env): Env {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const errorDetails = parsed.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join(", ");
    throw new Error(`Cấu hình biến môi trường không hợp lệ: [${errorDetails}]`);
  }
  return parsed.data;
}

/**
 * Kiểm tra xem môi trường có hợp lệ hay không mà không ném exception.
 */
export function validateEnv(source: Record<string, string | undefined> = process.env): {
  success: boolean;
  data?: Env;
  error?: z.ZodError<Env>;
} {
  const parsed = envSchema.safeParse(source);
  if (parsed.success) {
    return { success: true, data: parsed.data };
  }
  return { success: false, error: parsed.error };
}
