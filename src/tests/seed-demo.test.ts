import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { evaluateIndicatorEligibility } from "../lib/indicators/eligibility";
import { normalizeEntityValue } from "../lib/matching/normalize";
import { transformSeedCase, type RawSeedCase } from "../lib/seed/loader";
import { validateProfileEvidence, verifyVerbatimExcerpt } from "../lib/ai/verify";

const readCases = (name: string): RawSeedCase[] =>
  JSON.parse(fs.readFileSync(path.resolve(__dirname, "../../data/seed", name), "utf8")) as RawSeedCase[];

const original = readCases("cases.seed.json");
const demo = readCases("cases.demo.json");
const staged = readCases("cases.new.json");
// Giữ tên thương hiệu thật khỏi nội dung nguồn bằng cách tách chuỗi kiểm tra.
const bannedBrands = [["s", "hopee"], ["la", "zada"], ["mo", "mo"]].map((parts) => parts.join(""));
const byNumber = (start: number, end: number) =>
  demo.filter((item) => {
    const number = Number(item.id.slice(-3));
    return number >= start && number <= end;
  });

describe("demo seed corpus", () => {
  it("supports every populated profile field with a literal excerpt in every seed file", () => {
    for (const item of [...original, ...demo, ...staged]) {
      const { caseRecord } = transformSeedCase(item);
      const profile = caseRecord.tactic_profile;
      expect(validateProfileEvidence(profile, item.raw_text)).toEqual(profile);
      for (const field of Object.values(profile)) {
        if (typeof field === "string") continue;
        if (field.value === null) {
          expect(field.level).toBe("low");
          expect(field.evidence).toEqual([]);
        } else {
          expect(field.evidence.length).toBeGreaterThan(0);
        }
        for (const evidence of field.evidence) {
          expect(evidence.source).toBe("text");
          expect(item.raw_text).toContain(evidence.excerpt);
          expect(verifyVerbatimExcerpt(item.raw_text, evidence.excerpt)).toBe(true);
        }
        if (field.provenance === "inferred") expect(field.level).not.toBe("high");
      }
      expect(item.summary).toMatch(/[.!?]$/);
      expect(item.summary).not.toMatch(/\.\.\.|…$/);
      expect(item.urgency_score).toBeGreaterThanOrEqual(0);
      expect(item.urgency_score).toBeLessThanOrEqual(10);
      expect(caseRecord.created_at).toBeInstanceOf(Date);
      if (caseRecord.closed_at) {
        expect(caseRecord.closed_at.getTime()).toBeGreaterThan(caseRecord.created_at!.getTime());
        expect(caseRecord.status).toBe("closed");
      }
    }
  });

  it("keeps the staged copies consistent and preserves a cross-account evidence example", () => {
    for (const copy of staged) {
      const seed = original.find((item) => item.id === copy.id)!;
      expect(copy.raw_text).toBe(seed.raw_text);
      expect(copy.summary).toBe(seed.summary);
      expect(copy.tactic_profile).toEqual(seed.tactic_profile);
      expect(copy.entities).toEqual(seed.entities);
    }
    const [a, b] = byNumber(210, 211);
    expect(a.entities[0].value_normalized).not.toBe(b.entities[0].value_normalized);
    for (const item of [a, b]) {
      const profile = transformSeedCase(item).caseRecord.tactic_profile;
      expect(profile.distinctive_markers.value).toContain("đối chiếu 47");
      expect(item.raw_text).toContain("Ban hồ sơ Mây Bắc");
    }
  });

  it("keeps the original cases and validates every new case through the loader", () => {
    expect(original).toHaveLength(9);
    expect(demo).toHaveLength(28);
    const ids = [...original, ...demo].map((item) => item.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const item of demo) {
      expect(item.is_synthetic).toBe(true);
      const transformed = transformSeedCase(item);
      expect(transformed.caseRecord.status).toBe(item.status);
      expect(transformed.caseRecord.outcome).toBe(item.outcome);
      expect(transformed.caseRecord.is_synthetic).toBe(true);
      expect(transformed.caseRecord.created_at).toBeInstanceOf(Date);
      for (const entity of transformed.entities) {
        expect(normalizeEntityValue(entity.type, entity.value_normalized).normalized).toBe(entity.value_normalized);
        if (entity.type === "account" || entity.type === "phone") {
          expect(entity.value_normalized).toMatch(/^DEMO-/);
        } else {
          expect(entity.value_normalized).toMatch(/\.example$/);
        }
      }
      for (const brand of bannedBrands) {
        expect(item.raw_text.toLowerCase()).not.toContain(brand);
      }
    }
  });

  it("has three exact-indicator clusters and two tactic-only clusters", () => {
    for (const [start, end] of [[201, 203], [204, 206], [207, 209]]) {
      const cluster = byNumber(start, end);
      expect(cluster).toHaveLength(3);
      const values = cluster.map((item) => item.entities[0].value_normalized);
      expect(new Set(values).size).toBe(1);
    }
    expect(byNumber(207, 209)[0].entities[0].type).toBe("domain");
    for (const [start, end] of [[210, 212], [213, 215]]) {
      const cluster = byNumber(start, end);
      expect(cluster).toHaveLength(3);
      expect(new Set(cluster.map((item) => item.scenario_family)).size).toBe(1);
      expect(new Set(cluster.flatMap((item) => item.entities.map((entity) => entity.value_normalized))).size).toBe(3);
    }
    expect(byNumber(216, 219)).toHaveLength(4);
    expect(byNumber(220, 222)).toHaveLength(3);
  });

  it("labels pre-confirmed exceptions and leaves the live pair unpromoted", () => {
    const preconfirmed = byNumber(223, 226);
    expect(preconfirmed).toHaveLength(4);
    for (const item of preconfirmed) {
      expect(item.status).toBe("closed");
      expect(item.outcome).toBe("confirmed_scam");
      expect(item.entities.every((entity) => entity.lookup_eligible === true)).toBe(true);
    }
    const live = byNumber(227, 228);
    expect(live).toHaveLength(2);
    for (const item of live) {
      expect(item.status).toBe("ready");
      expect(item.outcome).toBeNull();
      expect(item.entities.every((entity) => entity.lookup_eligible === false)).toBe(true);
      for (const entity of item.entities) {
        expect(evaluateIndicatorEligibility({
          caseOutcome: "confirmed_scam",
          confirmedBy: entity.confirmed_by,
          needsConfirmation: entity.needs_confirmation ?? true,
          distinctCasesCount: 2,
          hasConfirmedLink: false,
        })).toEqual({ eligible: false, reason_code: "link_not_confirmed" });
      }
    }
    expect(live[0].entities.map((entity) => entity.value_normalized)).toEqual(
      live[1].entities.map((entity) => entity.value_normalized)
    );
  });

  it("produces identical case, entity, and evidence IDs on repeated transformation", () => {
    const first = demo.map(transformSeedCase);
    const second = demo.map(transformSeedCase);
    expect(first).toEqual(second);
    const entityIds = first.flatMap((item) => item.entities.map((entity) => entity.id));
    expect(new Set(entityIds).size).toBe(entityIds.length);
  });
});
