import { describe, expect, it } from "vitest";
import { canCreatePackage, DraftEditSchema, nextPackageStatus, PackageMutationSchema } from "@/lib/packages/workflow";
import { packageRevision, prepareStoredPackageContent, redactStoredContent, serializePackage } from "@/lib/packages/storage";
import { buildPackageInput, redactPackageText } from "@/lib/packages/input";
const base = {
  title: "Bản nháp mô phỏng", recipient_label: "Nhãn cũ", executive_summary: "Tóm tắt hồ sơ",
  facts_established: ["Dữ kiện đã ghi nhận"], evidence_summary: [], recommended_actions: [],
  missing_fields: [], redacted_fields: [], disclaimer: "Nhãn cũ", generation_mode: "fallback" as const,
};
const revisionRow = { id: "pkg", case_id: "case", recipient: "legal", status: "draft", content: base, missing_fields: [], redactions: [], reviewed_by: null };
describe("package workflow D3/D4", () => {
  it.each(["ready", "in_progress", "closed"])("permits confirmed case %s", status => expect(canCreatePackage(status)).toBe(true));
  it.each(["processing", "degraded", "needs_confirmation", "unknown"])("rejects %s", status => expect(canCreatePackage(status)).toBe(false));
  it("allows only forward transitions", () => {
    expect(nextPackageStatus("draft")).toBe("reviewed");
    expect(nextPackageStatus("reviewed")).toBe("exported");
    expect(nextPackageStatus("exported")).toBeNull();
  });
  it("uses deterministic revisions independent of JSONB key order", () => {
    expect(packageRevision(revisionRow)).toBe(packageRevision({ ...revisionRow, content: Object.fromEntries(Object.entries(base).reverse()) }));
    expect(packageRevision(revisionRow)).not.toBe(packageRevision({ ...revisionRow, content: { ...base, title: "Thay đổi" } }));
    expect(packageRevision(revisionRow)).not.toBe(packageRevision({ ...revisionRow, status: "reviewed" }));
    expect(PackageMutationSchema.safeParse({ status: "reviewed" }).success).toBe(false);
  });
  it("includes only verified text evidence, and never imports unverified material as a quotation", () => {
    const input = buildPackageInput({
      recipient: "legal", caseRow: { id: "case", summary: "Hồ sơ", tactic_profile: null, scenario_family: null, amount_vnd: null, transaction_time: null },
      entities: [], links: [], evidence: [
        { field_path: "facts", source: "text", verified_verbatim: true, excerpt: "Đã đối chiếu" },
        { field_path: "facts", source: "text", verified_verbatim: false, excerpt: "Không khớp" },
        { field_path: "facts", source: "file", verified_verbatim: null, excerpt: "Ảnh chưa xác minh" },
      ],
    });
    expect(input.evidence_excerpts).toEqual(["Đã đối chiếu"]);
    expect(input.unverified_evidence_count).toBe(2);
  });
  it("masks legacy content before displaying and flags it as not exportable", () => {
    const raw = { ...revisionRow, content: { ...base, executive_summary: "DEMO-ACC-0012" } };
    const visible = serializePackage(raw);
    expect(visible.privacy_review_required).toBe(true);
    expect(visible.content.executive_summary).not.toContain("DEMO-ACC-0012");
    expect(visible.revision).toBe(packageRevision(raw));
    expect(serializePackage({ ...revisionRow, content: { ...base, case_outcome_at_draft: null } }, [], "not_scam").outcome_review_required).toBe(true);
    expect(serializePackage({ ...revisionRow, content: { ...base, case_outcome_at_draft: null } }, [], null).outcome_review_required).toBe(false);
    expect(serializePackage({ ...revisionRow, missing_fields: ["DEMO-ACC-0012"] }).privacy_review_required).toBe(true);
    expect(redactPackageText("Số tiền 1.000.000.000 VND", [])).toBe("Số tiền 1.000.000.000 VND");
  });
  it("edits content while preserving source, recipient and disclaimer, remasking raw identifiers", () => {
    const content = DraftEditSchema.parse({
      title: "Hồ sơ mô phỏng", executive_summary: "Liên hệ 0912 345 678 và DEMO-ACC-0012",
      facts_established: ["Dữ kiện đã kiểm tra"], evidence_summary: [], recommended_actions: ["Rà soát"],
      missing_fields: [],
    });
    const identifiers = [{value_normalized: "0912345678", value_masked:"091***5678"}];
    const saved = prepareStoredPackageContent(base, "legal", identifiers, content);
    expect(saved.generation_mode).toBe("fallback");
    expect(saved.edited_by_analyst).toBe(true);
    expect(saved.recipient_label).toBe("Bộ phận pháp chế và tuân thủ");
    expect(saved.executive_summary).not.toContain("0912 345 678");
    expect(saved.executive_summary).not.toContain("DEMO-ACC-0012");
    expect(saved.executive_summary).toContain("091***5678");
    expect(saved.disclaimer).toContain("illustrative");
    expect(saved.missing_fields).toContain("Mục bắt buộc còn thiếu: Tóm tắt bằng chứng");
    expect(redactStoredContent(saved, identifiers)).toEqual(saved);
    expect(DraftEditSchema.safeParse({...content, recipient_label:"Đổi nơi nhận"}).success).toBe(false);
    expect(DraftEditSchema.safeParse({...content, title:" "}).success).toBe(false);
  });
});
