import { z } from "zod";
import { HEALTH_TABLES, type DatabaseHealth } from "@/lib/db/queries/health";
import type { Env } from "@/lib/config/env";
import type { HealthDetails } from "./schema";

// Names verified against env.ts and .env.example; never return any raw value.
export const HEALTH_ENV_NAMES = ["DATABASE_URL", "GEMINI_API_KEY", "GEMINI_MODEL", "SESSION_SECRET", "ANALYST_DEMO_EMAIL", "ANALYST_DEMO_PASSWORD", "USER_DEMO_EMAIL", "USER_DEMO_PASSWORD", "ADMIN_DEMO_EMAIL", "ADMIN_DEMO_PASSWORD", "RATE_LIMIT_PER_HOUR", "MAX_UPLOAD_BYTES"] as const satisfies readonly (keyof Env)[];
const PositiveInteger = z.coerce.number().int().positive();

export function buildHealthDetails(source: Record<string, string | undefined>, database: DatabaseHealth): HealthDetails {
  const checks: HealthDetails["checks"] = HEALTH_ENV_NAMES.map(name => {
    let ok = Boolean(source[name]?.trim());
    if (name.endsWith("_DEMO_EMAIL")) ok = z.string().email().safeParse(source[name]).success;
    if (name.endsWith("_DEMO_PASSWORD")) ok = (source[name]?.length ?? 0) >= 8;
    if (name === "SESSION_SECRET") ok = (source[name]?.length ?? 0) >= 32;
    if (name === "RATE_LIMIT_PER_HOUR" || name === "MAX_UPLOAD_BYTES") ok = source[name] === undefined || PositiveInteger.safeParse(source[name]).success;
    return { code: name, ok, note_vi: ok ? `${name}: đã cấu hình hợp lệ hoặc dùng mặc định.` : `${name}: thiếu hoặc không hợp lệ. Thêm trong Vercel > Settings > Environment Variables rồi redeploy.` };
  });
  checks.push({ code: "DB_CONNECTION", ok: database.connected, note_vi: database.connected ? "Kết nối cơ sở dữ liệu hoạt động." : "Không kết nối được trong thời gian cho phép. Kiểm tra kết nối và cấu hình database." });
  for (const table of HEALTH_TABLES.filter((name) => name !== "drill_assignments")) {
    const ok = database.tables?.includes(table) ?? false;
    checks.push({ code: `TABLE_${table}`, ok, note_vi: ok ? `Bảng ${table}: có.` : `Chưa xác nhận được bảng ${table}. Kiểm tra quyền; chạy npm run db:push rồi npm run db:verify trên database demo.` });
  }
  checks.push({ code: "AI_KEY_CONFIGURED", ok: Boolean(source.GEMINI_API_KEY?.trim()), note_vi: "Chỉ kiểm tra có khóa Gemini; không gọi AI và không hiển thị khóa." });
  checks.push({ code: "AI_MODEL_CONFIGURED", ok: Boolean(source.GEMINI_MODEL?.trim()), note_vi: "Chỉ kiểm tra model đã được cấu hình; không hiển thị giá trị biến môi trường." });
  checks.push({ code: "AI_QUOTA_CONFIGURED", ok: source.RATE_LIMIT_PER_HOUR === undefined || PositiveInteger.safeParse(source.RATE_LIMIT_PER_HOUR).success, note_vi: "Kiểm tra hạn mức AI theo cấu hình; mặc định 20 lượt/giờ nếu không đặt." });
  for (const [code, label, value] of [["COUNT_CASES", "Số ca", database.counts?.cases], ["COUNT_ELIGIBLE", "Số chỉ báo đủ điều kiện tra cứu", database.counts?.eligible], ["COUNT_CONFIRMED", "Số ca xác nhận lừa đảo", database.counts?.confirmed]] as const) {
    checks.push({ code, ok: value !== undefined, note_vi: value === undefined ? `${label}: chưa đọc được.` : `${label}: ${value}.` });
  }
  return { status: checks.every(check => check.ok) ? "ok" : "degraded", checked_at: new Date().toISOString(), checks };
}
