import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";

/**
 * @file route.ts (/api/cases/[id]/packages/[pid])
 * @description PATCH: Cập nhật trạng thái bản nháp (draft -> reviewed -> exported).
 */

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; pid: string }> }
) {
  const session = await getSession();
  if (session.role !== "analyst") {
    return NextResponse.json({ error: "Không có quyền" }, { status: 403 });
  }

  const { pid } = await params;
  const { status } = await req.json();

  return NextResponse.json({ success: true, package_id: pid, status });
}
