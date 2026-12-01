import { beforeEach, describe, expect, it, vi } from "vitest";
import { PgDialect } from "drizzle-orm/pg-core";
import { hasEligibleIndicator } from "@/lib/db/queries/entities";

const query = vi.hoisted(() => ({
  select: vi.fn(),
  from: vi.fn(),
  where: vi.fn(),
  limit: vi.fn(),
}));
vi.mock("@/lib/db/client", () => ({ db: query }));
beforeEach(() => {
  vi.resetAllMocks();
  query.select.mockReturnValue(query);
  query.from.mockReturnValue(query);
  query.where.mockReturnValue(query);
  query.limit.mockResolvedValue([]);
});

describe("eligible indicator exact query", () => {
  it("requires lookup eligibility and exact type/value equality", async () => {
    query.limit.mockResolvedValue([{ found: 1 }]);
    expect(await hasEligibleIndicator([{ type: "account", normalized: "DEMO-ACC-0012" }])).toBe(
      true
    );
    const sql = new PgDialect().sqlToQuery(query.where.mock.calls[0][0]);
    expect(sql.params).toEqual([true, "account", "DEMO-ACC-0012"]);
    expect(sql.sql).toContain('"entities"."lookup_eligible" =');
    expect(sql.sql).toContain('"entities"."value_normalized" =');
    expect(sql.sql).not.toMatch(/like|similar/i);
    expect(sql.sql).not.toContain("outcome"); // A confirmed case never substitutes for eligibility.
    expect(Object.keys(query.select.mock.calls[0][0])).toEqual(["found"]);
    expect(query.limit).toHaveBeenCalledWith(1);
  });
  it("returns false when no eligible row matches", async () => {
    expect(await hasEligibleIndicator([{ type: "phone", normalized: "DEMO-PHONE-0007" }])).toBe(
      false
    );
  });
  it("does not query the database for an empty candidate list", async () => {
    expect(await hasEligibleIndicator([])).toBe(false);
    expect(query.select).not.toHaveBeenCalled();
  });
});
