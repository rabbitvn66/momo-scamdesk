import { describe, expect, it } from "vitest";
import original from "../../data/seed/cases.seed.json";
import demo from "../../data/seed/cases.demo.json";
import { sharedSeedPairs } from "../../scripts/seed-demo-links";
import type { RawSeedCase } from "../lib/seed/loader";

describe("synthetic graph seed candidates", () => {
  it("derives unique pairs from shared identifiers without manufacturing unrelated edges", () => {
    const rows = [...original, ...demo] as RawSeedCase[];
    const pairs = sharedSeedPairs(rows);
    expect(pairs).toHaveLength(12);
    expect(new Set(pairs.map(pair => `${pair.a}:${pair.b}`)).size).toBe(pairs.length);
    for (const pair of pairs) {
      const first = rows.find(row => row.id === pair.a);
      const second = rows.find(row => row.id === pair.b);
      expect(first).toBeDefined();
      expect(second).toBeDefined();
      for (const indicator of pair.shared) {
        expect(first?.entities).toContainEqual(expect.objectContaining({ type: indicator.type, value_normalized: indicator.value }));
        expect(second?.entities).toContainEqual(expect.objectContaining({ type: indicator.type, value_normalized: indicator.value }));
      }
    }
  });
});
