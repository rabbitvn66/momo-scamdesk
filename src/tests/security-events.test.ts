import { beforeEach, describe, expect, it, vi } from "vitest";

const mockAudit = vi.fn();
const mockSelect = vi.fn();

vi.mock("@/lib/audit", () => ({
  audit: (...args: unknown[]) => mockAudit(...args),
}));

vi.mock("@/lib/config/env", () => ({
  getSessionSecret: () => "test-secret-key-minimum-32-chars-long!!",
}));

vi.mock("@/lib/db/client", () => ({
  db: {
    select: (...args: unknown[]) => mockSelect(...args),
  },
}));

vi.mock("@/lib/security/rules", () => ({
  evaluateSecurityRules: vi.fn().mockResolvedValue(undefined),
}));

import { computeTargetHash, recordSecurityEvent } from "@/lib/security/events";

describe("security events (Part A)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAudit.mockResolvedValue(undefined);
    mockSelect.mockReturnValue({
      from: () => ({
        where: () => Promise.resolve([{ value: 0 }]),
      }),
    });
  });

  it("chỉ lưu field cho phép, không lọt chuỗi sentinel", async () => {
    await recordSecurityEvent({
      code: "sec_indicator_probe",
      ipHash: "abcdef1234567890",
      meta: {
        scope: "precheck",
        target_hash: computeTargetHash("DEMO-ACC-9001"),
      },
    });

    expect(mockAudit).toHaveBeenCalledTimes(1);
    const call = mockAudit.mock.calls[0]?.[0];
    expect(call.action).toBe("sec_indicator_probe");
    expect(call.detail.ip).toBe("abcdef123456");
    expect(call.detail.scope).toBe("precheck");
    expect(call.detail.target_hash).toHaveLength(16);
    expect(JSON.stringify(call.detail)).not.toContain("DEMO-ACC-9001");
  });

  it("chống lạm dụng DB: >= 50 sự kiện/10 phút thì không ghi thêm audit", async () => {
    mockSelect.mockReturnValue({
      from: () => ({
        where: () => Promise.resolve([{ value: 50 }]),
      }),
    });

    await recordSecurityEvent({
      code: "sec_rate_limited",
      ipHash: "abcdef1234567890",
      meta: { scope: "report" },
    });

    expect(mockAudit).not.toHaveBeenCalled();
  });

  it("lỗi DB không ném ra ngoài", async () => {
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    mockSelect.mockReturnValue({
      from: () => ({
        where: () => Promise.reject(new Error("DB down")),
      }),
    });

    await expect(
      recordSecurityEvent({
        code: "sec_upload_rejected",
        ipHash: "abcdef1234567890",
        meta: { scope: "report" },
      })
    ).resolves.toBeUndefined();

    errSpy.mockRestore();
  });

  it("target_hash ổn định cùng đầu vào và không chứa giá trị gốc", () => {
    const h1 = computeTargetHash("DEMO-ACC-9001");
    const h2 = computeTargetHash("DEMO-ACC-9001");
    expect(h1).toBe(h2);
    expect(h1).toHaveLength(16);
    expect(h1).not.toContain("DEMO-ACC-9001");
  });
});
