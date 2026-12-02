import { describe, expect, it } from "vitest";
import { canCreatePackage, DraftEditSchema, nextPackageStatus, PackageMutationSchema } from "@/lib/packages/workflow";
import { packageRevision, prepareStoredPackageContent, redactStoredContent } from "@/lib/packages/storage";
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
