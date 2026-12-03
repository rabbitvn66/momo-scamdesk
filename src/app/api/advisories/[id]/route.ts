import { BODY_LIMITS, readJsonBodyOrError } from "@/lib/http/body";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAnalyst } from "@/lib/auth/session";
import { createErrorResponse } from "@/lib/http/errors";
import { AdvisoryContentSchema } from "@/lib/advisories/content";
import { lintAdvisoryContent, lintAdvisoryTitle } from "@/lib/advisories/lint";
import { getAdvisoryById, updateAdvisory } from "@/lib/db/queries/advisories";
import { ADVISORY_CATEGORIES } from "@/lib/db/schema";

import { AdvisoryVersionSchema, matchesAdvisoryVersion, editorialIssue } from "@/lib/advisories/editorial";

const PatchAdvisorySchema = AdvisoryVersionSchema.extend({
  title: z.string().trim().min(5).max(160).optional(),
  category: z.enum(ADVISORY_CATEGORIES).optional(),
  scenario_family: z.string().max(64).nullable().optional(),
  content: AdvisoryContentSchema.optional(),
  review_note: z.string().trim().max(500).nullable().optional(),
}).strict();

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

  const bodyRead = await readJsonBodyOrError(req, BODY_LIMITS.contentEdit, { invalid: "Dữ liệu JSON không hợp lệ." });
  if (!bodyRead.ok) return bodyRead.response;
  const body: unknown = bodyRead.body;

  const parsed = PatchAdvisorySchema.safeParse(body);
  if (!parsed.success) {
    return createErrorResponse(
      "invalid_input",
      parsed.error.issues[0]?.message ?? "Dữ liệu đầu vào không hợp lệ."
    );
  }

  const { expected_updated_at, ...changes } = parsed.data;
  if (!matchesAdvisoryVersion(existing.item.updated_at, expected_updated_at)) return createErrorResponse("invalid_input", "Bản nháp đã thay đổi. Vui lòng tải lại.");
  if (existing.item.origin !== "manual" && ((changes.scenario_family !== undefined && changes.scenario_family !== existing.item.scenario_family) || (changes.category !== undefined && changes.category !== existing.item.category))) return createErrorResponse("invalid_input", "Không đổi nhóm hoặc họ kịch bản của bản tin đã gắn nguồn.");
  if (Object.keys(changes).length === 0) return createErrorResponse("invalid_input", "Không có nội dung cập nhật.");
  if (parsed.data.title && lintAdvisoryTitle(parsed.data.title).length) return createErrorResponse("invalid_input", "Tiêu đề vi phạm quy tắc an toàn.");
  if (parsed.data.content) {
    const editorial = editorialIssue(existing.item.origin, parsed.data.content, existing.item.sources);
    if (editorial) return createErrorResponse("invalid_input", editorial);
    const issues = lintAdvisoryContent(parsed.data.content);
    if (issues.length > 0) {
      return createErrorResponse(
        "invalid_input",
        `Nội dung vi phạm quy tắc an toàn: ${issues[0]?.message_vi}`
      );
    }
  }

  const updated = await updateAdvisory(id, {
    ...changes,
    ...(changes.content ? { status: "draft" as const, content: changes.content as unknown as Record<string, unknown>,
      ...(existing.item.ai_meta && typeof existing.item.ai_meta === "object" ? { ai_meta: { ...existing.item.ai_meta, edited_by_analyst: true } } : {}) } : {}),
  }, existing.item, { action: "advisory_edited", analystId: session.userId ?? "analyst" });

  if (!updated.ok) return createErrorResponse("db_unavailable", "Không thể cập nhật cảnh báo và nhật ký.");
  if (!updated.item) return createErrorResponse("invalid_input", "Bản nháp đã thay đổi. Vui lòng tải lại.");

  return NextResponse.json({ success: true, item: updated.item });
}
