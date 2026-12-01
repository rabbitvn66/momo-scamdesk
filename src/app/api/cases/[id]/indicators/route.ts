import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAnalyst } from "@/lib/auth/session";
import { createErrorResponse } from "@/lib/http/errors";
import { getCaseById } from "@/lib/db/queries/cases";
import { getEntitiesByCaseId } from "@/lib/db/queries/entities";
import { logAuditEvent } from "@/lib/db/queries/audit";
import { evaluateIndicatorEligibility } from "@/lib/indicators/eligibility";
import {
  countDistinctEligibleCasesForEntity,
  setEntitiesLookupEligible,
} from "@/lib/db/queries/indicators";

const IndicatorsActionSchema = z.object({
  action: z.enum(["promote", "revoke"]),
  entity_ids: z
    .array(z.string().uuid("ID định danh không hợp lệ"))
    .min(1, "Cần chọn ít nhất 1 định danh")
    .max(20, "Tối đa 20 định danh mỗi lần"),
  reason: z
    .string()
    .trim()
    .min(10, "Lý do phải có ít nhất 10 ký tự")
    .max(500, "Lý do tối đa 500 ký tự"),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await requireAnalyst();
  if (session instanceof NextResponse) {
    return session;
  }

  const { id } = await context.params;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return createErrorResponse("invalid_input", "Dữ liệu JSON không hợp lệ.");
  }

  const parsed = IndicatorsActionSchema.safeParse(body);
  if (!parsed.success) {
    return createErrorResponse(
      "invalid_input",
      parsed.error.issues[0]?.message ?? "Dữ liệu đầu vào không hợp lệ."
    );
  }

  const caseRow = await getCaseById(id);
  if (!caseRow) {
    return createErrorResponse("not_found", "Không tìm thấy ca.");
  }

  const caseEntities = await getEntitiesByCaseId(id);
  const entityMap = new Map(caseEntities.map((e) => [e.id, e]));
  const uniqueIds = Array.from(new Set(parsed.data.entity_ids));
  const skipped: Array<{ entity_id: string; reason_code: string }> = [];

  if (parsed.data.action === "promote") {
    const promoted: string[] = [];

    for (const entityId of uniqueIds) {
      const entity = entityMap.get(entityId);
      if (!entity) {
        skipped.push({ entity_id: entityId, reason_code: "not_in_case" });
        continue;
      }

      const countRes = await countDistinctEligibleCasesForEntity(
        entity.type,
        entity.value_normalized
      );
      if (!countRes.ok) {
        return createErrorResponse(
          "db_unavailable",
          "Không thể kiểm tra điều kiện định danh lúc này."
        );
      }

      const eligibility = evaluateIndicatorEligibility({
        caseOutcome: caseRow.outcome,
        confirmedBy: entity.confirmed_by,
        needsConfirmation: Boolean(entity.needs_confirmation),
        distinctCasesCount: countRes.count,
      });

      if (eligibility.eligible) {
        promoted.push(entityId);
      } else {
        skipped.push({ entity_id: entityId, reason_code: eligibility.reason_code });
      }
    }

    const updateRes = await setEntitiesLookupEligible(id, promoted, true);
    if (!updateRes.ok) {
      return createErrorResponse(
        "db_unavailable",
        "Không thể cập nhật trạng thái tra cứu."
      );
    }

    await logAuditEvent({
      actor: "analyst",
      action: "indicators_promoted",
      target_type: "case",
      target_id: id,
      detail: {
        case_id: id,
        promoted_count: promoted.length,
        promoted_ids: promoted,
        skipped,
        reason: parsed.data.reason,
      },
    });

    return NextResponse.json({
      success: true,
      promoted,
      skipped,
    });
  }

  // action === "revoke"
  const revoked: string[] = [];
  for (const entityId of uniqueIds) {
    if (!entityMap.has(entityId)) {
      skipped.push({ entity_id: entityId, reason_code: "not_in_case" });
    } else {
      revoked.push(entityId);
    }
  }

  const updateRes = await setEntitiesLookupEligible(id, revoked, false);
  if (!updateRes.ok) {
    return createErrorResponse(
      "db_unavailable",
      "Không thể cập nhật trạng thái tra cứu."
    );
  }

  await logAuditEvent({
    actor: "analyst",
    action: "indicators_revoked",
    target_type: "case",
    target_id: id,
    detail: {
      case_id: id,
      revoked_count: revoked.length,
      revoked_ids: revoked,
      skipped,
      reason: parsed.data.reason,
    },
  });

  return NextResponse.json({
    success: true,
    revoked,
    skipped,
  });
}
