import { beforeEach, describe, expect, it, vi } from "vitest";
import { ownerActionPackages, auditEvents, cases, entities } from "@/lib/db/schema";
import { mutatePackage, insertPackage } from "@/lib/db/queries/packages";
import { packageRevision, prepareStoredPackageContent } from "@/lib/packages/storage";
import type { StoredPackageContent } from "@/lib/packages/workflow";

const state = vi.hoisted(() => ({
  rows: [] as unknown[][],
  writes: [] as { table: unknown; data: unknown }[],
  locks: [] as unknown[],
  auditFails: false,
  transaction: vi.fn(),
}));
vi.mock("@/lib/db/client", () => ({ db: { transaction: state.transaction } }));

const caseId = "00000000-0000-4000-8000-000000000001";
const packageId = "00000000-0000-4000-8000-000000000002";
const now = new Date("2026-12-03T00:00:00Z");
const base: StoredPackageContent = {
  title: "Đề nghị mô phỏng", recipient_label: "Quản lý rủi ro", executive_summary: "Tóm tắt hồ sơ",
  facts_established: ["Dữ kiện ghi nhận"], evidence_summary: ["Trích đoạn văn bản đã đối chiếu (đã che): \"Lời kể đã đối chiếu\""], recommended_actions: ["Rà soát"],
  missing_fields: [], redacted_fields: [], disclaimer: "Mẫu minh họa", generation_mode: "fallback",
  case_outcome_at_draft: "confirmed_scam",
};
const content = prepareStoredPackageContent(base, "risk_lead", []);
const row = { id: packageId, case_id: caseId, recipient: "risk_lead" as const, status: "draft" as const,
  template_id: "tpl_risk_lead_v1", template_label: "illustrative", created_by: "analyst-01",
  content, missing_fields: content.missing_fields, redactions: content.redacted_fields,
  reviewed_by: null, created_at: now };
const parent = { id: caseId, status: "closed", outcome: "confirmed_scam", updated_at: now };

beforeEach(() => {
  state.rows = [[parent], [row], [], [{ source: "text", verified_verbatim: true, provenance: "reported", excerpt: "Lời kể đã đối chiếu" }]];
  state.writes = [];
  state.locks = [];
  state.auditFails = false;
  state.transaction.mockReset();
  state.transaction.mockImplementation(async (fn: (tx: unknown) => Promise<unknown>) => {
    const staged: typeof state.writes = [];
    const tx = {
      select: () => ({ from: (table: unknown) => ({ where: () => {
        const data = state.rows.shift() ?? [];
        return Object.assign(Promise.resolve(data), { for: (kind: string) => {
          expect(kind).toBe("update"); state.locks.push(table); return Promise.resolve(data);
        } });
      } }) }),
      update: (table: unknown) => ({ set: (data: object) => ({ where: () => ({ returning: async () => {
        staged.push({ table, data }); return [{ ...row, ...data }];
      } }) }) }),
      insert: (table: unknown) => ({ values: (data: object) => {
        if (table === auditEvents && state.auditFails) return Promise.reject(new Error("audit unavailable"));
        staged.push({ table, data });
        return table === ownerActionPackages ? { returning: async () => [{ ...row, ...data }] } : Promise.resolve();
      } }),
    };
    const result = await fn(tx);
    state.writes.push(...staged);
    return result;
  });
});

