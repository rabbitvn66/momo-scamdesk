import { NextRequest, NextResponse } from "next/server";
import { verifySessionToken, SESSION_COOKIE_NAME } from "@/lib/auth/session";

/**
 * @file middleware.ts
 * @description Bảo vệ các route /analyst/* (ngoại trừ /analyst/login).
 * Chuyển hướng người dùng về /analyst/login nếu chưa đăng nhập hoặc cookie không hợp lệ/hết hạn.
 */

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // Bỏ qua trang đăng nhập
  if (pathname === "/analyst/login") {
    return NextResponse.next();
  }

  // Kiểm tra cookie phiên
  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = await verifySessionToken(token, process.env.SESSION_SECRET);

  if (session.role !== "analyst") {
    const loginUrl = new URL("/analyst/login", req.url);
    // Lưu URL trước đó để redirect sau khi đăng nhập nếu cần
    loginUrl.searchParams.set("from", pathname);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/analyst/:path*"],
};
