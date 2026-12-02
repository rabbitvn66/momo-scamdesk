import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth/session";
import { createErrorResponse } from "@/lib/http/errors";
import { getDrillAssignment } from "@/lib/db/queries/drills";
import { serializeAdminAssignment } from "@/lib/admin/drill-view";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const session = await requireAdmin();
  if (session instanceof NextResponse) return session;
  const id = z.string().uuid().safeParse((await context.params).id);
  if (!id.success) return createErrorResponse("invalid_input", "Mã đợt diễn tập không hợp lệ.");
  try {
    const row = await getDrillAssignment(id.data);
    if (!row) return createErrorResponse("not_found", "Không tìm thấy đợt diễn tập.");
    return NextResponse.json(serializeAdminAssignment(row), { headers: { "Cache-Control": "no-store" } });
  } catch {
    return createErrorResponse("db_unavailable", "Không tải được chi tiết đợt diễn tập.");
  }
}
