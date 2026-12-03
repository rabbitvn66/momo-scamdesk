import { BODY_LIMITS, readBoundedJson } from "@/lib/http/body";
import { NextRequest, NextResponse } from "next/server";
import { requireAnalyst } from "@/lib/auth/session";
import { createErrorResponse } from "@/lib/http/errors";
import { AdvisoryVersionSchema, matchesAdvisoryVersion } from "@/lib/advisories/editorial";
import { getAdvisoryById, updateAdvisory } from "@/lib/db/queries/advisories";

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

  if (existing.item.status !== "published") {
    return createErrorResponse("invalid_input", "Chỉ có thể lưu trữ cảnh báo đang xuất bản.");
  }

  const bodyRead = await readBoundedJson(req, BODY_LIMITS.statusUpdate);
  if (!bodyRead.ok && bodyRead.code === "too_large") return createErrorResponse("too_large", "Dữ liệu yêu cầu vượt quá giới hạn cho phép.");
  const parsed = AdvisoryVersionSchema.safeParse(bodyRead.ok ? bodyRead.body : null);
  if (!parsed.success || !matchesAdvisoryVersion(existing.item.updated_at, parsed.data.expected_updated_at)) return createErrorResponse("invalid_input", "Bản tin đã thay đổi. Vui lòng tải lại.");
  const updated = await updateAdvisory(id, {
    status: "archived",
  }, existing.item, { action: "advisory_archived", analystId: session.userId ?? "analyst" });

  if (!updated.ok) return createErrorResponse("db_unavailable", "Không thể lưu trữ cảnh báo và nhật ký.");
  if (!updated.item) return createErrorResponse("invalid_input", "Bản tin đã thay đổi. Vui lòng tải lại.");

  return NextResponse.json({ success: true, item: updated.item });
}
