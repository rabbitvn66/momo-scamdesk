import { NextRequest, NextResponse } from "next/server";

/**
 * @file route.ts (/api/practice)
 * @description API phục vụ chế độ luyện tập P1: Practice-lite (W14).
 * Giới hạn tối đa N lượt chat với AI đóng vai simulator persona.
 */

export async function POST(req: NextRequest) {
  const { message } = await req.json();
  return NextResponse.json({
    reply: `[Mô phỏng luyện tập]: Kẻ lừa đang phản hồi lại tin nhắn: "${message}"`,
    is_synthetic: true,
  });
}
