import { BODY_LIMITS, readJsonBodyOrError } from "@/lib/http/body";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAnalyst } from "@/lib/auth/session";
import { createErrorResponse } from "@/lib/http/errors";
import { getAdvisoryById, updateAdvisory } from "@/lib/db/queries/advisories";

import { AdvisoryVersionSchema, matchesAdvisoryVersion } from "@/lib/advisories/editorial";

const RejectSchema = AdvisoryVersionSchema.extend({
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

  const bodyRead = await readJsonBodyOrError(req, BODY_LIMITS.statusUpdate, { invalid: "Dữ liệu JSON không hợp lệ." });
  if (!bodyRead.ok) return bodyRead.response;
  const body: unknown = bodyRead.body;

  const parsed = RejectSchema.safeParse(body);
  if (!parsed.success) {
    return createErrorResponse(
      "invalid_input",
      parsed.error.issues[0]?.message ?? "Dữ liệu đầu vào không hợp lệ."
    );
  }

  if (!matchesAdvisoryVersion(existing.item.updated_at, parsed.data.expected_updated_at)) return createErrorResponse("invalid_input", "Bản tin đã thay đổi. Vui lòng tải lại.");
  const updated = await updateAdvisory(id, {
    status: "rejected",
    review_note: parsed.data.reason,
  }, existing.item, { action: "advisory_rejected", analystId: session.userId ?? "analyst" });

  if (!updated.ok) return createErrorResponse("db_unavailable", "Không thể từ chối cảnh báo và nhật ký.");
  if (!updated.item) return createErrorResponse("invalid_input", "Bản tin đã thay đổi. Vui lòng tải lại.");

  return NextResponse.json({ success: true, item: updated.item });
}
