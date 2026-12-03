import { describe, expect, it } from "vitest";
import {
  auditPageHref,
  formatAuditDetail,
  formatAuditTime,
  parseAuditFilters,
} from "@/components/analyst/AuditModel";
import {
  nextPackageStatus,
  PackageSchema,
  packageCopyText,
} from "@/components/analyst/PackagesModel";

describe("audit presentation", () => {
  it("hides a raw string at the JSON root even when it is short", () => {
    expect(formatAuditDetail("PRIVATE")).not.toContain("PRIVATE");
  });
  it.each([undefined, "0", "-1", "1.5", "1e2", "1000001", ["2", "3"]])(
    "defaults invalid page %s",
    (page) => {
      expect(parseAuditFilters({ page }).page).toBe(1);
    }
  );
  it("preserves valid filters across pages and resets invalid filters", () => {
    const filters = parseAuditFilters({ page: "2", actor: "ai", action: "create_package" });
    expect(auditPageHref(filters, 3)).toBe("/analyst/audit?page=3&actor=ai&action=create_package");
    expect(parseAuditFilters({ actor: "admin", action: "<script>" })).toEqual({
      page: 1,
      actor: undefined,
      action: undefined,
    });
  });
  it("hides user text, nested content, arrays and unknown keys even when short", () => {
    const result = formatAuditDetail({
      case_id: "DEMO-CASE-01",
      raw_text: "SECRET",
      content: { nested: "SECRET" },
      "SECRET-KEY": "SECRET",
      result: ["SECRET"],
    });
    expect(result).toContain("DEMO-CASE-01");
    expect(result).not.toContain("SECRET");
    expect(result).toContain("Đã ẩn");
  });
  it("bounds long strings and objects without exposing their content", () => {
    expect(formatAuditDetail({ result: "PRIVATE".repeat(1000) })).not.toContain("PRIVATE");
    expect(formatAuditDetail({ result: "PRIVATE".repeat(1000) })).toContain("Văn bản dài");
    expect(
      formatAuditDetail(
        Object.fromEntries(Array.from({ length: 100 }, (_, i) => [`key${i}`, "hidden"]))
      )
    ).toContain("Đã rút gọn");
    expect(formatAuditDetail(null)).toBe("null");
  });
  it("formats time in Vietnam regardless of host timezone", () => {
    expect(formatAuditTime(new Date("2026-11-29T01:00:00Z"))).toContain("08:00:00");
  });
});

describe("package presentation", () => {
  it("only advances one step and stops after export", () => {
    expect(nextPackageStatus("draft")).toBe("reviewed");
    expect(nextPackageStatus("reviewed")).toBe("exported");
    expect(nextPackageStatus("exported")).toBeNull();
  });
  it("validates actual POST/GET content and includes safety notes when copying", () => {
    const pkg = PackageSchema.parse({
      id: "DEMO-PACKAGE-01",
      revision: "0".repeat(64),
      recipient: "legal",
      status: "exported",
      content: {
        title: "DEMO hồ sơ",
        recipient_label: "Pháp chế",
        executive_summary: "Dữ liệu synthetic",
        facts_established: ["DEMO dữ kiện"],
        evidence_summary: [],
        recommended_actions: [],
        missing_fields: ["DEMO thiếu"],
        redacted_fields: ["DEMO che"],
        disclaimer: "Tài liệu minh họa (illustrative), chuyên viên đối chiếu trước khi dùng.",
      },
    });
    const text = packageCopyText(pkg);
    expect(text).toContain("illustrative");
    expect(text).toContain("DEMO thiếu");
    expect(text).toContain("DEMO che");
    expect(text).toContain("Mori không gửi hộ");
    expect(PackageSchema.safeParse({ ...pkg, status: "sent" }).success).toBe(false);
  });
});
