import { expect, test } from "@playwright/test";
import postgres from "postgres";
import demoCases from "../data/seed/cases.demo.json";
import { getEnumRarityCounts } from "../src/lib/matching/rarity";
import { TacticProfileSchema } from "../src/lib/ai/schemas/tactic-profile";
import { assertDefenseTestDatabase, isDefenseTestDatabase } from "./defense-lab-isolation";

test("@db rarity aggregate matches independent per-field counts", async () => {
  test.skip(!isDefenseTestDatabase(), "Cần PostgreSQL local cô lập.");
  assertDefenseTestDatabase();
  const sql = postgres(process.env.DATABASE_URL!, { max: 1 });
  try {
    const profile = TacticProfileSchema.parse(demoCases[0].tactic_profile);
    const actual = await getEnumRarityCounts(profile);
    const [total] = await sql`select count(*)::int as n from cases where tactic_profile is not null and status in ('ready','in_progress','closed')`;
    expect(actual.N).toBe(total.n);
    for (const field of ["attack_vector", "impersonated_role", "requested_action", "requested_tool", "payment_channel"] as const) {
      const value = profile[field].value;
      if (!value) { expect(actual.counts[field]).toBeUndefined(); continue; }
      const [row] = await sql`select count(*)::int as n from cases where status in ('ready','in_progress','closed')
        and tactic_profile->${field}->>'value' = ${value}`;
      expect(actual.counts[field]).toBe(row.n);
    }
  } finally { await sql.end(); }
});
