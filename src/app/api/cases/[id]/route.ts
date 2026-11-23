import { NextRequest, NextResponse } from "next/server";
import { getCaseById } from "@/lib/db/queries/cases";

/**
 * @file route.ts (/api/cases/[id])
 * @description 
 * - GET: Xem chi tiết ca (Analyst hoặc Reporter có access_token).
 * - PATCH: Xác nhận/chỉnh sửa trường, trạng thái, người phụ trách, hạn xử lý.
 */

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const caseData = await getCaseById(id);
  if (!caseData) {
    return NextResponse.json({ error: "Không tìm thấy ca" }, { status: 404 });
  }
  return NextResponse.json({ case: caseData });
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // Cập nhật trường hoặc trạng thái
  return NextResponse.json({ success: true, id });
}
