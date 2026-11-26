import { NextRequest, NextResponse } from "next/server";
import { setAnalystSession } from "@/lib/auth/session";

/**
 * @file route.ts (/api/auth/login)
 * @description Xử lý đăng nhập Analyst demo và đặt cookie phiên (W3).
 */

export async function POST(req: NextRequest) {
  try {
    const { password } = await req.json();
    const correctPassword = process.env.ANALYST_PASSWORD;
    if (!correctPassword) {
      return NextResponse.json({ error: "Server chưa cấu hình ANALYST_PASSWORD" }, { status: 500 });
    }

    if (password === correctPassword) {
      await setAnalystSession();
      return NextResponse.json({ success: true, message: "Đăng nhập thành công" });
    }

    return NextResponse.json({ success: false, message: "Mật khẩu không chính xác" }, { status: 401 });
  } catch {
    return NextResponse.json({ success: false, message: "Lỗi xử lý yêu cầu" }, { status: 400 });
  }
}
