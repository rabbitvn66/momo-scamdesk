import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAnalyst } from "@/lib/auth/session";
import { readBoundedJson } from "@/lib/http/body";
import { createErrorResponse } from "@/lib/http/errors";
import { WorkQueueSchema } from "@/lib/sim/mixed-drill-schema";
import { advanceWorkItem, listWorkItems } from "@/lib/db/queries/securityDrillWork";

const Input = z.discriminatedUnion("action", [
  z.object({ id: z.string().uuid(), action: z.literal("claim") }).strict(),
  z.object({ id: z.string().uuid(), action: z.literal("resolve"), decision: z.enum(["needs_review", "cleared"]) }).strict(),
]);
export const dynamic = "force-dynamic";
export async function GET(request: NextRequest) {
  const session = await requireAnalyst();
  if (session instanceof NextResponse) return session;
  if (!session.userId) return createErrorResponse("unauthorized", "Vui lòng đăng nhập lại.");
  const queue = WorkQueueSchema.safeParse(request.nextUrl.searchParams.get("queue"));
  if (!queue.success) return createErrorResponse("invalid_input", "Hàng đợi không hợp lệ.");
  try { return NextResponse.json({ items: await listWorkItems(queue.data, session.userId) }, { headers: { "Cache-Control": "no-store" } }); }
  catch { return createErrorResponse("db_unavailable", "Không tải được công việc."); }
}
export async function POST(request: NextRequest) {
  const session = await requireAnalyst();
  if (session instanceof NextResponse) return session;
  if (!session.userId) return createErrorResponse("unauthorized", "Vui lòng đăng nhập lại.");
  const body = await readBoundedJson(request, 1024);
  const parsed = Input.safeParse(body.ok ? body.body : null);
  if (!parsed.success) return createErrorResponse("invalid_input", "Thao tác không hợp lệ.");
  try {
    const input = parsed.data;
    const applied = await advanceWorkItem(input.id, session.userId, input.action, input.action === "resolve" ? input.decision : undefined);
    return applied ? NextResponse.json({ applied: true }) : createErrorResponse("invalid_input", "Công việc đã thay đổi hoặc bạn không có quyền xử lý.");
  } catch { return createErrorResponse("db_unavailable", "Không lưu được công việc."); }
}
