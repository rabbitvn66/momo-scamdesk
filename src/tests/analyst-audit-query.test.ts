import { beforeEach, describe, expect, it, vi } from "vitest";
import { PgDialect } from "drizzle-orm/pg-core";
import { getAuditEventsPage } from "@/lib/db/queries/audit";

const query = vi.hoisted(() => ({
  select: vi.fn(),
  from: vi.fn(),
  where: vi.fn(),
  orderBy: vi.fn(),
  offset: vi.fn(),
  limit: vi.fn(),
}));
vi.mock("@/lib/db/client", () => ({ db: query }));

beforeEach(() => {
  vi.resetAllMocks();
  for (const method of [query.select, query.from, query.where, query.orderBy, query.offset])
    method.mockReturnValue(query);
  query.limit.mockResolvedValue([]);
});

describe("audit paginated reader", () => {
  it("reads 50 rows plus a lookahead with deterministic newest-first ordering", async () => {
    query.limit.mockResolvedValue(
      Array.from({ length: 51 }, (_, i) => ({ id: `DEMO-AUDIT-${i}` }))
    );
    const result = await getAuditEventsPage({
      page: 2,
      actor: "analyst",
      action: "create_package",
    });
    expect(query.offset).toHaveBeenCalledWith(50);
    expect(query.limit).toHaveBeenCalledWith(51);
    expect(result.events).toHaveLength(50);
    expect(result.hasNext).toBe(true);
    const dialect = new PgDialect();
    const where = dialect.sqlToQuery(query.where.mock.calls[0][0]);
    expect(where.params).toEqual(["analyst", "create_package"]);
    expect(where.sql).toContain("'drill_'");
    expect(where.sql).toContain("'drill_assignment'");
    expect(where.sql).toContain("'training_feedback'");
    expect(where.sql).toContain("'drill_red_generation'");
    expect(where.sql).toContain("'security_drill_run'");
    expect(where.sql).toContain("'practice'");
    expect(query.orderBy.mock.calls[0].map((value) => dialect.sqlToQuery(value).sql)).toEqual([
      '"audit_events"."created_at" desc',
      '"audit_events"."id" desc',
    ]);
  });
  it("does not advertise another page when exactly 50 rows remain", async () => {
    query.limit.mockResolvedValue(
      Array.from({ length: 50 }, (_, i) => ({ id: `DEMO-AUDIT-${i}` }))
    );
    expect((await getAuditEventsPage({ page: 1 })).hasNext).toBe(false);
    expect(query.offset).toHaveBeenCalledWith(0);
  });
  it("rejects invalid pagination before accessing the database", async () => {
    await expect(getAuditEventsPage({ page: -1 })).rejects.toThrow();
    expect(query.select).not.toHaveBeenCalled();
  });
  it("excludes Red AI usage even when explicitly filtering generic AI events", async () => {
    await getAuditEventsPage({ page: 1, action: "llm_generate", target_id: "drill_red_generation" });
    const predicate = new PgDialect().sqlToQuery(query.where.mock.calls[0][0]);
    expect(predicate.sql).toContain("'drill_red_generation'");
    expect(predicate.sql).toContain("NOT (");
    expect(predicate.params).toContain("llm_generate");
  });
  it("cannot reveal drill events through an explicit action filter", async () => {
    await getAuditEventsPage({ page: 1, action: "drill_created" });
    const predicate = new PgDialect().sqlToQuery(query.where.mock.calls[0][0]);
    expect(predicate.params).toEqual(["drill_created"]);
    expect(predicate.sql).toContain("left(\"audit_events\".\"action\", 6) <> 'drill_'");
    expect(predicate.sql).toContain(" and ");
  });
});
