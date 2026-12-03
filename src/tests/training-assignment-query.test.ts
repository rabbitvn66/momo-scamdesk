import { beforeEach, describe, expect, it, vi } from "vitest";
import { PgDialect } from "drizzle-orm/pg-core";
import { advanceDrillAssignment, cancelDrillAssignment, getDrillVariantForAssignment, startDrillAssignment } from "@/lib/db/queries/drills";

const query = vi.hoisted(() => ({ transaction: vi.fn(), select: vi.fn(), from: vi.fn(), limit: vi.fn(), update: vi.fn(), set: vi.fn(), where: vi.fn(), returning: vi.fn(), insert: vi.fn(), values: vi.fn() }));
vi.mock("@/lib/db/client", () => ({ db: query }));
const id = "11111111-1111-4111-8111-111111111111";
beforeEach(() => {
  vi.resetAllMocks();
  query.transaction.mockImplementation(callback => callback(query));
  for (const method of [query.select, query.from, query.update, query.set, query.where, query.insert, query.values]) method.mockReturnValue(query);
  query.limit.mockResolvedValue([]); // Standalone assignment: no linked run to lock.
  query.returning.mockResolvedValue([{ id, status: "in_progress" }]);
});
const where = () => new PgDialect().sqlToQuery(query.where.mock.calls.at(-1)![0]);

describe("assignment database mutation guards", () => {
  it("keeps a previously created Helpdesk assignment readable without replacing its stored input", async () => {
    query.limit.mockResolvedValueOnce([{ input: { scenario_version: "staff_helpdesk.v1" } }]);
    expect(await getDrillVariantForAssignment(id)).toBeNull();
    query.limit.mockResolvedValueOnce([{ input: { scenario_version: "unapproved.v1" } }]);
    await expect(getDrillVariantForAssignment(id)).rejects.toThrow();
  });
  it("claims only a pending approved scenario and stores the bound analyst", async () => {
    await startDrillAssignment(id, "staff-one");
    expect(where().params).toEqual([id, "pending", "staff_helpdesk.v1"]);
    expect(query.set).toHaveBeenCalledWith(expect.objectContaining({ status: "in_progress", result: { analyst_id: "staff-one", choices: [] } }));
    expect(query.values).toHaveBeenCalledWith(expect.objectContaining({ action: "drill_started" }));
    expect(query.transaction).toHaveBeenCalledTimes(1);
  });
  it("cancellation cannot overwrite in-progress or completed work", async () => {
    query.returning.mockResolvedValueOnce([]);
    expect(await cancelDrillAssignment(id, "admin-one")).toBeNull();
    expect(where().sql).toContain("not exists");
    expect(where().params).toContain("pending");
    expect(query.insert).not.toHaveBeenCalled();
  });
  it("compares the complete previous JSON state atomically and cannot replay a stale turn", async () => {
    await advanceDrillAssignment(id, "staff-one", ["verify_channel"], ["verify_channel", "pause"]);
    const predicate = where();
    expect(predicate.sql).toContain('"drill_assignments"."result" =');
    expect(predicate.sql).toContain("::jsonb");
    expect(predicate.params).toEqual([id, "in_progress", JSON.stringify({ analyst_id: "staff-one", choices: ["verify_channel"] })]);
    expect(query.values).toHaveBeenCalledWith(expect.objectContaining({ action: "drill_choice_recorded" }));
  });
  it("writes no success audit if compare-and-swap lost a race", async () => {
    query.returning.mockResolvedValueOnce([]);
    expect(await advanceDrillAssignment(id, "staff-one", [], ["verify_channel"])).toBeNull();
    expect(query.insert).not.toHaveBeenCalled();
  });
});
