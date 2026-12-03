import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAnalyst } from "@/lib/auth/session";
import { readBoundedJson } from "@/lib/http/body";
import { createErrorResponse } from "@/lib/http/errors";
import { advanceHelpdeskRequest } from "@/lib/db/queries/helpdesk";

const Input = z.discriminatedUnion("action", [z.object({ action: z.literal("claim") }).strict(), z.object({ action: z.literal("resolve") }).strict()]);
export async function PATCH(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const session = await requireAnalyst();
  if (session instanceof NextResponse) return session;
  if (!session.userId) return createErrorResponse("unauthorized", "Vui lòng đăng nhập lại.");
  const { id } = await ctx.params;
  if (!z.string().uuid().safeParse(id).success) return createErrorResponse("invalid_input", "Mã yêu cầu không hợp lệ.");
  const body = await readBoundedJson(req, 1024);
  const parsed = Input.safeParse(body.ok ? body.body : null);
  if (!parsed.success) return createErrorResponse("invalid_input", "Thao tác không hợp lệ.");
  try {
    const item = await advanceHelpdeskRequest(id, parsed.data.action === "claim" ? "open" : "in_progress", parsed.data.action === "claim" ? "in_progress" : "resolved", session.userId);
    if (!item) return createErrorResponse("invalid_input", "Trạng thái yêu cầu đã thay đổi. Vui lòng tải lại.");
    return NextResponse.json({ item });
  } catch { return createErrorResponse("db_unavailable", "Không cập nhật được yêu cầu."); }
}
