import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/session";
import { createErrorResponse } from "@/lib/http/errors";
import { AdminDrillAuditFilterSchema, listAdminDrillAudit } from "@/lib/db/queries/adminDrillAudit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const session = await requireAdmin();
  if (session instanceof NextResponse) return session;
  const filters = AdminDrillAuditFilterSchema.safeParse({
    page: req.nextUrl.searchParams.get("page") ?? undefined,
    assignmentId: req.nextUrl.searchParams.get("assignmentId") ?? undefined,
  });
  if (!filters.success) return createErrorResponse("invalid_input", "Bộ lọc nhật ký không hợp lệ.");
  try {
    return NextResponse.json(await listAdminDrillAudit(filters.data), { headers: { "Cache-Control": "no-store" } });
  } catch {
    return createErrorResponse("db_unavailable", "Không tải được nhật ký diễn tập.");
  }
}
