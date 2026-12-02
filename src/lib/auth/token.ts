import { SignJWT } from "jose/jwt/sign";
import { jwtVerify } from "jose/jwt/verify";

// Edge-safe JWT primitives; no cookies, database or Node-only security logging.
export const SESSION_COOKIE_NAME = "scamdesk_session";
const SESSION_EXPIRATION_TIME = "8h";

export interface SessionData {
  role: "analyst" | "user" | "admin" | "anonymous";
  userId?: string;
}

interface JWTPayloadData {
  role: "analyst" | "user" | "admin";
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

    if (payload.role === "analyst" || payload.role === "user" || payload.role === "admin") {
      return {
        role: payload.role,
        userId:
          typeof payload.userId === "string"
            ? payload.userId
            : `demo-${payload.role}-01`,
      };
    }
    return { role: "anonymous" };
  } catch {
    // Bất kỳ lỗi xác thực nào (hết hạn, sai secret, sai alg, token rác) -> anonymous
    return { role: "anonymous" };
  }
}
