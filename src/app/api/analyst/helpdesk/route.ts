import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAnalyst } from "@/lib/auth/session";
import { readBoundedJson } from "@/lib/http/body";
import { createErrorResponse } from "@/lib/http/errors";
import { createHelpdeskRequest, listHelpdeskRequests } from "@/lib/db/queries/helpdesk";

const Input = z.object({ summary: z.string().trim().min(10).max(1000), priority: z.enum(["low", "medium", "high"]) }).strict();
export const dynamic = "force-dynamic";

export async function GET() {
  const session = await requireAnalyst();
  if (session instanceof NextResponse) return session;
  try { return NextResponse.json({ items: await listHelpdeskRequests() }, { headers: { "Cache-Control": "no-store" } }); }
  catch { return createErrorResponse("db_unavailable", "Không tải được hàng đợi hỗ trợ CNTT."); }
}

export async function POST(req: NextRequest) {
  const session = await requireAnalyst();
  if (session instanceof NextResponse) return session;
  if (!session.userId) return createErrorResponse("unauthorized", "Vui lòng đăng nhập lại.");
  const body = await readBoundedJson(req, 2048);
  if (!body.ok) return createErrorResponse(body.code === "too_large" ? "too_large" : "invalid_input", "Yêu cầu không hợp lệ.");
  const parsed = Input.safeParse(body.body);
  if (!parsed.success) return createErrorResponse("invalid_input", "Nội dung yêu cầu không hợp lệ.");
  try { return NextResponse.json({ item: await createHelpdeskRequest({ ...parsed.data, actorId: session.userId }) }, { status: 201 }); }
  catch { return createErrorResponse("db_unavailable", "Không tạo được yêu cầu hỗ trợ CNTT."); }
}
