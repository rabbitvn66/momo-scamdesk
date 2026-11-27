import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { z } from "zod";
import { getSession } from "@/lib/auth/session";
import {
  getCaseById,
  getCaseAccessToken,
  updateCaseAfterConfirm,
  updateCaseAnalyst,
  getLinkedCount,
} from "@/lib/db/queries/cases";
import { getEntitiesByCaseId, updateEntityConfirmed } from "@/lib/db/queries/entities";
import { getEvidenceByCaseId } from "@/lib/db/queries/evidence";
import { buildReporterReview } from "@/lib/cases/review";
import { runMatchingAfterConfirm } from "@/lib/cases/process";
import { normalizeEntityValue, maskIdentifier } from "@/lib/matching/normalize";
import { calculateUrgencyScore } from "@/lib/triage/urgency";
import { createErrorResponse } from "@/lib/http/errors";
import { audit } from "@/lib/audit";
import { CASE_STATUSES, CASE_OUTCOMES } from "@/lib/db/schema";
import type { CaseStatus } from "@/lib/db/schema";

export const runtime = "nodejs";

/**
 * Thẩm tra token của reporter bằng timingSafeEqual chống timing attack
 */
function verifyReporterToken(rawToken: string | null | undefined, storedHash: string | null | undefined): boolean {
  if (!rawToken || !storedHash) return false;
  try {
    const inputHash = crypto.createHash("sha256").update(rawToken).digest("hex");
    const inputBuf = Buffer.from(inputHash, "utf8");
    const storedBuf = Buffer.from(storedHash, "utf8");
    if (inputBuf.length !== storedBuf.length) return false;
    return crypto.timingSafeEqual(inputBuf, storedBuf);
  } catch {
    return false;
  }
}

/**
 * @file route.ts (/api/cases/[id])
 * @description
 * - GET: Xem chi tiết ca (Analyst xem toàn bộ, Reporter chỉ xem review masked)
 * - PATCH: Chỉnh sửa/xác nhận ca (action: reporter_confirm hoặc analyst_update)
 */

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const caseRow = await getCaseById(id);

  if (!caseRow) {
    return createErrorResponse("invalid_input", "Không tìm thấy ca yêu cầu");
  }

  // 1. Kiểm tra session analyst
  const session = await getSession();
  const isAnalyst = session.role === "analyst";

  // 2. Nếu không phải analyst, kiểm tra x-case-token header
  let isAuthorizedReporter = false;
  if (!isAnalyst) {
    const tokenHeader = req.headers.get("x-case-token");
    const storedHash = await getCaseAccessToken(id);
    isAuthorizedReporter = verifyReporterToken(tokenHeader, storedHash);
  }

  // Không có quyền: trả 404 để không lộ việc ca có tồn tại hay không
  if (!isAnalyst && !isAuthorizedReporter) {
    return createErrorResponse("invalid_input", "Không tìm thấy ca yêu cầu");
  }

  // 3. Phản hồi cho Reporter: chỉ trả review object (không lộ access_token, không lộ raw tactic_profile)
  if (!isAnalyst && isAuthorizedReporter) {
    const review = await buildReporterReview(id);
    return NextResponse.json({ review });
  }

  // 4. Phản hồi cho Analyst: trả đầy đủ chi tiết ca
  const entitiesList = await getEntitiesByCaseId(id);
  const evidenceList = await getEvidenceByCaseId(id);
  const linkedCount = await getLinkedCount(id);

  return NextResponse.json({
    case: {
      ...caseRow,
      entities: entitiesList,
      evidence_refs: evidenceList,
      linked_count: linkedCount,
    },
  });
}

const ReporterConfirmSchema = z.object({
  action: z.literal("reporter_confirm"),
  entities: z
    .array(
      z.object({
        id: z.string().uuid(),
        value: z.string().min(1, "Giá trị định danh không được để trống"),
      })
    )
    .default([]),
  amount_vnd: z.number().nullable().optional(),
  transaction_time: z.string().nullable().optional(),
});

