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
import {
  getEntitiesByCaseId,
  updateEntityConfirmed,
  insertEntities,
} from "@/lib/db/queries/entities";
import { getEvidenceByCaseId } from "@/lib/db/queries/evidence";
import { buildReporterReview } from "@/lib/cases/review";
import { runMatchingAfterConfirm } from "@/lib/cases/matching-hook";
import { normalizeEntityValue, maskIdentifier } from "@/lib/matching/normalize";
import { calculateUrgencyScore } from "@/lib/triage/urgency";
import { createErrorResponse } from "@/lib/http/errors";
import { audit } from "@/lib/audit";
import { revokeAllCaseIndicators } from "@/lib/db/queries/indicators";
import { CASE_STATUSES, CASE_OUTCOMES, ENTITY_TYPES } from "@/lib/db/schema";
import type { CaseStatus } from "@/lib/db/schema";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * Thẩm tra token của reporter:
 * Băm SHA-256 token gửi lên rồi mới timingSafeEqual (hai buffer cùng độ dài 32 bytes).
 * Bắt lỗi an toàn, không bao giờ để RangeError hay độ dài lạ biến thành 500.
 */
function verifyReporterToken(
  rawToken: string | null | undefined,
  storedHash: string | null | undefined
): boolean {
  if (!rawToken || typeof rawToken !== "string" || !storedHash || typeof storedHash !== "string") {
    return false;
  }
  try {
    const inputDigest = crypto.createHash("sha256").update(rawToken).digest();
    const storedDigest = Buffer.from(storedHash, "hex");
    if (inputDigest.length !== storedDigest.length || storedDigest.length !== 32) {
      return false;
    }
    return crypto.timingSafeEqual(inputDigest, storedDigest);
  } catch {
    return false;
  }
}

/**
 * @file route.ts (/api/cases/[id])
 * @description
 * - GET: Xem chi tiết ca (Analyst xem toàn bộ, Reporter chỉ xem review unmasked value)
 * - PATCH: Chỉnh sửa/xác nhận ca (action: reporter_confirm hoặc analyst_update)
 */

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  // 1. Kiểm tra session analyst
  const session = await getSession();
  const isAnalyst = session.role === "analyst";

  // 2. Nếu không phải analyst, kiểm tra x-case-token header
  let isAuthorizedReporter = false;
  if (!isAnalyst) {
    const tokenHeader = req.headers.get("x-case-token");
    if (!tokenHeader) return createErrorResponse("not_found", "Không tìm thấy ca yêu cầu");
    const storedHash = await getCaseAccessToken(id);
    isAuthorizedReporter = verifyReporterToken(tokenHeader, storedHash);
  }

  // Thiếu header hoặc sai token: trả ĐÚNG MỘT kết quả 404 not_found
  if (!isAnalyst && !isAuthorizedReporter) {
    return createErrorResponse("not_found", "Không tìm thấy ca yêu cầu");
  }

  // 3. Phản hồi cho Reporter: chỉ trả review object (không lộ access_token, không lộ raw tactic_profile)
  if (!isAnalyst && isAuthorizedReporter) {
    const review = await buildReporterReview(id);
    return NextResponse.json({ review });
  }

  // 4. Phản hồi cho Analyst: trả đầy đủ chi tiết ca
  const caseRow = await getCaseById(id);
  if (!caseRow) return createErrorResponse("not_found", "Không tìm thấy ca yêu cầu");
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

const ExistingEntityConfirmSchema = z.object({
  id: z.string().uuid(),
  value: z.string().min(1, "Giá trị định danh không được để trống"),
});

const NewEntityManualSchema = z.object({
  type: z.enum(ENTITY_TYPES),
  value: z.string().min(1, "Giá trị định danh không được để trống"),
  bank: z.string().nullable().optional(),
});

