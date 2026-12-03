import raw from "../../../data/seed/defense-lab/scenarios.v1.json";
import { FixtureSetSchema } from "./fixtures-schema";

export const DEFENSE_FIXTURES = FixtureSetSchema.parse(raw);
export function getDefenseFixture(id: string) {
  return DEFENSE_FIXTURES.find(fixture => fixture.id === id);
}
