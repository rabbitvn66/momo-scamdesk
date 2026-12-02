import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { SESSION_COOKIE_NAME, createSessionToken, verifySessionToken, type SessionData } from "./token";
import { getSessionSecret } from "../config/env";
import { createErrorResponse } from "../http/errors";

/**
 * @file session.ts
 * @description Quản lý phiên làm việc bằng JWT HS256 ký qua thư viện jose.
 * Cookie và guard dùng phía server; Middleware nhập JWT primitives từ token.ts.
 */

export { SESSION_COOKIE_NAME, createSessionToken, verifySessionToken, type SessionData } from "./token";

/**
 * Lấy thông tin phiên hiện tại từ cookie store
 */
export async function getSession(): Promise<SessionData> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    const secret = getSessionSecret();
    return await verifySessionToken(token, secret);
  } catch {
    return { role: "anonymous" };
  }
}

/** Đặt cookie dùng chung; vai trò chỉ do server lựa chọn sau xác thực. */
export async function setSession(
  role: Exclude<SessionData["role"], "anonymous">,
  userId = `demo-${role}-01`
): Promise<void> {
  const token = await createSessionToken({ role, userId }, getSessionSecret());
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 60 * 60 * 8,
    path: "/",
  });
  // Xóa cookie cũ khi nâng cấp, không chấp nhận nó để xác thực nữa.
  cookieStore.delete("scamdesk_analyst_session");
}

export async function setAnalystSession(userId = "demo-analyst-01"): Promise<void> {
  return setSession("analyst", userId);
}

export async function setUserSession(userId = "demo-user-01"): Promise<void> {
  return setSession("user", userId);
}

/**
 * Xóa cookie phiên khi đăng xuất
 */
export async function clearSession(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE_NAME);
  cookieStore.delete("scamdesk_analyst_session");
}

/**
 * Guard kiểm tra quyền Analyst cho các route handler.
 * - Trả về SessionData nếu hợp lệ.
 * - Trả về NextResponse 401 theo định dạng chuẩn nếu chưa xác thực.
 */
export async function requireAnalyst(): Promise<SessionData | NextResponse> {
  const session = await getSession();
  if (session.role !== "analyst") {
    try {
      const { headers } = await import("next/headers");
      const { extractClientIp } = await import("@/lib/http/ip");
      const { hashIp } = await import("@/lib/ratelimit");
      const { recordSecurityEvent } = await import("@/lib/security/events");
      const headerList = await headers();
      const ip = extractClientIp(headerList, "unknown");
      await recordSecurityEvent({
        code: "sec_unauthorized_access",
        ipHash: hashIp(ip),
        meta: { scope: "analyst_api" },
      });
    } catch {
      // Không làm hỏng phản hồi 401 nếu ngoài ngữ cảnh request hoặc thiếu config
    }
    return createErrorResponse("unauthorized", "Bạn không có quyền truy cập nội dung này.");
  }
  return session;
}

export async function requireUser(): Promise<SessionData | NextResponse> {
  const session = await getSession();
  if (session.role !== "user") {
    return createErrorResponse("unauthorized", "Bạn không có quyền truy cập nội dung này.");
  }
  return session;
}

/** Admin không kế thừa quyền analyst và ngược lại. */
export async function requireAdmin(): Promise<SessionData | NextResponse> {
  const session = await getSession();
  if (session.role !== "admin") {
    return createErrorResponse("unauthorized", "Bạn không có quyền truy cập nội dung này.");
  }
  return session;
}
