import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PgDialect } from "drizzle-orm/pg-core";
import type { SQL } from "drizzle-orm";
import demoCases from "../../data/seed/cases.demo.json";
import { cases, entities, evidenceRefs } from "../lib/db/schema";

const state = vi.hoisted(() => ({
  fixture: {} as unknown,
  caseTable: undefined as unknown,
  isNew: false,
  mayRefresh: true,
  inserts: [] as { table: unknown; values: unknown }[],
  updates: [] as { table: unknown; values: Record<string, unknown>; where: unknown }[],
  deletes: [] as { table: unknown; where: unknown }[],
  transactions: 0,
}));

vi.mock("node:fs", () => ({
  default: {
    existsSync: () => true,
    readFileSync: (file: string) => JSON.stringify(file.endsWith("cases.demo.json") ? [] : [state.fixture]),
  },
}));

vi.mock("../lib/db/client", () => ({
  db: {
    transaction: async (run: (tx: unknown) => Promise<void>) => {
      state.transactions++;
      await run({
        insert: (table: unknown) => ({
          values: (values: unknown) => {
            state.inserts.push({ table, values });
            return {
              onConflictDoNothing: () => ({
                returning: async () => table === state.caseTable && !state.isNew ? [] : [{ id: "seed-id" }],
              }),
            };
          },
        }),
        update: (table: unknown) => ({
          set: (values: Record<string, unknown>) => ({
            where: (where: unknown) => {
              state.updates.push({ table, values, where });
              return { returning: async () => state.mayRefresh ? [{ id: "seed-id" }] : [] };
            },
          }),
        }),
        delete: (table: unknown) => ({
          where: async (where: unknown) => { state.deletes.push({ table, where }); },
        }),
      });
    },
  },
}));

import { runSeed } from "../../scripts/seed";

const originalArgv = [...process.argv];

beforeEach(() => {
  state.fixture = demoCases[0];
  state.caseTable = cases;
  state.isNew = false;
  state.mayRefresh = true;
  state.inserts = [];
  state.updates = [];
  state.deletes = [];
  state.transactions = 0;
  process.argv = [...originalArgv, "--refresh-content"];
  vi.spyOn(console, "log").mockImplementation(() => {});
});

afterEach(() => {
  process.argv = originalArgv;
  vi.restoreAllMocks();
});

describe("seed content refresh", () => {
  it("limits refresh to synthetic seed rows and retains operational decisions and entities", async () => {
    await runSeed();
    expect(state.transactions).toBe(1);
    expect(state.updates).toHaveLength(1);
    const update = state.updates[0];
    const query = new PgDialect().sqlToQuery(update.where as SQL);
    expect(query.sql).toContain('"cases"."source"');
    expect(query.sql).toContain('"cases"."is_synthetic"');
    expect(query.params).toEqual([demoCases[0].id, "seed", true]);
    expect(update.values.raw_text).toBe(demoCases[0].raw_text);
    for (const key of ["status", "outcome", "created_at", "closed_at", "urgency_score", "owner", "due_at", "field_state"]) {
      expect(update.values).not.toHaveProperty(key);
    }
    expect(state.inserts.some((entry) => entry.table === entities)).toBe(false);
    expect(state.deletes).toHaveLength(1);
    expect(state.deletes[0].table).toBe(evidenceRefs);
    const evidenceDelete = new PgDialect().sqlToQuery(state.deletes[0].where as SQL);
    expect(evidenceDelete.params).toEqual([demoCases[0].id, "tactic_profile.%"]);
    const insertedEvidence = state.inserts.find((entry) => entry.table === evidenceRefs)?.values as { excerpt: string }[];
    expect(insertedEvidence.length).toBeGreaterThan(0);
    for (const row of insertedEvidence) expect(demoCases[0].raw_text).toContain(row.excerpt);
  });

  it("does not touch child rows when the conflicting ID is not an allowed synthetic seed", async () => {
    state.mayRefresh = false;
    await runSeed();
    expect(state.deletes).toEqual([]);
    expect(state.inserts.some((entry) => entry.table === entities || entry.table === evidenceRefs)).toBe(false);
  });

  it("does not append new evidence to old text without explicit refresh", async () => {
    process.argv = [...originalArgv];
    await runSeed();
    expect(state.updates).toEqual([]);
    expect(state.deletes).toEqual([]);
    expect(state.inserts.some((entry) => entry.table === entities || entry.table === evidenceRefs)).toBe(false);
  });

  it("still initializes new rows and rejects simultaneous reset and refresh", async () => {
    state.isNew = true;
    await runSeed();
    expect(state.updates).toEqual([]);
    expect(state.inserts.some((entry) => entry.table === entities)).toBe(true);
    expect(state.inserts.some((entry) => entry.table === evidenceRefs)).toBe(true);
    process.argv.push("--reset");
    await expect(runSeed()).rejects.toThrow("Chỉ chọn một trong --reset hoặc --refresh-content.");
    expect(state.transactions).toBe(1);
  });
});
