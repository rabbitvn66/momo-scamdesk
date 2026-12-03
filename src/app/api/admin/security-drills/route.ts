import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth/session";
import { readBoundedJson } from "@/lib/http/body";
import { createErrorResponse } from "@/lib/http/errors";
import { createSecurityDrillRun, listSecurityDrillRuns } from "@/lib/db/queries/securityDrills";

const Input = z.object({ quantity: z.number().int().min(1).max(5), mode: z.enum(["helpdesk", "mixed"]).default("helpdesk") }).strict()
  .refine(value => value.mode !== "mixed" || value.quantity >= 3);
export async function GET() {
  const session = await requireAdmin();
  if (session instanceof NextResponse) return session;
  try { return NextResponse.json({ items: await listSecurityDrillRuns() }, { headers: { "Cache-Control": "no-store" } }); }
  catch { return createErrorResponse("db_unavailable", "Không tải được lịch sử diễn tập."); }
}
export async function POST(request: NextRequest) {
  const session = await requireAdmin();
  if (session instanceof NextResponse) return session;
  if (!session.userId) return createErrorResponse("unauthorized", "Vui lòng đăng nhập lại.");
  const body = await readBoundedJson(request, 1024);
  const parsed = Input.safeParse(body.ok ? body.body : null);
  if (!parsed.success) return createErrorResponse("invalid_input", "Chọn từ 1–5 lượt CNTT hoặc 3–5 lượt đa loại.");
  try { const run = await createSecurityDrillRun(session.userId, parsed.data.quantity, parsed.data.mode); return NextResponse.json({ id: run.id }, { status: 201 }); }
  catch { return createErrorResponse("db_unavailable", "Chưa tạo được đợt diễn tập."); }
}