describe("package DB transaction boundary (mocked SQL, no external database)", () => {
  it("locks parent and package, saves content and audit in one transaction", async () => {
    const saved = await mutatePackage(caseId, packageId, { status: "reviewed", revision: packageRevision(row) }, "analyst-02");
    expect(saved.status).toBe("reviewed");
    expect(state.transaction).toHaveBeenCalledTimes(1);
    expect(state.locks).toEqual([cases, ownerActionPackages]);
    expect(state.writes.map(w => w.table)).toEqual([ownerActionPackages, auditEvents]);
    expect(state.writes[1].data).toMatchObject({ action: "review_package", target_id: packageId });
  });
  it("rejects a stale revision before any write", async () => {
    await expect(mutatePackage(caseId, packageId, { status: "reviewed", revision: "0".repeat(64) }, "analyst-02")).rejects.toThrow("phiên khác");
    expect(state.writes).toHaveLength(0);
  });
  it("rejects invented evidence in a draft edit", async () => {
    state.rows = [[parent], [row], [], [{ source: "text", verified_verbatim: true, provenance: "reported", excerpt: "Lời kể đã đối chiếu" }]];
    await expect(mutatePackage(caseId, packageId, { action: "edit", revision: packageRevision(row), content: {
      title: content.title, executive_summary: content.executive_summary,
      facts_established: content.facts_established, evidence_summary: ["Biên lai chưa có trong hồ sơ"],
      recommended_actions: content.recommended_actions, missing_fields: content.missing_fields,
    } }, "analyst-02")).rejects.toThrow("Chỉ giữ trích đoạn");
    expect(state.writes).toHaveLength(0);
  });
  it("rejects historical invented evidence before review", async () => {
    const historical = { ...row, content: { ...content, evidence_summary: ["Biên lai chưa có trong hồ sơ"] } };
    state.rows = [[parent], [historical], [], [{ source: "text", verified_verbatim: true, provenance: "reported", excerpt: "Lời kể đã đối chiếu" }]];
    await expect(mutatePackage(caseId, packageId, { status: "reviewed", revision: packageRevision(historical) }, "analyst-02")).rejects.toThrow("Chỉ giữ trích đoạn");
    expect(state.writes).toHaveLength(0);
  });
  it("allows saving a verified text excerpt and records the edit audit", async () => {
    state.rows = [[parent], [row], [], [{ source: "text", verified_verbatim: true, provenance: "reported", excerpt: "Lời kể đã đối chiếu" }]];
    const edited = await mutatePackage(caseId, packageId, { action: "edit", revision: packageRevision(row), content: {
      title: "Đề nghị đã sửa", executive_summary: content.executive_summary,
      facts_established: content.facts_established,
      evidence_summary: ["Trích đoạn văn bản đã đối chiếu (đã che): \"Lời kể đã đối chiếu\""],
      recommended_actions: content.recommended_actions, missing_fields: content.missing_fields,
    } }, "analyst-02");
    expect(edited.content).toMatchObject({ title: "Đề nghị đã sửa" });
    expect(state.writes.map(write => write.table)).toEqual([ownerActionPackages, auditEvents]);
  });
  it("does not skip review", async () => {
    await expect(mutatePackage(caseId, packageId, { status: "exported", revision: packageRevision(row) }, "analyst-02")).rejects.toThrow("Chỉ được duyệt");
    expect(state.writes).toHaveLength(0);
  });
  it("rejects an outcome changed after drafting", async () => {
    state.rows[0] = [{ ...parent, outcome: "not_scam" }];
    await expect(mutatePackage(caseId, packageId, { status: "reviewed", revision: packageRevision(row) }, "analyst-02")).rejects.toThrow("Kết luận");
    expect(state.writes).toHaveLength(0);
  });
  it("propagates audit failure instead of reporting success", async () => {
    state.auditFails = true;
    await expect(mutatePackage(caseId, packageId, { status: "reviewed", revision: packageRevision(row) }, "analyst-02")).rejects.toThrow("audit unavailable");
    expect(state.writes).toHaveLength(0);
  });
  it("rechecks quota under parent lock before insertion", async () => {
    state.rows = [[parent], [{ count: 3 }]];
    await expect(insertPackage({ case_id: caseId, recipient: "risk_lead", template_id: "tpl_risk_lead_v1", content, created_by: "analyst-01" }, now)).rejects.toThrow("tối đa 3");
    expect(state.locks).toEqual([cases]);
    expect(state.writes).toHaveLength(0);
  });
  it("persists a draft for a closed case without changing the case", async () => {
    state.rows = [[parent], [{ count: 0 }], []];
    const saved = await insertPackage({ case_id: caseId, recipient: "risk_lead", template_id: "tpl_risk_lead_v1", content, created_by: "analyst-01" }, now);
    expect(saved.status).toBe("draft");
    expect(state.writes.map(w => w.table)).toEqual([ownerActionPackages, auditEvents]);
    expect(state.writes[1].data).toMatchObject({ action: "create_package" });
    expect(state.writes.some(w => w.table === cases || w.table === entities)).toBe(false);
  });
});
