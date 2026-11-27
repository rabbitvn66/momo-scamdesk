import { db } from "../db/client";
import { cases, entities, evidenceRefs } from "../db/schema";
import { eq } from "drizzle-orm";
import { extractCaseDetails } from "../ai/extract";
import { PROMPT_VERSION } from "../ai/prompts/extract.v2";
import { getCaseById } from "../db/queries/cases";
import { getCaseFilesForProcessing, markCaseFilesExpired } from "../db/queries/caseFiles";
import type { InsertEntityRow } from "../db/queries/entities";
import type { InsertEvidenceRow } from "../db/queries/evidence";
import { normalizeEntityValue, maskIdentifier } from "../matching/normalize";
import { audit } from "../audit";
import type { CaseExtractionResult } from "../ai/schemas/extraction";
import type { EvidenceSource, EvidenceProvenance, EvidenceLevel } from "../db/schema";

/**
 * @file process.ts
 * @description Điều phối pipeline xử lý ca báo cáo: trích xuất AI → ghi DB nguyên tử.
 * Hàm processCase() là idempotent: gọi nhiều lần trên cùng một caseId cho kết quả giống nhau.
 */

/** Các trường tactic_profile cần ghi field_state = "ai_extracted" */
const TACTIC_PROFILE_FIELDS = [
  "attack_vector",
  "impersonated_role",
  "impersonated_organization",
  "requested_action",
  "requested_tool",
  "payment_channel",
  "scenario_steps",
  "url_pattern",
  "distinctive_markers",
] as const;

type InputType = "text" | "image" | "text+image";

function detectInputType(rawText: string | null | undefined, hasImages: boolean): InputType {
  const hasText = typeof rawText === "string" && rawText.trim().length > 0;
  if (hasText && hasImages) return "text+image";
  if (hasImages) return "image";
  return "text";
}

function buildFieldState(tacticProfile: CaseExtractionResult["tactic_profile"]): Record<string, string> {
  const state: Record<string, string> = { scenario_family: "ai_extracted" };
  for (const field of TACTIC_PROFILE_FIELDS) {
    if (tacticProfile[field] !== undefined) {
      state[field] = "ai_extracted";
    }
  }
  return state;
}

function mapEntitiesToInsert(
  caseId: string,
  extractedEntities: CaseExtractionResult["entities"]
): InsertEntityRow[] {
  return extractedEntities.map((entity) => {
    const norm = normalizeEntityValue(entity.type, entity.value_raw);
    const normalizedValue = norm.isValid ? norm.normalized : entity.value_raw.trim();
    const maskedValue = maskIdentifier(normalizedValue);
    return {
      case_id: caseId,
      type: entity.type,
      value_normalized: normalizedValue,
      value_masked: maskedValue,
      bank: entity.bank ?? null,
      needs_confirmation: entity.needs_confirmation ?? false,
      confirmed_by: null,
      lookup_eligible: false,
    };
  });
}

function mapEvidenceRefs(
  caseId: string,
  tacticProfile: CaseExtractionResult["tactic_profile"]
): InsertEvidenceRow[] {
  const rows: InsertEvidenceRow[] = [];

  for (const field of TACTIC_PROFILE_FIELDS) {
    const fieldData = tacticProfile[field];
    if (!fieldData || typeof fieldData !== "object" || !("evidence" in fieldData)) continue;

    const evidenceItems = (fieldData as { evidence?: unknown[] }).evidence ?? [];
    const provenance = ("provenance" in fieldData
      ? fieldData.provenance
      : "inferred") as EvidenceProvenance;
    const level = ("level" in fieldData ? fieldData.level : "low") as EvidenceLevel;

    for (const ev of evidenceItems) {
      if (!ev || typeof ev !== "object") continue;
      const evObj = ev as { source?: string; file_id?: string; excerpt?: string };
      const source = (evObj.source ?? "text") as EvidenceSource;
      // text source: survived validateExtractionResult → verified_verbatim=true
      // file source: cannot do verbatim check → null
      const verified_verbatim = source === "text" ? true : null;
      rows.push({
        case_id: caseId,
        field_path: field,
        source,
        file_id: evObj.file_id ?? null,
        excerpt: evObj.excerpt ?? null,
        provenance,
        level,
        verified_verbatim,
      });
    }
  }

  return rows;
}

