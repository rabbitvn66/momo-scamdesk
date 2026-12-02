import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth/session";
import { cancelDrillAssignment } from "@/lib/db/queries/drills";
import { createErrorResponse } from "@/lib/http/errors";

export const runtime = "nodejs";

export async function POST(_req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const session = await requireAdmin();
  if (session instanceof NextResponse) return session;
  if (!session.userId) return createErrorResponse("unauthorized", "Vui lòng đăng nhập lại.");
  const parsed = z.string().uuid().safeParse((await context.params).id);
  if (!parsed.success) return createErrorResponse("invalid_input", "Đợt diễn tập không hợp lệ.");
  try {
    const cancelled = await cancelDrillAssignment(parsed.data, session.userId);
    if (!cancelled) return createErrorResponse("invalid_input", "Chỉ có thể huỷ đợt đang chờ bắt đầu. Vui lòng tải lại danh sách.");
    return NextResponse.json({ cancelled: true });
  } catch {
    return createErrorResponse("db_unavailable", "Chưa huỷ được đợt diễn tập. Vui lòng thử lại sau.");
  }
}
