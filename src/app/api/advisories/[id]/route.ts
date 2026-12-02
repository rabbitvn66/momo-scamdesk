import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAnalyst } from "@/lib/auth/session";
import { audit } from "@/lib/audit";
import { createErrorResponse } from "@/lib/http/errors";
import { AdvisoryContentSchema } from "@/lib/advisories/content";
import { lintAdvisoryContent, lintAdvisoryTitle } from "@/lib/advisories/lint";
import { getAdvisoryById, updateAdvisory } from "@/lib/db/queries/advisories";
import { ADVISORY_CATEGORIES } from "@/lib/db/schema";

const PatchAdvisorySchema = z.object({
  title: z.string().trim().min(5).max(160).optional(),
  category: z.enum(ADVISORY_CATEGORIES).optional(),
  scenario_family: z.string().nullable().optional(),
  content: AdvisoryContentSchema.optional(),
  review_note: z.string().trim().max(500).nullable().optional(),
});

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await requireAnalyst();
  if (session instanceof NextResponse) return session;

  const { id } = await context.params;
  const res = await getAdvisoryById(id);
  if (!res.ok) return createErrorResponse("db_unavailable", "Bảng advisories chưa sẵn sàng.");
  if (!res.item) return createErrorResponse("not_found", "Không tìm thấy cảnh báo.");

  return NextResponse.json({ item: res.item });
}

export async function PATCH(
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
    return createErrorResponse(
      "invalid_input",
      "Chỉ có thể chỉnh sửa cảnh báo ở trạng thái gợi ý hoặc bản nháp."
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return createErrorResponse("invalid_input", "Dữ liệu JSON không hợp lệ.");
  }

  const parsed = PatchAdvisorySchema.safeParse(body);
  if (!parsed.success) {
    return createErrorResponse(
      "invalid_input",
      parsed.error.issues[0]?.message ?? "Dữ liệu đầu vào không hợp lệ."
    );
  }

  if (parsed.data.title && lintAdvisoryTitle(parsed.data.title).length) return createErrorResponse("invalid_input", "Tiêu đề vi phạm quy tắc an toàn.");
  if (parsed.data.content) {
    const issues = lintAdvisoryContent(parsed.data.content);
    if (issues.length > 0) {
      return createErrorResponse(
        "invalid_input",
        `Nội dung vi phạm quy tắc an toàn: ${issues[0]?.message_vi}`
      );
    }
  }

  const updated = await updateAdvisory(id, {
    ...parsed.data,
    content: parsed.data.content as unknown as Record<string, unknown> | undefined,
  }, existing.item);

  if (!updated.ok || !updated.item) {
    return createErrorResponse("db_unavailable", "Không thể cập nhật cảnh báo.");
  }

  await audit({
    actor: "analyst",
    action: "advisory_edited",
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
