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
});
