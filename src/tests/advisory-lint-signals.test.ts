import { describe, expect, it } from "vitest";
import { lintAdvisoryContent } from "@/lib/advisories/lint";
import { buildTemplateAdvisoryContent } from "@/lib/advisories/draft";
import {
  canPublishPublicSystemAdvisory,
  computeAdvisorySignals,
  computeSecurityDigest,
} from "@/lib/advisories/signals";

describe("lintAdvisoryContent", () => {
  it("chấp nhận nội dung mẫu hợp lệ", () => {
    const clean = buildTemplateAdvisoryContent("police_impersonation");
    expect(lintAdvisoryContent(clean)).toEqual([]);
  });

  it("chặn URL, số điện thoại, mã DEMO-*, lời hứa hoàn tiền, từ xấu hổ, HTML", () => {
    const base = buildTemplateAdvisoryContent("police_impersonation");
    const dirty = {
      ...base,
      hook: "Truy cập https://evil.example hoặc gọi 19001234",
      story: "Mã DEMO-ACC-9999 chắc chắn hoàn tiền 100% <script>alert(1)</script>",
      reassurance: "Đừng làm người ngu dại nữa.",
    };
    const codes = lintAdvisoryContent(dirty).map((i) => i.code);
    expect(codes).toContain("contains_url");
    expect(codes).toContain("contains_phone");
    expect(codes).toContain("contains_demo_id");
    expect(codes).toContain("contains_promise");
    expect(codes).toContain("contains_html_or_markdown");
    expect(codes).toContain("contains_shaming");
  });
});

describe("computeAdvisorySignals & computeSecurityDigest", () => {
  it("đề xuất khi >= 3 ca hoặc >= 2 ca confirmed_scam trong 7 ngày, loại sim", () => {
    const now = new Date("2026-12-01T12:00:00.000Z");
    const recent = new Date("2026-11-30T12:00:00.000Z");

    const suggestions = computeAdvisorySignals(
      [
        { scenario_family: "police_impersonation", created_at: recent, outcome: "confirmed_scam", source: "reporter", attack_vector: "call" },
        { scenario_family: "police_impersonation", created_at: recent, outcome: "confirmed_scam", source: "reporter", attack_vector: "web" },
        { scenario_family: "fake_receipt", created_at: recent, outcome: null, source: "sim", attack_vector: "social_chat" },
        { scenario_family: "fake_receipt", created_at: recent, outcome: null, source: "sim", attack_vector: "social_chat" },
        { scenario_family: "fake_receipt", created_at: recent, outcome: null, source: "sim", attack_vector: "social_chat" },
      ],
      now
    );

    expect(suggestions).toHaveLength(1);
    expect(suggestions[0]?.scenario_family).toBe("police_impersonation");
    expect(suggestions[0]?.category).toBe("cyber");
    expect(canPublishPublicSystemAdvisory({ total: 2, confirmed_count: 2 })).toBe(false);
    expect(canPublishPublicSystemAdvisory({ total: 3, confirmed_count: 2 })).toBe(true);
  });

  it("rejects invalid aggregate values and impossible counts", () => {
    for (const value of [{total:"3",confirmed_count:2},{total:3,confirmed_count:4},{total:3.5,confirmed_count:2},{total:3,confirmed_count:1},{total:Infinity,confirmed_count:2}]) expect(canPublishPublicSystemAdvisory(value)).toBe(false);
  });

  it("computeSecurityDigest chỉ tổng hợp số đếm", () => {
    const now = new Date("2026-12-01T12:00:00.000Z");
    const digest = computeSecurityDigest(
      [{ rule_code: "login_brute_force", severity: "high", created_at: now }],
      [{ category: "vulnerability", created_at: now }],
      now
    );
    expect(digest).not.toBeNull();
    expect(digest?.audience).toBe("staff");
    expect(digest?.evidence.total_alerts).toBe(1);
    expect(digest?.evidence.total_reports).toBe(1);
  });
});
