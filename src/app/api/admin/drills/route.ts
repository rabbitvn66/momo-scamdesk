import { BODY_LIMITS, readBoundedJson } from "@/lib/http/body";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth/session";
import { createErrorResponse } from "@/lib/http/errors";
import { createDrillAssignment, listDrillAssignments } from "@/lib/db/queries/drills";
import { getDrillAuditEvents } from "@/lib/db/queries/audit";
import { TRAINING_SCENARIO_VERSION } from "@/lib/sim/training-schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const RequestSchema = z.object({ scenario_version: z.literal(TRAINING_SCENARIO_VERSION) }).strict();

export async function GET() {
  const session = await requireAdmin();
  if (session instanceof NextResponse) return session;
  try {
    const [assignments, events] = await Promise.all([listDrillAssignments(), getDrillAuditEvents()]);
    return NextResponse.json({ assignments, events }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return createErrorResponse("db_unavailable", "Không tải được các đợt diễn tập. Vui lòng thử lại sau.");
  }
}

export async function POST(req: NextRequest) {
  const session = await requireAdmin();
  if (session instanceof NextResponse) return session;
  if (!session.userId) return createErrorResponse("unauthorized", "Vui lòng đăng nhập lại.");
  const bodyRead = await readBoundedJson(req, BODY_LIMITS.statusUpdate);
  if (!bodyRead.ok && bodyRead.code === "too_large") return createErrorResponse("too_large", "Dữ liệu yêu cầu vượt quá giới hạn cho phép.");
  const parsed = RequestSchema.safeParse(bodyRead.ok ? bodyRead.body : null);
  if (!parsed.success) return createErrorResponse("invalid_input", "Kịch bản không hợp lệ.");
  try {
    const assignment = await createDrillAssignment(session.userId);
    return NextResponse.json({ id: assignment.id }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch {
    return createErrorResponse("db_unavailable", "Chưa kích hoạt được diễn tập. Vui lòng thử lại sau.");
  }
}
