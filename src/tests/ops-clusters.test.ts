import { describe, expect, it } from "vitest";
import { buildCampaignClusters } from "@/lib/ops/clusters";
import { bucketDailySeries14d } from "@/lib/db/queries/ops";

describe("ops clusters & 14d series", () => {
  it("buildCampaignClusters gom cụm bằng union-find, loại sim và quá 30 ngày", () => {
    const now = new Date("2026-12-01T12:00:00.000Z");
    const recent = new Date("2026-11-28T12:00:00.000Z");
    const old = new Date("2026-10-01T12:00:00.000Z");

    const cases = [
      { id: "c1", source: "reporter", scenario_family: "police_impersonation", created_at: recent },
      { id: "c2", source: "reporter", scenario_family: "police_impersonation", created_at: recent },
      { id: "c3", source: "reporter", scenario_family: "police_impersonation", created_at: recent },
      { id: "c_sim", source: "sim", scenario_family: "fake_receipt", created_at: recent },
    ];

    const edges = [
      { case_a: "c1", case_b: "c2", status: "confirmed_link", created_at: recent },
      { case_a: "c2", case_b: "c3", status: "confirmed_link", created_at: recent },
      { case_a: "c1", case_b: "c_sim", status: "confirmed_link", created_at: recent },
      { case_a: "c1", case_b: "c2", status: "confirmed_link", created_at: old },
    ];

    const clusters = buildCampaignClusters(edges, cases, now);
    expect(clusters).toHaveLength(1);
    expect(clusters[0]?.size).toBe(3);
    expect(clusters[0]?.case_ids).toEqual(["c1", "c2", "c3"]);
    expect(clusters[0]?.shared_indicators_count).toBeNull();
    expect(clusters[0]?.scenario_family).toBe("police_impersonation");
  });

  it("bucketDailySeries14d trả đủ 14 ngày đúng bucket", () => {
    const now = new Date("2026-12-01T12:00:00.000Z");
    const series = bucketDailySeries14d(
      [new Date("2026-12-01T08:00:00.000Z"), new Date("2026-11-30T10:00:00.000Z")],
      now
    );
    expect(series).toHaveLength(14);
    expect(series[13]).toEqual({ date: "2026-12-01", count: 1 });
    expect(series[12]).toEqual({ date: "2026-11-30", count: 1 });
  });
});
