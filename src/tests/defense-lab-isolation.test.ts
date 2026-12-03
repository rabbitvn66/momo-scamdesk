import { expect, it } from "vitest";
import { assertDefenseTestDatabase, isDefenseTestDatabase } from "../../e2e/defense-lab-isolation";

it("fails closed for external, shared, mismatched or underspecified E2E databases", () => {
  const url = "postgresql://DEMO:DEMO@127.0.0.1:55436/mori_e2e_defense";
  const safe = { E2E_WITH_DB: "1", DATABASE_URL: url, E2E_TEST_DATABASE_URL: url };
  expect(isDefenseTestDatabase(safe)).toBe(true);
  for (const change of [
    { E2E_WITH_DB: "0" }, { BASE_URL: "http://localhost:3036" }, { E2E_TEST_DATABASE_URL: "different" },
    ...["postgresql://DEMO:DEMO@remote.example:5432/mori_e2e_defense", "postgresql://DEMO:DEMO@127.0.0.1:5432/shared",
      "postgresql://DEMO:DEMO@127.0.0.1/mori_e2e_defense", "https://127.0.0.1:5432/mori_e2e_defense"].map(database => ({ DATABASE_URL: database, E2E_TEST_DATABASE_URL: database })),
  ]) {
    expect(isDefenseTestDatabase({ ...safe, ...change })).toBe(false);
    expect(() => assertDefenseTestDatabase({ ...safe, ...change })).toThrow("từ chối ghi DB");
  }
});
