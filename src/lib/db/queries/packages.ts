import { db } from "../client";
import { ownerActionPackages, cases, entities, evidenceRefs, auditEvents } from "../schema";
import type { PackageRecipient } from "../schema";
import { eq, desc, and, sql } from "drizzle-orm";
import { canCreatePackage, MAX_PACKAGES_PER_RECIPIENT, nextPackageStatus, StoredPackageContentSchema, type PackageMutation } from "@/lib/packages/workflow";
import { PackageWorkflowError, packageRevision, prepareStoredPackageContent, serializePackage } from "@/lib/packages/storage";
import { redactPackageText, verifiedEvidenceLines } from "@/lib/packages/input";

export interface InsertPackageParams {
  case_id: string;
  recipient: PackageRecipient;
  template_id: string;
  content: unknown;
  created_by: string;
}

export async function getPackagesByCaseId(caseId: string) {
  return db.select().from(ownerActionPackages)
    .where(eq(ownerActionPackages.case_id, caseId)).orderBy(desc(ownerActionPackages.created_at));
}
export async function getPackageById(packageId: string) {
  const [row] = await db.select().from(ownerActionPackages).where(eq(ownerActionPackages.id, packageId)).limit(1);
  return row ?? null;
}
export async function countPackagesByCaseAndRecipient(caseId: string, recipient: PackageRecipient): Promise<number> {
  const [row] = await db.select({ count: sql<number>`count(*)`.mapWith(Number) }).from(ownerActionPackages)
    .where(and(eq(ownerActionPackages.case_id, caseId), eq(ownerActionPackages.recipient, recipient)));
  return row?.count ?? 0;
}

/** Serialize creation per case; recheck quota after AI generation; audit atomically. */
export async function insertPackage(params: InsertPackageParams, observedUpdatedAt: Date) {
  return db.transaction(async tx => {
    const [parent] = await tx.select().from(cases).where(eq(cases.id, params.case_id)).for("update");
    if (!parent) throw new PackageWorkflowError("not_found", "Không tìm thấy hồ sơ.");
    if (!canCreatePackage(parent.status) || parent.updated_at.getTime() !== observedUpdatedAt.getTime()) {
      throw new PackageWorkflowError("invalid_input", "Hồ sơ đã thay đổi trong lúc soạn. Vui lòng tải lại và thử lại.");
    }
    const [count] = await tx.select({ count: sql<number>`count(*)`.mapWith(Number) }).from(ownerActionPackages)
      .where(and(eq(ownerActionPackages.case_id, params.case_id), eq(ownerActionPackages.recipient, params.recipient)));
    if ((count?.count ?? 0) >= MAX_PACKAGES_PER_RECIPIENT) throw new PackageWorkflowError("rate_limited", "Đã đủ số bản nháp cho người nhận này (tối đa 3).");
    const identifiers = await tx.select().from(entities).where(eq(entities.case_id, params.case_id));
    const content = { ...prepareStoredPackageContent(StoredPackageContentSchema.parse(params.content), params.recipient, identifiers), case_outcome_at_draft: parent.outcome };
    const [row] = await tx.insert(ownerActionPackages).values({
      case_id: params.case_id, recipient: params.recipient, template_id: params.template_id,
      template_label: "illustrative", status: "draft", content,
      missing_fields: content.missing_fields, redactions: content.redacted_fields, created_by: params.created_by,
    }).returning();
    await tx.insert(auditEvents).values({
      actor: "analyst", action: "create_package", target_type: "owner_action_package", target_id: row.id,
      detail: { case_id: row.case_id, package_id: row.id, recipient: row.recipient, template_id: row.template_id,
        generation_mode: content.generation_mode ?? "unknown", missing_count: content.missing_fields.length, analyst_id: params.created_by },
    });
    return row;
  });
}

