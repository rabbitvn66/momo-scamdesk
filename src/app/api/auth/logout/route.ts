import { NextResponse } from "next/server";
import { clearSession } from "@/lib/auth/session";

/**
 * @file route.ts (/api/auth/logout)
 * @description Đăng xuất khỏi phiên Analyst và xóa cookie (W3).
 */

export async function POST() {
  await clearSession();
  return NextResponse.json({ success: true, message: "Đã đăng xuất" });
}
