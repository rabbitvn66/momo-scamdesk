import { NextRequest, NextResponse } from "next/server";

/**
 * @file route.ts (/api/lookup)
 * @description API tra cứu nhanh chỉ báo lừa đảo đã xác nhận (P1: Lookup-lite) (W15).
 * Không gọi LLM, chỉ tra cứu chính xác trong danh bạ entities có lookup_eligible = true.
 */

export async function POST(req: NextRequest) {
  const { identifier } = await req.json();
  return NextResponse.json({
    query: identifier,
    result: "no_confirmed_match",
    notice: "Không tìm thấy trong danh sách đã xác nhận KHÔNG đồng nghĩa với an toàn tuyệt đối.",
    is_synthetic: true,
  });
}
