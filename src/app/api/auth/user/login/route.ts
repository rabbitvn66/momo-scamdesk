import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import crypto from "crypto";
import { setUserSession } from "@/lib/auth/session";
import { getUserAuthEnv } from "@/lib/config/env";
import { createErrorResponse, createRateLimitResponse } from "@/lib/http/errors";
import { extractClientIp } from "@/lib/http/ip";
import { hashIp } from "@/lib/ratelimit";
import { checkLoginThrottle, recordLoginFailure } from "@/lib/auth/login-throttle";
import { audit } from "@/lib/audit";
import { evaluateSecurityRules } from "@/lib/security/rules";

export const runtime = "nodejs";

const loginSchema = z.object({
  email: z.string().min(1, "Email không được để trống"),
  password: z.string().min(1, "Mật khẩu không được để trống"),
});

function safeCompare(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) {
    crypto.timingSafeEqual(bufA, bufA);
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

async function safeUserLoginAudit(
  action: "sec_login_success" | "sec_login_failed" | "sec_login_throttled",
  ipHashPrefix: string,
  reasonCode: string
) {
  try {
    await audit({
      actor: "system",
      action,
      targetType: "auth",
      targetId: "user_login",
      detail: {
        ip_hash_prefix: ipHashPrefix,
        reason_code: reasonCode,
        scope: "user",
      },
    });
  } catch (err) {
    console.error("[User Login Audit Error]:", err);
  }
}

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return createErrorResponse("invalid_input", "Dữ liệu JSON không hợp lệ");
  }

  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return createErrorResponse("invalid_input", "Dữ liệu đăng nhập không hợp lệ");
  }

  let userEnv: ReturnType<typeof getUserAuthEnv>;
  try {
    userEnv = getUserAuthEnv();
  } catch (error) {
    const missingNames = ["USER_DEMO_EMAIL", "USER_DEMO_PASSWORD", "SESSION_SECRET"].filter(
      (name) => !process.env[name]
    );
    console.error(
      "[User Login Config Error]: Thiếu hoặc sai biến môi trường:",
      missingNames.length > 0
        ? missingNames.join(", ")
        : error instanceof Error
          ? error.message
          : "unknown"
    );
    await safeUserLoginAudit("sec_login_failed", "unconfigured", "config_error");
    return createErrorResponse("degraded", "Cấu hình đăng nhập chưa sẵn sàng");
  }

  const clientIp = extractClientIp(req.headers, "unknown");
  const ipHash = hashIp(clientIp, userEnv.SESSION_SECRET);
  const ipHashPrefix = ipHash.slice(0, 12);

  const throttle = await checkLoginThrottle(ipHash, "user");
  if (throttle.dbError) {
    return createErrorResponse(
      "degraded",
      "Hệ thống đăng nhập tạm thời không khả dụng, vui lòng thử lại sau."
    );
  }
  if (!throttle.allowed) {
    await safeUserLoginAudit("sec_login_throttled", ipHashPrefix, "throttled");
    await evaluateSecurityRules("sec_login_throttled", ipHash).catch(() => {});
    return createRateLimitResponse(throttle.retryAfterSeconds);
  }

  const { email, password } = parsed.data;
  const isEmailValid = safeCompare(
    email.trim().toLowerCase(),
    userEnv.USER_DEMO_EMAIL.trim().toLowerCase()
  );
  const isPasswordValid = safeCompare(password, userEnv.USER_DEMO_PASSWORD);

  if (!isEmailValid || !isPasswordValid) {
    await recordLoginFailure(ipHash, "user");
    await safeUserLoginAudit("sec_login_failed", ipHashPrefix, "bad_credentials");
    await evaluateSecurityRules("sec_login_failed", ipHash).catch(() => {});
    return createErrorResponse("unauthorized", "Email hoặc mật khẩu không chính xác");
  }

  await setUserSession("demo-user-01");
  await safeUserLoginAudit("sec_login_success", ipHashPrefix, "ok");

  return NextResponse.json({
    success: true,
    message: "Đăng nhập thành công",
  });
}
