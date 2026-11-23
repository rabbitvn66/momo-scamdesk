import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { getLinksForCase } from "@/lib/db/queries/links";
import { audit } from "@/lib/audit";

/**
 * @file route.ts (/api/cases/[id]/links)
 * @description 
 * - GET: Lấy danh sách ứng viên liên kết chiến thuật (Tactic Profile matching).
 * - POST: Analyst quyết định liên kết: confirm (xác nhận), reject (từ chối), remove (gỡ khỏi hiển thị).
 * Bắt buộc ghi audit event và lưu lý do quyết định.
 */

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (session.role !== "analyst") {
    return NextResponse.json({ error: "Không có quyền truy cập" }, { status: 403 });
  }

  const { id } = await params;
  const links = await getLinksForCase(id);
  return NextResponse.json({ links });
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (session.role !== "analyst") {
    return NextResponse.json({ error: "Không có quyền truy cập" }, { status: 403 });
  }

  const { id } = await params;
  const { linkId, decision, reason } = await req.json();

  await audit({
    actor: "analyst",
    action: `decision_${decision}`,
    targetType: "case_link",
    targetId: linkId,
    detail: { case_id: id, reason },
  });

  return NextResponse.json({ success: true });
}
