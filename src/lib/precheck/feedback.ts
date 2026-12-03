import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/lib/db/client";
import { auditEvents, cases } from "@/lib/db/schema";

const FeedbackDetailSchema = z.object({
  version: z.string().uuid(), content: z.string(), author: z.string(),
});
export type FeedbackRecord = z.infer<typeof FeedbackDetailSchema> & { saved_at: string };

export class FeedbackConflict extends Error {}

async function latestFeedback(tx: Parameters<Parameters<typeof db.transaction>[0]>[0], caseId: string, action: string): Promise<FeedbackRecord | null> {
  const [row] = await tx.select({ detail: auditEvents.detail, createdAt: auditEvents.created_at })
    .from(auditEvents).where(and(eq(auditEvents.action, action), eq(auditEvents.target_type, "case"), eq(auditEvents.target_id, caseId)))
    .orderBy(desc(auditEvents.created_at), desc(auditEvents.id)).limit(1);
  if (!row) return null;
  const parsed = FeedbackDetailSchema.safeParse(row.detail);
  return parsed.success ? { ...parsed.data, saved_at: row.createdAt.toISOString() } : null;
}

export async function getFeedback(caseId: string) {
  return db.transaction(async tx => ({
    draft: await latestFeedback(tx, caseId, "precheck_feedback_draft"),
    sent: await latestFeedback(tx, caseId, "precheck_feedback_sent"),
  }));
}

export async function saveFeedback(caseId: string, action: "draft" | "send", expectedVersion: string | null, content: string | null, author: string) {
  return db.transaction(async tx => {
    const [caseRow] = await tx.select({ id: cases.id, status: cases.status })
      .from(cases).where(eq(cases.id, caseId)).for("update");
    if (!caseRow) throw new FeedbackConflict("Không tìm thấy hồ sơ.");
    const [referral] = await tx.select({ id: auditEvents.id }).from(auditEvents)
      .where(and(eq(auditEvents.action, "precheck_referred"), eq(auditEvents.target_id, caseId))).limit(1);
    if (!referral) throw new FeedbackConflict("Hồ sơ này không phải yêu cầu kiểm tra chuyển tiền.");
    if (caseRow.status !== "ready" && caseRow.status !== "in_progress") {
      throw new FeedbackConflict("Chuyên viên cần xác nhận hồ sơ trước khi soạn hoặc gửi phản hồi.");
    }
    const draft = await latestFeedback(tx, caseId, "precheck_feedback_draft");
    const sent = await latestFeedback(tx, caseId, "precheck_feedback_sent");
    if (sent) throw new FeedbackConflict("Phản hồi đã gửi; không thể ghi đè âm thầm.");
    if ((draft?.version ?? null) !== expectedVersion) {
      throw new FeedbackConflict("Bản nháp đã được phiên khác cập nhật. Tải lại để kiểm tra trước khi tiếp tục.");
    }
    if (action === "send" && !draft) throw new FeedbackConflict("Cần lưu bản nháp trước khi gửi.");
    const nextContent = action === "draft" ? content : draft?.content;
    if (!nextContent || nextContent.trim().length < 20) throw new FeedbackConflict("Khuyến nghị cần ít nhất 20 ký tự.");
    const version = crypto.randomUUID();
    const detail = { version, content: nextContent.trim(), author };
    await tx.insert(auditEvents).values({
      actor: "analyst", action: action === "draft" ? "precheck_feedback_draft" : "precheck_feedback_sent",
      target_type: "case", target_id: caseId, detail,
    });
    return { ...detail, saved_at: new Date().toISOString() };
  });
}
