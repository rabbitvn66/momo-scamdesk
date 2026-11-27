import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import crypto from "crypto";
import { setAnalystSession } from "@/lib/auth/session";
import { getAuthEnv } from "@/lib/config/env";
import { createErrorResponse } from "@/lib/http/errors";

export const runtime = "nodejs";

/**
 * @file route.ts (/api/auth/login)
 * @description Xử lý đăng nhập Analyst demo bằng constant-time comparison và đặt cookie JWT.
 */

const loginSchema = z.object({
  email: z.string().min(1, "Email không được để trống"),
  password: z.string().min(1, "Mật khẩu không được để trống"),
});

/**
 * So sánh chuỗi an toàn thời gian hằng (timing-safe equal)
 */
function safeCompare(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) {
    // Để tránh rò rỉ độ dài qua thời gian thực thi, vẫn thực hiện so sánh giả lập
    crypto.timingSafeEqual(bufA, bufA);
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = loginSchema.safeParse(body);

    if (!parsed.success) {
      return createErrorResponse("invalid_input", "Dữ liệu đăng nhập không hợp lệ");
    }

    const { email, password } = parsed.data;
    const authEnv = getAuthEnv();

    const isEmailValid = safeCompare(email.trim().toLowerCase(), authEnv.ANALYST_DEMO_EMAIL.trim().toLowerCase());
    const isPasswordValid = safeCompare(password, authEnv.ANALYST_DEMO_PASSWORD);

    // Không tiết lộ trường nào sai
    if (!isEmailValid || !isPasswordValid) {
      return createErrorResponse("unauthorized", "Email hoặc mật khẩu không chính xác");
    }

    await setAnalystSession("demo-analyst-01");
    return NextResponse.json({
      success: true,
      message: "Đăng nhập thành công",
    });
  } catch (error) {
    console.error("[Login Error]:", error);
    return createErrorResponse("degraded", "Lỗi xử lý yêu cầu đăng nhập");
  }
}
