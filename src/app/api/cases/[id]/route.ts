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
import { getCaseFilesMetadata, markCaseFilesExpired } from "@/lib/db/queries/caseFiles";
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
  await markCaseFilesExpired(id).catch(() => 0);
  const [entitiesList, evidenceList, linkedCount, filesList] = await Promise.all([
    getEntitiesByCaseId(id),
    getEvidenceByCaseId(id),
    getLinkedCount(id),
    getCaseFilesMetadata(id),
  ]);

  return NextResponse.json({
    case: {
      ...caseRow,
      entities: entitiesList,
      evidence_refs: evidenceList,
      linked_count: linkedCount,
      files: filesList,
    },
  });
}

const PATCH_MAX_BODY_BYTES = 64 * 1024;
const MAX_CONFIRM_ENTITIES = 20;
const patchTooLarge = () => createErrorResponse("too_large", "Dữ liệu cập nhật vượt quá giới hạn 64 KB.");

/** Chặn theo byte trước JSON/Zod, kể cả khi client không gửi Content-Length. */
async function readPatchBody(req: NextRequest): Promise<unknown> {
  const declaredLength = req.headers.get("content-length");
  if (declaredLength !== null && Number(declaredLength) > PATCH_MAX_BODY_BYTES) {
    await req.body?.cancel().catch(() => {});
    return patchTooLarge();
  }
  if (!req.body) return createErrorResponse("invalid_input", "Dữ liệu JSON không hợp lệ");

  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let byteLength = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      byteLength += value.byteLength;
      if (byteLength > PATCH_MAX_BODY_BYTES) {
        await reader.cancel().catch(() => {});
        return patchTooLarge();
      }
      chunks.push(value);
    }
    return JSON.parse(Buffer.concat(chunks, byteLength).toString("utf8")) as unknown;
  } catch {
    return createErrorResponse("invalid_input", "Dữ liệu JSON không hợp lệ");
  } finally {
    reader.releaseLock();
  }
}

const EntityValueSchema = z.string().trim()
  .min(1, "Giá trị định danh không được để trống")
  .max(2048, "Giá trị định danh tối đa 2048 ký tự");
const TimestampSchema = z.string().max(64, "Thời gian không hợp lệ")
  .datetime({ offset: true, local: true, message: "Thời gian phải là ngày giờ hợp lệ" })
  .refine((value) => Number.isFinite(Date.parse(value)), "Thời gian phải là ngày giờ hợp lệ");
const DueAtSchema = z.union([
  z.string().date("Hạn xử lý phải là ngày hợp lệ"),
  TimestampSchema,
], { errorMap: () => ({ message: "Hạn xử lý phải là ngày hoặc ngày giờ hợp lệ" }) });

const ExistingEntityConfirmSchema = z.object({
  id: z.string().uuid(),
  value: EntityValueSchema,
});

const NewEntityManualSchema = z.object({
  type: z.enum(ENTITY_TYPES),
  value: EntityValueSchema,
  bank: z.string().trim().max(100, "Tên tổ chức tối đa 100 ký tự").nullable().optional(),
});

const ReporterConfirmSchema = z.object({
  action: z.literal("reporter_confirm"),
  entities: z.array(ExistingEntityConfirmSchema).max(MAX_CONFIRM_ENTITIES).default([]),
  new_entities: z.array(NewEntityManualSchema).max(MAX_CONFIRM_ENTITIES).default([]),
  amount_vnd: z.number().int("Số tiền phải là số nguyên")
    .nonnegative("Số tiền không được âm")
    .max(10_000_000_000, "Số tiền tối đa là 10.000.000.000 VND").nullable().optional(),
  transaction_time: TimestampSchema.nullable().optional(),
});

const AnalystConfirmSchema = z.object({
  action: z.literal("analyst_confirm"),
  amount_vnd: z.number().int().nonnegative().nullable().optional(),
  confirm_entity_ids: z.array(z.string().uuid()).max(MAX_CONFIRM_ENTITIES).optional(),
  manual_entities: z
    .array(
      z.object({
        type: z.enum(ENTITY_TYPES),
        value: z.string().trim().min(2).max(255),
      }),
    )
    .max(5)
    .optional(),
});

