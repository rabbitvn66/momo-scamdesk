import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { SignJWT, jwtVerify } from "jose";
import { getSessionSecret } from "../config/env";
import { createErrorResponse } from "../http/errors";

/**
 * @file session.ts
 * @description Quản lý phiên làm việc Analyst demo bằng JWT HS256 ký qua thư viện jose.
 * Tương thích ở cả Node.js runtime và Edge/Middleware runtime.
 */

export const SESSION_COOKIE_NAME = "scamdesk_analyst_session";
const SESSION_EXPIRATION_TIME = "8h";

export interface SessionData {
  role: "analyst" | "user" | "anonymous";
  userId?: string;
}

interface JWTPayloadData {
  role: "analyst" | "user";
  userId: string;
}

/**
 * Lấy Secret Key dưới dạng Uint8Array cho jose
 */
function getSecretKey(secret?: string): Uint8Array {
  const secretString = secret || (typeof process !== "undefined" ? process.env.SESSION_SECRET : "") || "";
  if (!secretString) {
    throw new Error("SESSION_SECRET chưa được cấu hình");
  }
  return new TextEncoder().encode(secretString);
}

/**
 * Tạo token JWT HS256 có thời hạn 8 giờ
 */
export async function createSessionToken(
  payload: JWTPayloadData,
  secret?: string
): Promise<string> {
  const key = getSecretKey(secret);
  return await new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuedAt()
    .setExpirationTime(SESSION_EXPIRATION_TIME)
    .sign(key);
}

/**
 * Xác thực chuỗi token thuần túy (dùng chung cho cả getSession và middleware)
 */
export async function verifySessionToken(
  token: string | undefined | null,
  secret?: string
): Promise<SessionData> {
  if (!token || typeof token !== "string") {
    return { role: "anonymous" };
  }

  try {
    const key = getSecretKey(secret);
    const { payload } = await jwtVerify(token, key, {
      algorithms: ["HS256"], // Ngăn chặn tấn công alg: "none" hoặc thuật toán khác
    });

    if (payload.role === "analyst" || payload.role === "user") {
      return {
        role: payload.role,
        userId:
          typeof payload.userId === "string"
            ? payload.userId
            : payload.role === "analyst"
              ? "demo-analyst-01"
              : "demo-user-01",
      };
    }
    return { role: "anonymous" };
  } catch {
    // Bất kỳ lỗi xác thực nào (hết hạn, sai secret, sai alg, token rác) -> anonymous
    return { role: "anonymous" };
  }
}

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

/**
 * Đặt cookie phiên Analyst có chữ ký bảo mật
 */
export async function setAnalystSession(userId = "demo-analyst-01"): Promise<void> {
  const secret = getSessionSecret();
  const token = await createSessionToken({ role: "analyst", userId }, secret);

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 60 * 60 * 8, // 8 tiếng tính bằng giây
    path: "/",
  });
}

export async function setUserSession(userId = "demo-user-01"): Promise<void> {
  const secret = getSessionSecret();
  const token = await createSessionToken({ role: "user", userId }, secret);

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 60 * 60 * 8,
    path: "/",
  });
}

/**
 * Xóa cookie phiên khi đăng xuất
 */
export async function clearSession(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE_NAME);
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
    return createErrorResponse("unauthorized", "Yêu cầu đăng nhập tài khoản Analyst");
  }
  return session;
}

export async function requireUser(): Promise<SessionData | NextResponse> {
  const session = await getSession();
  if (session.role !== "user") {
    return createErrorResponse("unauthorized", "Yêu cầu đăng nhập tài khoản người dùng");
  }
  return session;
}
