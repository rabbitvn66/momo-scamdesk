import { BODY_LIMITS, readJsonBodyOrError } from "@/lib/http/body";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import crypto from "crypto";
import { setSession } from "@/lib/auth/session";
import { redirectForRole } from "@/lib/auth/redirect";
import { getAuthEnv } from "@/lib/config/env";
import { createErrorResponse, createRateLimitResponse } from "@/lib/http/errors";
import { extractClientIp } from "@/lib/http/ip";
import { hashIp } from "@/lib/ratelimit";
import { checkLoginThrottle, recordLoginFailure } from "@/lib/auth/login-throttle";
import { audit } from "@/lib/audit";
import { evaluateSecurityRules } from "@/lib/security/rules";

export const runtime = "nodejs";

/**
 * @file route.ts (/api/auth/login)
 * @description Một cổng đăng nhập cho ba vai trò, constant-time comparison, throttle chung theo IP băm và audit.
 */

const loginSchema = z.object({
  email: z.string().min(1, "Email không được để trống").max(320),
  password: z.string().min(1, "Mật khẩu không được để trống").max(1024),
  from: z.string().max(200).optional(),
}).strict();

function safeCompare(a: string, b: string): boolean {
  // Hai digest luôn cùng 32 byte; không rẽ nhánh theo độ dài thông tin đăng nhập.
  const digestA = crypto.createHash("sha256").update(a, "utf8").digest();
  const digestB = crypto.createHash("sha256").update(b, "utf8").digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

async function safeLoginAudit(
  action: "sec_login_success" | "sec_login_failed" | "sec_login_throttled",
  ipHashPrefix: string,
  reasonCode: string
) {
  try {
    await audit({
      actor: "system",
      action,
      targetType: "auth",
      targetId: "login",
      detail: {
        ip_hash_prefix: ipHashPrefix,
        reason_code: reasonCode,
        scope: "login",
      },
    });
  } catch {
    console.error("[Login Audit Error]");
  }
}

export async function POST(req: NextRequest) {
  const bodyRead = await readJsonBodyOrError(req, BODY_LIMITS.login, { invalid: "Dữ liệu JSON không hợp lệ" });
  if (!bodyRead.ok) return bodyRead.response;
  const body: unknown = bodyRead.body;

  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return createErrorResponse("invalid_input", "Dữ liệu đăng nhập không hợp lệ");
  }

  let authEnv: ReturnType<typeof getAuthEnv>;
  try {
    authEnv = getAuthEnv();
  } catch {
    // Không ghi giá trị cấu hình, email hoặc mật khẩu vào log.
    console.error("[Login Config Error]: Kiểm tra SESSION_SECRET và các cặp USER_DEMO_EMAIL/USER_DEMO_PASSWORD, ANALYST_DEMO_EMAIL/ANALYST_DEMO_PASSWORD, ADMIN_DEMO_EMAIL/ADMIN_DEMO_PASSWORD");
    await safeLoginAudit("sec_login_failed", "unconfigured", "config_error");
    return createErrorResponse("degraded", "Cấu hình đăng nhập chưa sẵn sàng");
  }

  const clientIp = extractClientIp(req.headers, "unknown");
  const ipHash = hashIp(clientIp, authEnv.SESSION_SECRET);
  const ipHashPrefix = ipHash.slice(0, 12);

  const throttle = await checkLoginThrottle(ipHash, "login");
  if (throttle.dbError) {
    return createErrorResponse(
      "degraded",
      "Hệ thống đăng nhập tạm thời không khả dụng, vui lòng thử lại sau."
    );
  }
  if (!throttle.allowed) {
    await safeLoginAudit("sec_login_throttled", ipHashPrefix, "throttled");
    await evaluateSecurityRules("sec_login_throttled", ipHash).catch(() => {});
    return createRateLimitResponse(throttle.retryAfterSeconds);
  }

  const { email, password } = parsed.data;
  const accounts = [
    { role: "user", email: authEnv.USER_DEMO_EMAIL, password: authEnv.USER_DEMO_PASSWORD },
    { role: "analyst", email: authEnv.ANALYST_DEMO_EMAIL, password: authEnv.ANALYST_DEMO_PASSWORD },
    { role: "admin", email: authEnv.ADMIN_DEMO_EMAIL, password: authEnv.ADMIN_DEMO_PASSWORD },
  ] as const;
  // Luôn so cả email lẫn mật khẩu của cả ba vai trò trước khi chọn kết quả.
  const matches = accounts.map((account) => {
    const emailMatches = safeCompare(email.trim().toLowerCase(), account.email?.trim().toLowerCase() ?? "");
    const passwordMatches = safeCompare(password, account.password ?? "");
    return { ...account, matches: Boolean(account.email && account.password) && emailMatches && passwordMatches };
  }).filter((account) => account.matches);
  const account = matches.length === 1 ? matches[0] : undefined;

  if (!account) {
    await recordLoginFailure(ipHash, "login");
    await safeLoginAudit("sec_login_failed", ipHashPrefix, "bad_credentials");
    await evaluateSecurityRules("sec_login_failed", ipHash).catch(() => {});
    return createErrorResponse("unauthorized", "Email hoặc mật khẩu không chính xác");
  }

  try {
    await setSession(account.role);
  } catch {
    return createErrorResponse("degraded", "Hệ thống đăng nhập tạm thời không khả dụng, vui lòng thử lại sau.");
  }
  await safeLoginAudit("sec_login_success", ipHashPrefix, "ok");

  return NextResponse.json({
    success: true,
    message: "Đăng nhập thành công",
    role: account.role,
    redirectTo: redirectForRole(account.role, parsed.data.from),
  });
}
