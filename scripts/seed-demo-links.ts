import fs from "node:fs";
import path from "node:path";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "../src/lib/db/client";
import { auditEvents, caseLinks, cases, entities } from "../src/lib/db/schema";
import { compareEnumFields } from "../src/lib/matching/fields";
import { calculateTacticScore } from "../src/lib/matching/score";
import { buildRarityMap, getEnumRarityCounts } from "../src/lib/matching/rarity";
import { MATCHING_CONFIG_V1 } from "../src/lib/matching/config";
import { TacticProfileSchema } from "../src/lib/ai/schemas/tactic-profile";
import { RawSeedCase, validateSeedCase } from "../src/lib/seed/loader";

type SeedPair = { a: string; b: string; shared: Array<{ type: string; value: string }> };

export function sharedSeedPairs(rows: RawSeedCase[]): SeedPair[] {
  const byValue = new Map<string, Array<{ id: string; type: string; value: string }>>();
  for (const row of rows) {
    validateSeedCase(row);
    if (row.status === "needs_confirmation") continue;
    for (const entity of row.entities) {
      const key = `${entity.type}:${entity.value_normalized}`;
      const group = byValue.get(key) ?? [];
      group.push({ id: row.id, type: entity.type, value: entity.value_normalized });
      byValue.set(key, group);
    }
  }
  const pairs = new Map<string, SeedPair>();
  for (const group of byValue.values()) {
    for (let i = 0; i < group.length; i++) for (let j = i + 1; j < group.length; j++) {
      const [a, b] = [group[i].id, group[j].id].sort();
      const key = `${a}:${b}`;
      const pair = pairs.get(key) ?? { a, b, shared: [] };
      pair.shared.push({ type: group[i].type, value: group[i].value });
      pairs.set(key, pair);
    }
  }
  return [...pairs.values()];
}

function assertIsolatedDatabase() {
  const url = process.env.DATABASE_URL;
  if (!url || url !== process.env.E2E_TEST_DATABASE_URL) throw new Error("Chỉ cho phép --apply với DATABASE_URL trùng E2E_TEST_DATABASE_URL.");
  const parsed = new URL(url);
  if (!["localhost", "127.0.0.1", "::1"].includes(parsed.hostname) || !/^mori_e2e_[a-z0-9_]+$/.test(parsed.pathname.slice(1))) {
    throw new Error("Chỉ cho phép PostgreSQL test local mori_e2e_*.");
  }
}

export async function runSeedDemoLinks(apply = false) {
  const files = ["cases.seed.json", "cases.demo.json"];
  const rows = files.flatMap(file => JSON.parse(fs.readFileSync(path.join(process.cwd(), "data/seed", file), "utf8")) as RawSeedCase[]);
  const pairs = sharedSeedPairs(rows);
  if (!apply) return { pairs: pairs.length, inserted: 0, dryRun: true };
  assertIsolatedDatabase();
  const ids = [...new Set(pairs.flatMap(pair => [pair.a, pair.b]))];
  const dbCases = await db.select().from(cases).where(and(inArray(cases.id, ids), eq(cases.source, "seed"), eq(cases.is_synthetic, true)));
  const byId = new Map(dbCases.map(row => [row.id, row]));
  const dbEntities = await db.select().from(entities).where(inArray(entities.case_id, ids));
  let inserted = 0;
  for (const pair of pairs) {
    const first = byId.get(pair.a);
    const second = byId.get(pair.b);
    if (!first || !second || !["ready", "in_progress", "closed"].includes(first.status) || !["ready", "in_progress", "closed"].includes(second.status)) continue;
    const profileA = TacticProfileSchema.safeParse(first.tactic_profile);
    const profileB = TacticProfileSchema.safeParse(second.tactic_profile);
    if (!profileA.success || !profileB.success) continue;
    const fields = compareEnumFields(profileA.data, profileB.data);
    const { N, counts } = await getEnumRarityCounts(profileA.data);
    const score = calculateTacticScore(fields, buildRarityMap(counts, N));
    const shared = pair.shared.map(item => ({
      type: item.type,
      masked: dbEntities.find(entity => entity.case_id === pair.a && entity.type === item.type && entity.value_normalized === item.value)?.value_masked ?? "******",
    }));
    await db.transaction(async tx => {
      const result = await tx.insert(caseLinks).values({
        case_a: pair.a, case_b: pair.b, status: "suspected_link", score,
        shared_indicators: shared, field_results: fields,
        counter_evidence: fields.filter(field => field.status === "different").map(field => field.reason),
        config_version: `${MATCHING_CONFIG_V1.version}:seed-enum-only`,
      }).onConflictDoNothing().returning({ id: caseLinks.id });
      if (result[0]) {
        await tx.insert(auditEvents).values({ actor: "system", action: "seed_suspected_link", target_type: "case_link", target_id: result[0].id,
          detail: { case_a: pair.a, case_b: pair.b, basis: "shared_synthetic_identifier_and_enum_comparison" } });
        inserted++;
      }
    });
  }
  return { pairs: pairs.length, inserted, dryRun: false };
}

if (require.main === module) {
  runSeedDemoLinks(process.argv.includes("--apply"))
    .then(result => console.log(`Seed liên kết: dryRun=${result.dryRun}, pairs=${result.pairs}, inserted=${result.inserted}`))
    .catch(error => { console.error(error); process.exitCode = 1; });
}
