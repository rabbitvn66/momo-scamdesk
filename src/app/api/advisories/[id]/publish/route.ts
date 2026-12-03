import { BODY_LIMITS, readJsonBodyOrError } from "@/lib/http/body";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAnalyst } from "@/lib/auth/session";
import { createErrorResponse } from "@/lib/http/errors";
import { AdvisoryContentSchema } from "@/lib/advisories/content";
import { lintAdvisoryContent, lintAdvisoryTitle } from "@/lib/advisories/lint";
import { editorialIssue, matchesAdvisoryVersion } from "@/lib/advisories/editorial";
import { canPublishPublicSystemAdvisory } from "@/lib/advisories/signals";
import { getAdvisoryById, updateAdvisory } from "@/lib/db/queries/advisories";

const PublishSchema = z.object({
  confirm_no_identifiers: z.literal(true, {
    errorMap: () => ({ message: "Phải xác nhận không lộ danh tính/định danh." }),
  }),
  expected_updated_at: z.string().datetime({offset:true}),
  review_note: z.string().trim().min(10, "Ghi chú duyệt phải có ít nhất 10 ký tự.").max(500).optional(),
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

  if (existing.item.status !== "draft") {
    return createErrorResponse("invalid_input", "Chỉ có thể xuất bản từ trạng thái bản nháp (draft).");
  }

  const bodyRead = await readJsonBodyOrError(req, BODY_LIMITS.statusUpdate, { invalid: "Dữ liệu JSON không hợp lệ." });
  if (!bodyRead.ok) return bodyRead.response;
  const body: unknown = bodyRead.body;

  const parsed = PublishSchema.safeParse(body);
  if (!parsed.success) {
    return createErrorResponse(
      "invalid_input",
      parsed.error.issues[0]?.message ?? "Dữ liệu đầu vào không hợp lệ."
    );
  }

  if (!matchesAdvisoryVersion(existing.item.updated_at, parsed.data.expected_updated_at)) {
    return createErrorResponse("invalid_input", "Bản nháp đã thay đổi. Tải lại và kiểm tra trước khi xuất bản.");
  }
  const finalReviewNote = parsed.data.review_note ?? existing.item.review_note ?? "";
  if (finalReviewNote.trim().length < 10) {
    return createErrorResponse(
      "invalid_input",
      "Ghi chú duyệt (review_note) phải có ít nhất 10 ký tự."
    );
  }

  const contentParsed = AdvisoryContentSchema.safeParse(existing.item.content);
  if (!contentParsed.success) {
    return createErrorResponse("invalid_input", "Nội dung cảnh báo chưa hợp lệ.");
  }

  const editorial = editorialIssue(existing.item.origin, contentParsed.data, existing.item.sources);
  if (editorial) return createErrorResponse("invalid_input", editorial);
  const lintIssues = [...lintAdvisoryContent(contentParsed.data), ...lintAdvisoryTitle(existing.item.title)];
  if (lintIssues.length > 0) {
    return createErrorResponse(
      "invalid_input",
      `Nội dung vi phạm quy tắc an toàn: ${lintIssues[0]?.message_vi}`
    );
  }

  if (existing.item.audience === "public" && existing.item.origin === "system_cases") {
    if (!canPublishPublicSystemAdvisory(existing.item.evidence)) {
      return createErrorResponse(
        "invalid_input",
        "Chưa đủ ngưỡng k-ẩn danh (cần >= 3 ca và >= 2 ca confirmed_scam) để xuất bản công khai."
      );
    }
  }

  const now = new Date();
  const ttlDays =
    existing.item.origin === "system_cases"
      ? 14
      : existing.item.origin === "news"
        ? 90
        : 30;
  const expiresAt = new Date(now.getTime() + ttlDays * 24 * 60 * 60 * 1000);

  const updated = await updateAdvisory(id, {
    status: "published",
    review_note: finalReviewNote.trim(),
    published_by: session.userId ?? "analyst",
    published_at: now,
    expires_at: expiresAt,
  }, existing.item, { action: "advisory_published", analystId: session.userId ?? "analyst" });

  if (!updated.ok) return createErrorResponse("db_unavailable", "Không thể xuất bản cảnh báo và nhật ký.");
  if (updated.reason === "threshold") return createErrorResponse("invalid_input", "Dữ liệu hiện tại không còn đủ ngưỡng để xuất bản công khai. Giữ bản nháp để rà soát lại.");
  if (!updated.item) return createErrorResponse("invalid_input", "Bản nháp đã thay đổi. Vui lòng tải lại.");

  return NextResponse.json({ success: true, item: updated.item });
}
