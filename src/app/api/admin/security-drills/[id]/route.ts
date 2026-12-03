import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth/session";
import { readBoundedJson } from "@/lib/http/body";
import { createErrorResponse } from "@/lib/http/errors";
import { activateSecurityDrillRun, endSecurityDrillRun, getSecurityDrillRun } from "@/lib/db/queries/securityDrills";

import { evaluateDrillScenario } from "@/lib/db/queries/securityDrillWork";

const Action = z.discriminatedUnion("action", [z.object({ action: z.literal("activate") }).strict(),
  z.object({ action: z.literal("end") }).strict(), z.object({ action: z.literal("evaluate"), scenario_id: z.string().uuid() }).strict()]);
export const maxDuration = 60;
const paramsId = (ctx: { params: Promise<{ id: string }> }) => ctx.params.then(params => z.string().uuid().safeParse(params.id));
export async function GET(_request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const session = await requireAdmin();
  if (session instanceof NextResponse) return session;
  const id = await paramsId(ctx);
  if (!id.success) return createErrorResponse("invalid_input", "Mã đợt không hợp lệ.");
  try { const run = await getSecurityDrillRun(id.data); return run ? NextResponse.json(run, { headers: { "Cache-Control": "no-store" } }) : createErrorResponse("not_found", "Không tìm thấy đợt diễn tập."); }
  catch { return createErrorResponse("db_unavailable", "Không tải được đợt diễn tập."); }
}
export async function PATCH(request: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const session = await requireAdmin();
  if (session instanceof NextResponse) return session;
  if (!session.userId) return createErrorResponse("unauthorized", "Vui lòng đăng nhập lại.");
  const id = await paramsId(ctx);
  if (!id.success) return createErrorResponse("invalid_input", "Mã đợt không hợp lệ.");
  const body = await readBoundedJson(request, 1024);
  const parsed = Action.safeParse(body.ok ? body.body : null);
  if (!parsed.success) return createErrorResponse("invalid_input", "Thao tác không hợp lệ.");
  try {
    if (parsed.data.action === "evaluate") {
      const applied = await evaluateDrillScenario(id.data, parsed.data.scenario_id, session.userId);
      return applied ? NextResponse.json({ applied: true }) : createErrorResponse("invalid_input", "Tình huống không còn chờ phân tích hoặc đang được xử lý.");
    }
    const run = parsed.data.action === "activate" ? await activateSecurityDrillRun(id.data, session.userId) : await endSecurityDrillRun(id.data, session.userId);
    if (!run) return createErrorResponse("invalid_input", "Đợt đã chuyển trạng thái. Vui lòng tải lại.");
    return NextResponse.json({ id: run.id, status: run.status });
  } catch { return createErrorResponse("db_unavailable", "Không cập nhật được đợt diễn tập."); }
}
