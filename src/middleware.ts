import { NextRequest, NextResponse } from "next/server";
import { verifySessionToken, SESSION_COOKIE_NAME } from "@/lib/auth/token";
import { decideAccess } from "@/lib/auth/access";

/**
 * @file middleware.ts
 * @description Bảo vệ trang theo vai trò. Các API tự xác thực ở server.
 */

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = await verifySessionToken(token, process.env.SESSION_SECRET);

  const decision = decideAccess(pathname, session.role);
  if (decision.action === "redirect") {
    return NextResponse.redirect(new URL(decision.to, req.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/analyst/:path*", "/admin/:path*", "/me/:path*", "/practice/:path*"],
};