const AnalystUpdateSchema = z.object({
  action: z.literal("analyst_update"),
  status: z.enum(CASE_STATUSES).optional(),
  owner: z.string().optional(),
  due_at: z.string().nullable().optional(),
  outcome: z.enum(CASE_OUTCOMES).optional(),
  reason: z.string().optional(),
});

const PatchBodySchema = z.discriminatedUnion("action", [
  ReporterConfirmSchema,
  AnalystUpdateSchema,
]);

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const caseRow = await getCaseById(id);

  if (!caseRow) {
    return createErrorResponse("invalid_input", "Không tìm thấy ca yêu cầu");
  }

  let bodyUnknown: unknown;
  try {
    bodyUnknown = await req.json();
  } catch {
    return createErrorResponse("invalid_input", "Dữ liệu JSON không hợp lệ");
  }

  const parseResult = PatchBodySchema.safeParse(bodyUnknown);
  if (!parseResult.success) {
    const firstIssue = parseResult.error.issues[0]?.message || "Dữ liệu cập nhật không hợp lệ";
    return createErrorResponse("invalid_input", firstIssue);
  }

  const body = parseResult.data;

  // ==========================================
  // NHÁNH 1: REPORTER CONFIRM
  // ==========================================
  if (body.action === "reporter_confirm") {
    // Xác thực bằng x-case-token
    const tokenHeader = req.headers.get("x-case-token");
    const storedHash = await getCaseAccessToken(id);
    if (!verifyReporterToken(tokenHeader, storedHash)) {
      return createErrorResponse("unauthorized", "Mã xác thực không hợp lệ hoặc đã hết hạn");
    }

    if (caseRow.status !== "needs_confirmation" && caseRow.status !== "degraded") {
      return createErrorResponse(
        "invalid_input",
        `Không thể xác nhận ca ở trạng thái '${caseRow.status}'. Chỉ chấp nhận ca đang ở trạng thái 'needs_confirmation' hoặc 'degraded'.`
      );
    }

    const existingEntities = await getEntitiesByCaseId(id);
    const existingEntitiesMap = new Map(existingEntities.map((e) => [e.id, e]));

    // Thẩm tra và cập nhật từng entity
    const updatedEntityFields: string[] = [];

    for (const ent of body.entities) {
      const current = existingEntitiesMap.get(ent.id);
      if (!current) {
        return createErrorResponse("invalid_input", `Không tìm thấy định danh có mã ${ent.id}`);
      }

      // Chuẩn hóa và kiểm tra định dạng
      const normResult = normalizeEntityValue(current.type, ent.value);
      if (!normResult.isValid) {
        return createErrorResponse(
          "invalid_input",
          `Định dạng ${current.type === "account" ? "số tài khoản" : current.type === "phone" ? "số điện thoại" : "địa chỉ website/tên miền"} không hợp lệ: "${ent.value}"`
        );
      }

      const masked = maskIdentifier(normResult.normalized);
      await updateEntityConfirmed(current.id, {
        value_normalized: normResult.normalized,
        value_masked: masked,
        needs_confirmation: false,
        confirmed_by: "reporter",
      });

      if (!updatedEntityFields.includes(current.type)) {
        updatedEntityFields.push(current.type);
      }
    }

    // Tính lại urgency_score
    const finalAmountVnd = body.amount_vnd !== undefined ? body.amount_vnd : caseRow.amount_vnd;
    const finalTransactionTime =
      body.transaction_time !== undefined
        ? body.transaction_time ? new Date(body.transaction_time) : null
        : caseRow.transaction_time;

    const urgency = calculateUrgencyScore({
      amountVnd: finalAmountVnd,
      transactionTime: finalTransactionTime,
      linkedCasesCount: 0,
    });

    // Cập nhật field_state
    const currentFieldState = (caseRow.field_state as Record<string, string>) || {};
    const updatedFieldState = { ...currentFieldState };
    for (const f of updatedEntityFields) {
      updatedFieldState[f] = "reporter_confirmed";
    }
    if (body.amount_vnd !== undefined) {
      updatedFieldState["amount_vnd"] = "reporter_confirmed";
    }
    if (body.transaction_time !== undefined) {
      updatedFieldState["transaction_time"] = "reporter_confirmed";
    }

    await updateCaseAfterConfirm(id, {
      status: "ready",
      urgency_score: urgency,
      field_state: updatedFieldState,
      amount_vnd: finalAmountVnd,
      transaction_time: finalTransactionTime,
    });

    // Kích hoạt matching sau xác nhận
    await runMatchingAfterConfirm(id);

    // Audit reporter_confirm: chỉ ghi tên trường đã đổi, TUYỆT ĐỐI không ghi giá trị
    await audit({
      actor: "reporter",
      action: "reporter_confirm",
      targetType: "case",
      targetId: id,
      detail: {
        changedFields: updatedEntityFields,
        amountConfirmed: body.amount_vnd !== undefined,
        timeConfirmed: body.transaction_time !== undefined,
      },
    });

    const updatedReview = await buildReporterReview(id);
    return NextResponse.json({
      success: true,
      status: "ready",
      review: updatedReview,
    });
  }

  // ==========================================
  // NHÁNH 2: ANALYST UPDATE
  // ==========================================
  const session = await getSession();
  if (session.role !== "analyst") {
    return createErrorResponse("unauthorized", "Yêu cầu quyền truy cập của Analyst");
  }

  // Kiểm tra chuyển trạng thái: ready -> in_progress -> closed (không nhảy cóc)
  if (body.status !== undefined && body.status !== caseRow.status) {
    const currentStatus = caseRow.status;
    const targetStatus = body.status;

    const allowedTransitions: Record<CaseStatus, CaseStatus[]> = {
      processing: ["degraded"],
      degraded: ["ready"],
      needs_confirmation: ["ready"],
      ready: ["in_progress"],
      in_progress: ["closed"],
      closed: [],
    };

    const allowed = allowedTransitions[currentStatus as CaseStatus] || [];
    if (!allowed.includes(targetStatus as CaseStatus)) {
      return createErrorResponse(
        "invalid_input",
        `Không thể chuyển trạng thái từ '${currentStatus}' sang '${targetStatus}'. Thứ tự hợp lệ: ready -> in_progress -> closed.`
      );
    }

    // Nếu đóng ca: bắt buộc có outcome
    if (targetStatus === "closed" && !body.outcome && !caseRow.outcome) {
      return createErrorResponse(
        "invalid_input",
        "Bắt buộc chọn kết luận xử lý (outcome: confirmed_scam, not_scam, hoặc unknown) khi đóng ca"
      );
    }
  }

  const closedAt =
    body.status === "closed" ? new Date() : undefined;

  const dueAtDate =
    body.due_at !== undefined
      ? body.due_at ? new Date(body.due_at) : null
      : undefined;

  await updateCaseAnalyst(id, {
    status: body.status,
    owner: body.owner,
    due_at: dueAtDate,
    outcome: body.outcome,
    closed_at: closedAt,
  });

  const changedFields: string[] = [];
  if (body.status !== undefined) changedFields.push("status");
  if (body.owner !== undefined) changedFields.push("owner");
  if (body.due_at !== undefined) changedFields.push("due_at");
  if (body.outcome !== undefined) changedFields.push("outcome");

  await audit({
    actor: "analyst",
    action: "analyst_update_case",
    targetType: "case",
    targetId: id,
    detail: {
      changedFields,
      reason: body.reason,
    },
  });

  const updatedCase = await getCaseById(id);
  return NextResponse.json({
    success: true,
    case: updatedCase,
  });
}
