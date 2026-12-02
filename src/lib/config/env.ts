import { z } from "zod";

/**
 * @file env.ts
 * @description Xác thực cấu hình server, gồm ba vai trò đăng nhập dùng thử.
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
  USER_DEMO_EMAIL: z.string().email("USER_DEMO_EMAIL phải là email hợp lệ").optional(),
  USER_DEMO_PASSWORD: z.string().min(8, "USER_DEMO_PASSWORD tối thiểu 8 ký tự").optional(),
  ADMIN_DEMO_EMAIL: z.string().email("ADMIN_DEMO_EMAIL phải là email hợp lệ").optional(),
  ADMIN_DEMO_PASSWORD: z.string().min(8, "ADMIN_DEMO_PASSWORD tối thiểu 8 ký tự").optional(),
  RATE_LIMIT_PER_HOUR: z.coerce.number().int().positive().default(20),
  MAX_UPLOAD_BYTES: z.coerce.number().int().positive().default(2097152),
});

export type Env = z.infer<typeof envSchema>;

const sessionSecretSchema = z.string().min(32, "SESSION_SECRET phải có độ dài tối thiểu 32 ký tự");

/**
 * Đọc riêng SESSION_SECRET mà không yêu cầu các biến môi trường khác.
 */
export function getSessionSecret(source: Record<string, string | undefined> = process.env): string {
  const secret = source.SESSION_SECRET;
  const parsed = sessionSecretSchema.safeParse(secret);
  if (!parsed.success) {
    throw new Error(`Cấu hình SESSION_SECRET không hợp lệ: [${parsed.error.issues[0]?.message}]`);
  }
  return parsed.data;
}

const authEnvSchema = z.object({
  SESSION_SECRET: sessionSecretSchema,
  USER_DEMO_EMAIL: z.string().email().optional(),
  USER_DEMO_PASSWORD: z.string().min(8).optional(),
  ANALYST_DEMO_EMAIL: z.string().email().optional(),
  ANALYST_DEMO_PASSWORD: z.string().min(8).optional(),
  ADMIN_DEMO_EMAIL: z.string().email().optional(),
  ADMIN_DEMO_PASSWORD: z.string().min(8).optional(),
}).superRefine((config, ctx) => {
  const emails: string[] = [];
  for (const prefix of ["USER", "ANALYST", "ADMIN"] as const) {
    const email = config[`${prefix}_DEMO_EMAIL`];
    const password = config[`${prefix}_DEMO_PASSWORD`];
    if (Boolean(email) !== Boolean(password)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: [`${prefix}_DEMO_EMAIL`], message: "Cần cấu hình đầy đủ cặp email và mật khẩu" });
    }
    if (email) emails.push(email.trim().toLowerCase());
  }
  if (emails.length === 0) ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Chưa cấu hình tài khoản đăng nhập" });
  if (new Set(emails).size !== emails.length) ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Các vai trò phải dùng email khác nhau" });
});

export type AuthEnv = z.infer<typeof authEnvSchema>;

/**
 * Đọc chỉ các biến môi trường phục vụ xác thực người dùng.
 * Không phụ thuộc vào DATABASE_URL hay GEMINI_*.
 */
export function getAuthEnv(source: Record<string, string | undefined> = process.env): AuthEnv {
  const parsed = authEnvSchema.safeParse(source);
  if (!parsed.success) {
    const errorDetails = parsed.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join(", ");
    throw new Error(`Cấu hình biến môi trường Auth không hợp lệ: [${errorDetails}]`);
  }
  return parsed.data;
}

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

const userAuthEnvSchema = z.object({
  USER_DEMO_EMAIL: z.string().email("USER_DEMO_EMAIL phải là email hợp lệ"),
  USER_DEMO_PASSWORD: z
    .string()
    .min(8, "USER_DEMO_PASSWORD phải có ít nhất 8 ký tự"),
  SESSION_SECRET: z
    .string()
    .min(32, "SESSION_SECRET phải có ít nhất 32 ký tự để đảm bảo an toàn HMAC-SHA256"),
});

export type UserAuthEnv = z.infer<typeof userAuthEnvSchema>;

export function getUserAuthEnv(
  source: Record<string, string | undefined> = process.env
): UserAuthEnv {
  const parsed = userAuthEnvSchema.safeParse(source);
  if (!parsed.success) {
    const errorDetails = parsed.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join(", ");
    throw new Error(`Cấu hình biến môi trường User Auth không hợp lệ: [${errorDetails}]`);
  }
  return parsed.data;
}
