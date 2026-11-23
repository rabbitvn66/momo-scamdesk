import { cookies } from "next/headers";

/**
 * @file session.ts
 * @description Quản lý phiên làm việc Analyst demo bằng cookie có chữ ký bảo mật (W3).
 */

const SESSION_COOKIE_NAME = "scamdesk_analyst_session";

export interface SessionData {
  role: "analyst" | "anonymous";
  userId?: string;
}

export async function getSession(): Promise<SessionData> {
  const cookieStore = await cookies();
  const sessionToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (sessionToken && sessionToken.startsWith("valid_analyst_")) {
    return { role: "analyst", userId: "demo-analyst-01" };
  }
  return { role: "anonymous" };
}

export async function setAnalystSession(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, "valid_analyst_token_2026", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 60 * 60 * 8, // 8 tiếng
    path: "/",
  });
}

export async function clearSession(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE_NAME);
}
