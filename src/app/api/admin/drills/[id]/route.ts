import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth/session";
import { createErrorResponse } from "@/lib/http/errors";
import { getAdminDrillAssignment } from "@/lib/db/queries/drills";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const session = await requireAdmin();
  if (session instanceof NextResponse) return session;
  const id = z.string().uuid().safeParse((await context.params).id);
  if (!id.success) return createErrorResponse("invalid_input", "Mã đợt diễn tập không hợp lệ.");
  try {
    const assignment = await getAdminDrillAssignment(id.data);
    if (!assignment) return createErrorResponse("not_found", "Không tìm thấy đợt diễn tập.");
    return NextResponse.json(assignment, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return createErrorResponse("db_unavailable", "Không tải được chi tiết đợt diễn tập.");
  }
}
