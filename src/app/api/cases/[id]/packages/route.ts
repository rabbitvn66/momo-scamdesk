import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";

/**
 * @file route.ts (/api/cases/[id]/packages)
 * @description POST: Tạo bản nháp gói đề nghị hành động (Owner Action Package).
 * Chỉ tạo nháp từ mẫu có sẵn (Risk lead, Pháp chế) với nhãn illustrative, KHÔNG tự gửi ra ngoài.
 */

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (session.role !== "analyst") {
    return NextResponse.json({ error: "Không có quyền" }, { status: 403 });
  }

  const { id } = await params;
  const { recipient } = await req.json();

  return NextResponse.json({
    id: crypto.randomUUID(),
    case_id: id,
    recipient,
    status: "draft",
    label: "illustrative",
  });
}
