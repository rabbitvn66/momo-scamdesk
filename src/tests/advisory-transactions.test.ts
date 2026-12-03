import { beforeEach, describe, expect, it, vi } from "vitest";
import { advisories, cases, auditEvents } from "@/lib/db/schema";
import { updateAdvisory } from "@/lib/db/queries/advisories";
const state = vi.hoisted(() => ({
  selects: [] as unknown[][], writes: [] as { table: unknown; value: unknown }[],
  locks: [] as {table: unknown; mode: string}[], auditFails: false, transaction: vi.fn(),
}));
vi.mock("@/lib/db/client", () => ({ db:{transaction:state.transaction} }));
const now = new Date("2026-12-03T00:00:00Z");
const row = {id:"advisory",status:"draft" as const,audience:"public",origin:"system_cases",category:"fraud",scenario_family:"fake_receipt",updated_at:now,evidence:{total:3,confirmed_count:2}};
const observed = {status:row.status,updated_at:now};
const event = {action:"advisory_published",analystId:"analyst-test"};
beforeEach(() => {
  state.selects = [[row],[{outcome:"confirmed_scam"},{outcome:"confirmed_scam"},{outcome:null}]];
  state.writes = []; state.locks = []; state.auditFails = false;
  state.transaction.mockReset().mockImplementation(async (fn: (tx: unknown) => Promise<unknown>) => {
    const staged: typeof state.writes = [];
    const tx = {
      select: () => ({from: (table: unknown) => ({where: () => {
        const selected = state.selects.shift() ?? [];
        const lock = (mode: string) => {state.locks.push({table,mode});return Promise.resolve(selected);};
        return {for:lock,orderBy:()=>({for:lock})};
      }})}),
      update: (table: unknown) => ({set: (value: object) => ({where: () => ({returning: async () => {
        staged.push({table,value});return [{...row,...value}];
      }})})}),
      insert: (table: unknown) => ({values: async (value: object) => {
        if (table === auditEvents && state.auditFails) throw new Error("audit failure");
        staged.push({table,value});
      }}),
    };
    const result = await fn(tx);
    state.writes.push(...staged);
    return result;
  });
});
describe("advisory transaction boundary (mocked SQL)", () => {
  it("checks current eligibility under locks, then writes publication and audit together", async () => {
    const result = await updateAdvisory(row.id,{status:"published"},observed,event);
    expect(result.ok).toBe(true);
    expect(result.item?.status).toBe("published");
    expect(state.locks).toEqual([{table:advisories,mode:"update"},{table:cases,mode:"share"}]);
    expect(state.writes.map(w=>w.table)).toEqual([advisories,auditEvents]);
    expect(state.writes[1].value).toMatchObject({detail:{publication_eligibility:{total:3,confirmed_count:2}}});
  });
  it("does not publish from stale counts", async () => {
    state.selects[1] = [{outcome:"confirmed_scam"},{outcome:null},{outcome:null}];
    expect(await updateAdvisory(row.id,{status:"published"},observed,event)).toEqual({ok:true,item:null,reason:"threshold"});
    expect(state.writes).toHaveLength(0);
  });
  it("rejects a stale observed revision", async () => {
    state.selects[0] = [{...row,updated_at:new Date(now.getTime()+1)}];
    expect(await updateAdvisory(row.id,{status:"published"},observed,event)).toEqual({ok:true,item:null});
    expect(state.writes).toHaveLength(0);
  });
  it("does not report success when audit insertion fails", async () => {
    state.auditFails = true;
    expect(await updateAdvisory(row.id,{status:"published"},observed,event)).toEqual({ok:false,item:null});
    expect(state.writes).toHaveLength(0);
  });
});
