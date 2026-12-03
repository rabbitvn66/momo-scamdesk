import { describe, expect, it } from "vitest";
import { AnalystConfirmSchema, planAnalystConfirmation } from "@/lib/cases/analyst-confirm";
const id = "11111111-1111-4111-8111-111111111111";
const entity = { id, type: "account" as const, value_normalized: "DEMO-ACC-0012", needs_confirmation: true, confirmed_by: null };
const input = (body: Record<string, unknown>) => AnalystConfirmSchema.parse({ action: "analyst_confirm", ...body });
describe("analyst confirmation preflight", () => {
  it("rejects empty, invalid, duplicate and foreign data before writing", () => {
    expect(() => planAnalystConfirmation(input({}), [], null)).toThrow();
    expect(() => planAnalystConfirmation(input({ manual_entities: [{ type: "phone", value: "abc" }] }), [], null)).toThrow();
    expect(() => planAnalystConfirmation(input({ entities: [{ id, value: "DEMO-ACC-0012" }] }), [], null)).toThrow();
    expect(() => planAnalystConfirmation(input({ amount_vnd: 0 }), [entity], null)).toThrow();
    expect(() => planAnalystConfirmation(input({ entities: [{ id, value: entity.value_normalized }], manual_entities: [{ type: "account", value: entity.value_normalized }] }), [entity], null)).toThrow();
    expect(AnalystConfirmSchema.safeParse({ action: "analyst_confirm", amount_vnd: 10000000001 }).success).toBe(false);
  });
  it("accepts explicit corrections and amount-only records", () => {
    expect(planAnalystConfirmation(input({ entities: [{ id, value: "DEMO-ACC-0013" }] }), [entity], null).updates.get(id)?.value_normalized).toBe("DEMO-ACC-0013");
    expect(planAnalystConfirmation(input({ amount_vnd: 0 }), [], null).amount).toBe(0);
  });
});
