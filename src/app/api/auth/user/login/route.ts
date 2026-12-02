import { NextRequest, NextResponse } from "next/server";

/** URL cũ chỉ chuyển đến cổng chung, không có verifier hoặc hạn mức riêng. */
export async function POST(req: NextRequest) {
  return NextResponse.redirect(new URL("/api/auth/login", req.url), 307);
}
