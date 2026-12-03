import { beforeEach, describe, expect, it, vi } from "vitest";
import { PgDialect } from "drizzle-orm/pg-core";
import { advanceHelpdeskRequest, listHelpdeskRequests } from "@/lib/db/queries/helpdesk";

const query = vi.hoisted(() => ({
  select: vi.fn(), from: vi.fn(), where: vi.fn(), orderBy: vi.fn(), limit: vi.fn(),
  transaction: vi.fn(), update: vi.fn(), set: vi.fn(), returning: vi.fn(), insert: vi.fn(), values: vi.fn(),
}));
vi.mock("@/lib/db/client", () => ({ db: query }));

beforeEach(() => {
  vi.resetAllMocks();
  for (const method of [query.select, query.from, query.where, query.orderBy, query.update, query.set, query.insert, query.values]) {
    method.mockReturnValue(query);
  }
  query.limit.mockResolvedValue([]);
  query.returning.mockResolvedValue([]);
  query.transaction.mockImplementation(callback => callback(query));
});

describe("operational Helpdesk excludes unintegrated drill rows", () => {
  it("filters source before applying the operational list limit", async () => {
    await listHelpdeskRequests();
    const predicate = new PgDialect().sqlToQuery(query.where.mock.calls[0][0]);
    expect(predicate.sql).toContain('"helpdesk_requests"."source" <>');
    expect(predicate.params).toContain("drill");
    expect(query.limit).toHaveBeenCalledWith(100);
  });
  it("prevents operational mutation of a drill row, even with a direct ID", async () => {
    const result = await advanceHelpdeskRequest("11111111-1111-4111-8111-111111111111", "open", "in_progress", "staff-one");
    expect(result).toBeNull();
    const predicate = new PgDialect().sqlToQuery(query.where.mock.calls[0][0]);
    expect(predicate.sql).toContain('"helpdesk_requests"."source" <>');
    expect(predicate.params).toContain("drill");
    expect(query.insert).not.toHaveBeenCalled();
  });
});