/** Lock parent then package; no reviewed/exported content can be edited. */
export async function mutatePackage(caseId: string, packageId: string, mutation: PackageMutation, analystId: string) {
  return db.transaction(async tx => {
    const [parent] = await tx.select().from(cases).where(eq(cases.id, caseId)).for("update");
    if (!parent) throw new PackageWorkflowError("not_found", "Không tìm thấy hồ sơ.");
    if (!canCreatePackage(parent.status)) throw new PackageWorkflowError("invalid_input", "Hồ sơ chưa được xác nhận.");
    const [row] = await tx.select().from(ownerActionPackages)
      .where(and(eq(ownerActionPackages.id, packageId), eq(ownerActionPackages.case_id, caseId))).for("update");
    if (!row) throw new PackageWorkflowError("not_found", "Không tìm thấy đề nghị trong hồ sơ này.");
    if (packageRevision(row) !== mutation.revision) throw new PackageWorkflowError("invalid_input", "Bản nháp đã thay đổi ở phiên khác. Vui lòng tải lại danh sách trước khi tiếp tục.");
    const parsed = StoredPackageContentSchema.safeParse(row.content);
    if (!parsed.success) throw new PackageWorkflowError("invalid_input", "Nội dung đề nghị cũ không hợp lệ. Vui lòng soạn bản nháp mới.");
    const identifiers = await tx.select().from(entities).where(eq(entities.case_id, caseId));
    if (row.status === "draft" && ("action" in mutation || mutation.status === "reviewed")) {
      const evidence = await tx.select().from(evidenceRefs).where(eq(evidenceRefs.case_id, caseId));
      const allowedEvidence = new Set(verifiedEvidenceLines(evidence
        .filter(ref => ref.source === "text" && ref.verified_verbatim === true && ref.provenance !== "inferred" && typeof ref.excerpt === "string" && ref.excerpt.trim())
        .map(ref => redactPackageText(ref.excerpt as string, identifiers))));
      const lines = "action" in mutation ? mutation.content.evidence_summary : parsed.data.evidence_summary;
      if (lines.some(line => !allowedEvidence.has(line))) {
        throw new PackageWorkflowError("invalid_input", "Chỉ giữ trích đoạn bằng chứng văn bản đã xác minh; hãy chuyển nhận định khác sang thông tin còn thiếu.");
      }
    }
    let changes: Partial<typeof ownerActionPackages.$inferInsert>;
    let action: string;
    if ("action" in mutation) {
      if (row.status !== "draft") throw new PackageWorkflowError("invalid_input", "Chỉ được sửa bản nháp chưa duyệt.");
      const content = { ...prepareStoredPackageContent(parsed.data, row.recipient, identifiers, mutation.content), case_outcome_at_draft: parent.outcome };
      changes = { content, missing_fields: content.missing_fields, redactions: content.redacted_fields };
      action = "edit_package";
    } else {
      if (nextPackageStatus(row.status) !== mutation.status) throw new PackageWorkflowError("invalid_input", "Chỉ được duyệt bản nháp, sau đó xuất nội dung đã duyệt.");
      if (mutation.status === "reviewed" && parsed.data.case_outcome_at_draft !== parent.outcome) {
        throw new PackageWorkflowError("invalid_input", "Kết luận hồ sơ đã thay đổi hoặc bản nháp cũ chưa ghi nhận kết luận. Kiểm tra hồ sơ, chỉnh sửa và lưu lại bản nháp trước khi duyệt.");
      }
      // Validate the entire saved version, including historical auxiliary JSON columns.
      if (serializePackage(row, identifiers).privacy_review_required) {
        throw new PackageWorkflowError("invalid_input", row.status === "draft" ? "Nội dung cần che định danh. Hãy mở chỉnh sửa, lưu lại rồi duyệt." : "Nội dung đã duyệt cần rà soát lại định danh. Hãy soạn đề nghị mới.");
      }
      if (mutation.status === "exported" && parsed.data.case_outcome_at_review !== parent.outcome) {
        throw new PackageWorkflowError("invalid_input", "Kết luận hồ sơ đã thay đổi sau khi duyệt. Cần một đề nghị mới.");
      }
      changes = { status: mutation.status, ...(mutation.status === "reviewed" ? {
        reviewed_by: analystId, content: { ...parsed.data, case_outcome_at_review: parent.outcome },
      } : {}) };
      action = mutation.status === "reviewed" ? "review_package" : "export_package";
    }
    const [updated] = await tx.update(ownerActionPackages).set(changes)
      .where(and(eq(ownerActionPackages.id, packageId), eq(ownerActionPackages.case_id, caseId))).returning();
    await tx.insert(auditEvents).values({
      actor: "analyst", action, target_type: "owner_action_package", target_id: packageId,
      detail: { case_id: caseId, package_id: packageId, analyst_id: analystId,
        previous_status: row.status, new_status: updated.status, reviewed_by: updated.reviewed_by,
        ...("action" in mutation ? { changed_fields: Object.keys(mutation.content) } : {}) },
    });
    return updated;
  });
}