const ReporterConfirmSchema = z.object({
  action: z.literal("reporter_confirm"),
  entities: z.array(ExistingEntityConfirmSchema).default([]),
  new_entities: z.array(NewEntityManualSchema).default([]),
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
  const session = await getSession();
  if (body.action === "analyst_update" && session.role !== "analyst") {
    return createErrorResponse("unauthorized", "Bạn không có quyền truy cập nội dung này.");
  }
  if (body.action === "reporter_confirm") {
    const tokenHeader = req.headers.get("x-case-token");
    if (!tokenHeader) return createErrorResponse("not_found", "Không tìm thấy ca yêu cầu");
    const storedHash = await getCaseAccessToken(id);
    if (!verifyReporterToken(tokenHeader, storedHash)) {
      return createErrorResponse("not_found", "Không tìm thấy ca yêu cầu");
    }
  }
  const caseRow = await getCaseById(id);
  if (!caseRow) return createErrorResponse("not_found", "Không tìm thấy ca yêu cầu");

  // ==========================================
  // NHÁNH 1: REPORTER CONFIRM
  // ==========================================
  if (body.action === "reporter_confirm") {
    if (caseRow.status !== "needs_confirmation" && caseRow.status !== "degraded") {
      return createErrorResponse(
        "invalid_input",
        "Chỉ có thể xác nhận ca đang chờ bổ sung hoặc cần xác nhận thông tin."
      );
    }

    const existingEntities = await getEntitiesByCaseId(id);
    const existingEntitiesMap = new Map(existingEntities.map((e) => [e.id, e]));

    const updatedEntityFields: string[] = [];

    // 1. Cập nhật các entity đã có
    for (const ent of body.entities) {
      const current = existingEntitiesMap.get(ent.id);
      if (!current) {
        return createErrorResponse("invalid_input", "Không tìm thấy định danh cần cập nhật.");
      }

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

    // 2. Thêm entity thủ công: khi status="degraded" hoặc ca chưa có entity
    const canAddManualEntities =
      caseRow.status === "degraded" || existingEntities.length === 0;

    let addedEntitiesCount = 0;
    if (body.new_entities && body.new_entities.length > 0) {
      if (!canAddManualEntities) {
        return createErrorResponse(
          "invalid_input",
          "Chỉ được thêm định danh thủ công khi ca cần bổ sung hoặc chưa có định danh nào"
        );
      }

      const rowsToInsert = [];
      for (const newEnt of body.new_entities) {
        const normResult = normalizeEntityValue(newEnt.type, newEnt.value);
        if (!normResult.isValid) {
          return createErrorResponse(
            "invalid_input",
            `Định dạng ${newEnt.type === "account" ? "số tài khoản" : newEnt.type === "phone" ? "số điện thoại" : "địa chỉ website/tên miền"} không hợp lệ: "${newEnt.value}"`
          );
        }

        const masked = maskIdentifier(normResult.normalized);
        rowsToInsert.push({
          case_id: id,
          type: newEnt.type,
          value_normalized: normResult.normalized,
          value_masked: masked,
          bank: newEnt.bank ?? null,
          needs_confirmation: false,
          confirmed_by: "reporter" as const,
          lookup_eligible: false,
        });

        if (!updatedEntityFields.includes(newEnt.type)) {
          updatedEntityFields.push(newEnt.type);
        }
      }

      if (rowsToInsert.length > 0) {
        await insertEntities(rowsToInsert);
        addedEntitiesCount = rowsToInsert.length;
      }
    }

    // 3. Kiểm tra điều kiện sang "ready": cần ít nhất một entity hoặc amount_vnd mới cho sang "ready"
    const totalEntitiesNow =
      existingEntities.length + addedEntitiesCount;
    const finalAmountVnd =
      body.amount_vnd !== undefined ? body.amount_vnd : caseRow.amount_vnd;

    const hasEntityOrAmount =
      totalEntitiesNow > 0 || (finalAmountVnd !== null && finalAmountVnd !== undefined);

    if (!hasEntityOrAmount) {
      return createErrorResponse(
        "invalid_input",
        "Ca cần ít nhất một định danh hợp lệ hoặc số tiền thiệt hại để chuyển sang trạng thái sẵn sàng"
      );
    }

    const finalTransactionTime =
      body.transaction_time !== undefined
        ? body.transaction_time ? new Date(body.transaction_time) : null
        : caseRow.transaction_time;

    const urgency = calculateUrgencyScore({
      amountVnd: finalAmountVnd,
      transactionTime: finalTransactionTime,
      linkedCasesCount: 0,
    });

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

    await runMatchingAfterConfirm(id);

    await audit({
      actor: "reporter",
      action: "reporter_confirm",
      targetType: "case",
      targetId: id,
      detail: {
        changedFields: updatedEntityFields,
        amountConfirmed: body.amount_vnd !== undefined,
        timeConfirmed: body.transaction_time !== undefined,
        addedEntitiesCount,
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
        "Ca cần được tiếp nhận và xử lý trước khi đóng. Vui lòng kiểm tra trạng thái hiện tại."
      );
    }

    // Nếu đóng ca: bắt buộc có outcome
    if (targetStatus === "closed" && !body.outcome && !caseRow.outcome) {
      return createErrorResponse(
        "invalid_input",
        "Vui lòng chọn kết luận xử lý trước khi đóng ca."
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

  if (
    caseRow.outcome === "confirmed_scam" &&
    body.outcome !== undefined &&
    body.outcome !== "confirmed_scam"
  ) {
    await revokeAllCaseIndicators(id);
    await audit({
      actor: "analyst",
      action: "indicators_revoked_auto",
      targetType: "case",
      targetId: id,
      detail: {
        previous_outcome: caseRow.outcome,
        new_outcome: body.outcome,
        reason: body.reason,
      },
    });
  }

  const updatedCase = await getCaseById(id);
  return NextResponse.json({
    success: true,
    case: updatedCase,
  });
}