const AnalystUpdateSchema = z.object({
  action: z.literal("analyst_update"),
  status: z.enum(CASE_STATUSES).optional(),
  owner: z.string().trim().max(100, "Tên người phụ trách tối đa 100 ký tự").optional(),
  due_at: DueAtSchema.nullable().optional(),
  outcome: z.enum(CASE_OUTCOMES).optional(),
  reason: z.string().trim().max(500, "Lý do tối đa 500 ký tự").optional(),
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
  const bodyUnknown = await readPatchBody(req);
  if (bodyUnknown instanceof NextResponse) return bodyUnknown;
  if (!bodyUnknown || typeof bodyUnknown !== "object" || Array.isArray(bodyUnknown)) {
    return createErrorResponse("invalid_input", "Dữ liệu cập nhật không hợp lệ");
  }
  const input = bodyUnknown as Record<string, unknown>;
  if (input.action !== "analyst_update" && input.action !== "reporter_confirm" && input.action !== "analyst_confirm") {
    return createErrorResponse("invalid_input", "Thao tác cập nhật không hợp lệ");
  }

  if (input.action === "analyst_confirm") {
    const session = await getSession();
    if (session.role !== "analyst") {
      return createErrorResponse("unauthorized", "Cần đăng nhập analyst để thực hiện thao tác này.");
    }

    const parsed = AnalystConfirmSchema.safeParse(input);
    if (!parsed.success) {
      return createErrorResponse("invalid_input", parsed.error.errors[0]?.message || "Dữ liệu xác nhận không hợp lệ");
    }

    const caseRow = await getCaseById(id);
    if (!caseRow) return createErrorResponse("not_found", "Không tìm thấy ca yêu cầu");
    if (caseRow.status !== "needs_confirmation" && caseRow.status !== "degraded") {
      return createErrorResponse("invalid_input", "Chỉ xác nhận/nhập tay khi hồ sơ ở trạng thái Chờ xác nhận hoặc Cần nhập tay");
    }

    const existingEntities = await getEntitiesByCaseId(id);
    const confirmIds = parsed.data.confirm_entity_ids ?? existingEntities.filter((e) => e.needs_confirmation).map((e) => e.id);
    for (const eid of confirmIds) {
      const ent = existingEntities.find((e) => e.id === eid);
      if (ent) {
        await updateEntityConfirmed(eid, {
          value_normalized: ent.value_normalized,
          value_masked: ent.value_masked,
          needs_confirmation: false,
          confirmed_by: "analyst",
        });
      }
    }

    if (parsed.data.manual_entities?.length) {
      const toInsert = parsed.data.manual_entities.map((me) => {
        const norm = normalizeEntityValue(me.type, me.value);
        return {
          case_id: id,
          type: me.type,
          value_normalized: norm.normalized,
          value_masked: maskIdentifier(norm.normalized),
          needs_confirmation: false,
          confirmed_by: "analyst" as const,
        };
      });
      await insertEntities(toInsert);
    }

    const nextAmount = parsed.data.amount_vnd !== undefined ? parsed.data.amount_vnd : caseRow.amount_vnd;
    const linkedCount = await getLinkedCount(id);
    const nextUrgency = calculateUrgencyScore({
      amountVnd: nextAmount,
      transactionTime: caseRow.transaction_time,
      linkedCasesCount: linkedCount,
    });

    await updateCaseAfterConfirm(id, {
      status: "ready",
      urgency_score: nextUrgency,
      field_state: {
        ...((caseRow.field_state as Record<string, string> | null) ?? {}),
        analyst_confirmed: "confirmed",
      },
      amount_vnd: nextAmount,
    });

    await runMatchingAfterConfirm(id).catch(() => {});

    await audit({
      actor: "analyst",
      action: "analyst_confirm_case",
      targetType: "case",
      targetId: id,
      detail: {
        previous_status: caseRow.status,
        new_status: "ready",
        confirmed_entities: confirmIds.length,
        added_entities: parsed.data.manual_entities?.length ?? 0,
      },
    });

    const refreshed = await getCaseById(id);
    return NextResponse.json({ case: refreshed });
  }

  // Xác thực trước khi Zod duyệt các trường và mảng do client cung cấp.
  if (input.action === "analyst_update") {
    const session = await getSession();
    if (session.role !== "analyst") {
      return createErrorResponse("unauthorized", "Bạn không có quyền truy cập nội dung này.");
    }
  }
  if (input.action === "reporter_confirm") {
    const tokenHeader = req.headers.get("x-case-token");
    if (!tokenHeader) return createErrorResponse("not_found", "Không tìm thấy ca yêu cầu");
    const storedHash = await getCaseAccessToken(id);
    if (!verifyReporterToken(tokenHeader, storedHash)) {
      return createErrorResponse("not_found", "Không tìm thấy ca yêu cầu");
    }
  }

  // Zod 3 vẫn duyệt phần tử khi .max() thất bại; giới hạn mảng trước safeParse.
  for (const field of ["entities", "new_entities"] as const) {
    if (Array.isArray(input[field]) && input[field].length > MAX_CONFIRM_ENTITIES) {
      return createErrorResponse("invalid_input", "Mỗi danh sách chỉ được có tối đa 20 định danh.");
    }
  }
  const parseResult = PatchBodySchema.safeParse(input);
  if (!parseResult.success) {
    const firstIssue = parseResult.error.issues[0]?.message || "Dữ liệu cập nhật không hợp lệ";
    return createErrorResponse("invalid_input", firstIssue);
  }

  const body = parseResult.data;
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
