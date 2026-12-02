import { NextRequest, NextResponse } from "next/server";
import { requireAnalyst } from "@/lib/auth/session";
import { audit } from "@/lib/audit";
import { createErrorResponse } from "@/lib/http/errors";
import { draftAdvisoryWithAI } from "@/lib/advisories/draft";
import { getAdvisoryById, updateAdvisory } from "@/lib/db/queries/advisories";

export async function POST(
  _req: NextRequest,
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
  const drafted = await draftAdvisoryWithAI(existing.item);
  const updated = await updateAdvisory(id, {
    status: "draft",
    content: drafted.content as unknown as Record<string, unknown>,
    ai_meta: drafted.ai_meta as unknown as Record<string, unknown>,
  }, existing.item);

  if (!updated.ok || !updated.item) {
    return createErrorResponse("db_unavailable", "Không thể lưu bản nháp AI.");
  }

  await audit({
    actor: "analyst",
    action: "advisory_drafted",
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