/**
 * Xử lý ca: trích xuất AI và lưu vào DB.
 * Idempotent: delete+reinsert entities và evidence_refs mỗi lần chạy.
 */
export async function processCase(caseId: string): Promise<void> {
  const startMs = Date.now();

  // 1. Lazy cleanup: dọn dẹp file hết hạn trong ca này
  await markCaseFilesExpired(caseId);

  // 2. Đọc case + files
  const caseRow = await getCaseById(caseId);
  if (!caseRow) return; // Ca không tồn tại

  const files = await getCaseFilesForProcessing(caseId);
  const images = files
    .filter((f) => f.data !== null)
    .map((f) => ({
      mimeType: f.mime_type,
      dataBase64: (f.data as Buffer).toString("base64"),
    }));

  const hasImages = images.length > 0;
  const inputType = detectInputType(caseRow.raw_text, hasImages);

  // 3. Trích xuất AI
  const extractResult = await extractCaseDetails({
    rawText: caseRow.raw_text ?? undefined,
    images: hasImages ? images : undefined,
  });

  const durationMs = Date.now() - startMs;

  if (!extractResult) {
    // 4a. Thất bại
    await db.update(cases).set({ status: "degraded", updated_at: new Date() }).where(eq(cases.id, caseId));
    await audit({
      actor: "ai",
      action: "extract_degraded",
      targetType: "case",
      targetId: caseId,
      detail: { reason: "LLM returned null or parse error" },
    });
    await audit({
      actor: "ai",
      action: "extract_case",
      targetType: "case",
      targetId: caseId,
      detail: { caseId, inputType, result: "degraded", durationMs },
    });
    return;
  }

  // 4b. Thành công: ghi DB trong một transaction
  const { result } = extractResult;
  const fieldState = buildFieldState(result.tactic_profile);
  const entityRows = mapEntitiesToInsert(caseId, result.entities);
  const evidenceRows = mapEvidenceRefs(caseId, result.tactic_profile);

  const transactionTime = result.transaction_time ? new Date(result.transaction_time) : null;
  const validTransactionTime =
    transactionTime && !isNaN(transactionTime.getTime()) ? transactionTime : null;

  await db.transaction(async (tx) => {
    await tx.update(cases).set({
      summary: result.summary,
      tactic_profile: result.tactic_profile,
      scenario_family: result.tactic_profile.scenario_family ?? null,
      amount_vnd: result.amount_vnd,
      transaction_time: validTransactionTime,
      field_state: fieldState,
      status: "needs_confirmation",
      prompt_version: PROMPT_VERSION,
      model_name: process.env.GEMINI_MODEL ?? null,
      updated_at: new Date(),
    }).where(eq(cases.id, caseId));

    // Idempotent: xóa rồi chèn lại
    await tx.delete(entities).where(eq(entities.case_id, caseId));
    if (entityRows.length > 0) {
      await tx.insert(entities).values(entityRows);
    }

    await tx.delete(evidenceRefs).where(eq(evidenceRefs.case_id, caseId));
    if (evidenceRows.length > 0) {
      await tx.insert(evidenceRefs).values(evidenceRows);
    }
  });

  await audit({
    actor: "ai",
    action: "extract_case",
    targetType: "case",
    targetId: caseId,
    detail: { caseId, inputType, result: "ok", durationMs },
  });
}

/**
 * Stub: Chạy matching sau khi reporter xác nhận.
 * Sẽ được implement trong T3.
 */
export async function runMatchingAfterConfirm(_caseId: string): Promise<void> {
  // T3 not merged yet — no-op
}
