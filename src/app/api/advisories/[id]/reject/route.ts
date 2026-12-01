import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAnalyst } from "@/lib/auth/session";
import { audit } from "@/lib/audit";
import { createErrorResponse } from "@/lib/http/errors";
import { getAdvisoryById, updateAdvisory } from "@/lib/db/queries/advisories";

const RejectSchema = z.object({
  reason: z.string().trim().min(10, "Lý do từ chối phải có ít nhất 10 ký tự.").max(500),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await requireAnalyst();
  if (session instanceof NextResponse) return session;

  const { id } = await context.params;
  const existing = await getAdvisoryById(id);
  if (!existing.ok) return createErrorResponse("db_unavailable", "Bảng advisories chưa sẵn sàng.");
  if (!existing.item) return createErrorResponse("not_found", "Không tìm thấy cảnh báo.");

  if (existing.item.status !== "suggested" && existing.item.status !== "draft") {
    return createErrorResponse("invalid_input", "Chỉ có thể từ chối từ trạng thái gợi ý hoặc bản nháp.");
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return createErrorResponse("invalid_input", "Dữ liệu JSON không hợp lệ.");
  }

  const parsed = RejectSchema.safeParse(body);
  if (!parsed.success) {
    return createErrorResponse(
      "invalid_input",
      parsed.error.issues[0]?.message ?? "Dữ liệu đầu vào không hợp lệ."
    );
  }

  const updated = await updateAdvisory(id, {
    status: "rejected",
    review_note: parsed.data.reason,
  });

  if (!updated.ok || !updated.item) {
    return createErrorResponse("db_unavailable", "Không thể từ chối cảnh báo.");
  }

  await audit({
    actor: "analyst",
    action: "advisory_rejected",
    targetType: "advisory",
    targetId: id,
    detail: {
      advisory_id: id,
      category: updated.item.category,
      audience: updated.item.audience,
    },
  });

  return NextResponse.json({ success: true, item: updated.item });
}
