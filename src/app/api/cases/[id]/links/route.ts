import { BODY_LIMITS, readJsonBodyOrError } from "@/lib/http/body";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/auth/session";
import { getLinksForCase, getLinkById, updateLinkDecision } from "@/lib/db/queries/links";
import { getCaseById } from "@/lib/db/queries/cases";
import { createErrorResponse } from "@/lib/http/errors";
import { audit } from "@/lib/audit";
import type { LinkStatus } from "@/lib/db/schema";

export const runtime = "nodejs";

const DecisionActionSchema = z.enum(["confirm", "reject", "remove"]);
type DecisionAction = z.infer<typeof DecisionActionSchema>;

const DECISION_STATUS_MAP: Record<DecisionAction, LinkStatus> = {
  confirm: "confirmed_link",
  reject: "rejected_link",
  remove: "removed_link",
};

const PostDecisionSchema = z.object({
  linkId: z.string().uuid("ID liên kết phải là UUID hợp lệ"),
  decision: DecisionActionSchema,
  reason: z
    .string()
    .min(5, "Lý do quyết định phải có ít nhất 5 ký tự")
    .max(500, "Lý do quyết định không được vượt quá 500 ký tự"),
});

/**
 * @file route.ts (/api/cases/[id]/links)
 * @description
 * - GET: Lấy danh sách liên kết ứng viên chiến thuật (lọc bỏ removed_link, sắp xếp score DESC).
 *        Trả về LinkView có other_case_id, che định danh bằng value_masked.
 * - POST: Analyst quyết định: confirm | reject | remove kèm lý do. Ghi audit event bắt buộc.
 */

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getSession();
  if (session.role !== "analyst") {
    return createErrorResponse("unauthorized", "Yêu cầu quyền truy cập của Analyst");
  }

  const { id } = await params;
  const caseRow = await getCaseById(id);
  if (!caseRow) {
    return createErrorResponse("not_found", "Không tìm thấy ca yêu cầu");
  }

  // Lấy các liên kết của ca (đã tự động lọc bỏ removed_link và sắp xếp score DESC)
  const links = await getLinksForCase(id, false);

  // Định dạng LinkView theo spec docs/06_ai_design.md mục 5.2 / 5.5
  const linkViews = links.map((link) => {
    const otherCaseId = link.case_a === id ? link.case_b : link.case_a;

    // Đảm bảo shared_indicators dùng value_masked
    const rawIndicators = (link.shared_indicators as Array<{ type: string; masked?: string }>) || [];
    const maskedIndicators = rawIndicators.map((ind) => ({
      type: ind.type,
      masked: ind.masked || "******",
    }));

    return {
      id: link.id,
      case_id: id,
      other_case_id: otherCaseId,
      status: link.status,
      score: link.score,
      shared_indicators: maskedIndicators,
      field_results: link.field_results,
      counter_evidence: link.counter_evidence,
      config_version: link.config_version,
      prompt_version: link.prompt_version,
      decided_by: link.decided_by,
      decision_reason: link.decision_reason,
      decided_at: link.decided_at,
      created_at: link.created_at,
    };
  });

  return NextResponse.json({ links: linkViews });
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getSession();
  if (session.role !== "analyst") {
    return createErrorResponse("unauthorized", "Yêu cầu quyền truy cập của Analyst");
  }

  const { id } = await params;
  const caseRow = await getCaseById(id);
  if (!caseRow) {
    return createErrorResponse("not_found", "Không tìm thấy ca yêu cầu");
  }

  const bodyRead = await readJsonBodyOrError(req, BODY_LIMITS.statusUpdate, { invalid: "Dữ liệu JSON không hợp lệ" });
  if (!bodyRead.ok) return bodyRead.response;
  const bodyUnknown: unknown = bodyRead.body;

  const parseResult = PostDecisionSchema.safeParse(bodyUnknown);
  if (!parseResult.success) {
    const firstIssue = parseResult.error.issues[0]?.message || "Dữ liệu không hợp lệ";
    return createErrorResponse("invalid_input", firstIssue);
  }

  const { linkId, decision, reason } = parseResult.data;

  // Kiểm tra link tồn tại và thuộc về ca này
  const link = await getLinkById(linkId);
  if (!link || (link.case_a !== id && link.case_b !== id)) {
    return createErrorResponse("not_found", "Không tìm thấy liên kết yêu cầu");
  }

  const targetStatus = DECISION_STATUS_MAP[decision];
  const decidedBy = session.userId || "analyst";

  // Cập nhật quyết định của analyst
  await updateLinkDecision(linkId, {
    status: targetStatus,
    decided_by: decidedBy,
    decision_reason: reason,
  });

  // Ghi nhật ký audit bắt buộc
  await audit({
    actor: "analyst",
    action: `decision_${decision}`,
    targetType: "case_link",
    targetId: linkId,
    detail: {
      case_id: id,
      link_id: linkId,
      decision,
      reason,
      previous_status: link.status,
      new_status: targetStatus,
    },
  });

  return NextResponse.json({
    success: true,
    linkId,
    status: targetStatus,
  });
}
