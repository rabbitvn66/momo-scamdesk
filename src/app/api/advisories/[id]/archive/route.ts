import { NextRequest, NextResponse } from "next/server";
import { requireAnalyst } from "@/lib/auth/session";
import { audit } from "@/lib/audit";
import { createErrorResponse } from "@/lib/http/errors";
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

  if (existing.item.status !== "published") {
    return createErrorResponse("invalid_input", "Chỉ có thể lưu trữ cảnh báo đang xuất bản.");
  }

  const updated = await updateAdvisory(id, {
    status: "archived",
  });

  if (!updated.ok || !updated.item) {
    return createErrorResponse("db_unavailable", "Không thể lưu trữ cảnh báo.");
  }

  await audit({
    actor: "analyst",
    action: "advisory_archived",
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
