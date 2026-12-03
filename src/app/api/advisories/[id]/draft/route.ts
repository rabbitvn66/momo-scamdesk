import { BODY_LIMITS, readBoundedJson } from "@/lib/http/body";
import { NextRequest, NextResponse } from "next/server";
import { requireAnalyst } from "@/lib/auth/session";
import { createErrorResponse } from "@/lib/http/errors";
import { AdvisoryVersionSchema, matchesAdvisoryVersion } from "@/lib/advisories/editorial";
import { draftAdvisoryWithAI } from "@/lib/advisories/draft";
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

  if (existing.item.origin === "news" || !["suggested", "draft"].includes(existing.item.status)) {
    return createErrorResponse("invalid_input", "Không soạn lại tin tham khảo báo chí hoặc bản tin đã kết thúc bằng mẫu tổng hợp AI.");
  }
  const bodyRead = await readBoundedJson(req, BODY_LIMITS.statusUpdate);
  if (!bodyRead.ok && bodyRead.code === "too_large") return createErrorResponse("too_large", "Dữ liệu yêu cầu vượt quá giới hạn cho phép.");
  const parsed = AdvisoryVersionSchema.safeParse(bodyRead.ok ? bodyRead.body : null);
  if (!parsed.success || !matchesAdvisoryVersion(existing.item.updated_at, parsed.data.expected_updated_at)) return createErrorResponse("invalid_input", "Bản tin đã thay đổi. Vui lòng tải lại.");
  const drafted = await draftAdvisoryWithAI(existing.item);
  const updated = await updateAdvisory(id, {
    status: "draft",
    content: drafted.content as unknown as Record<string, unknown>,
    ai_meta: drafted.ai_meta as unknown as Record<string, unknown>,
  }, existing.item, { action: "advisory_drafted", analystId: session.userId ?? "analyst" });

  if (!updated.ok) return createErrorResponse("db_unavailable", "Không thể lưu bản nháp AI và nhật ký.");
  if (!updated.item) return createErrorResponse("invalid_input", "Bản tin đã thay đổi. Vui lòng tải lại.");

  return NextResponse.json({ success: true, item: updated.item });
}
