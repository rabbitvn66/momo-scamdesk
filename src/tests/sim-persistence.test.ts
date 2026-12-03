import { beforeEach, describe, expect, it, vi } from "vitest";
import { cases, entities, simCampaigns, simVariants } from "@/lib/db/schema";
import { saveSimVariants } from "@/lib/db/queries/sim";
import { generateVariantsFromScenario, SCENARIOS } from "@/lib/sim/variants";

const state = vi.hoisted(() => ({ transaction: vi.fn(), existing: false, lineage: [] as unknown[], source: "sim", writes: [] as {table:unknown;value:unknown}[] }));
vi.mock("@/lib/db/client", () => ({db:{transaction:state.transaction}}));
const variant = generateVariantsFromScenario(SCENARIOS[0].id)[0];
const lineage = {id:variant.id,case_id:variant.case_id,campaign_id:variant.campaign_id,variant_type:variant.variant_type,seed:variant.seed,generator_version:variant.generator_version};

beforeEach(() => {
  state.existing = false; state.lineage = [lineage]; state.source = "sim"; state.writes = [];
  state.transaction.mockReset().mockImplementation(async (fn:(tx:unknown)=>Promise<unknown>)=>{
    const staged:typeof state.writes = [];
    const tx = {
      insert:(table:unknown)=>({values:(value:unknown)=>{
        if(table===cases) return {onConflictDoNothing:()=>({returning:async()=>{
          if(state.existing) return [];
          staged.push({table,value}); return [{id:variant.case_id}];
        }})};
        if(table===simCampaigns) return {onConflictDoUpdate:async()=>{}};
        staged.push({table,value}); return Promise.resolve();
      }}),
      select:()=>({from:(table:unknown)=>({where:()=>table===cases
        ? {for:async()=>[{source:state.source,is_synthetic:true}]}
        : Promise.resolve(state.lineage)})}),
    };
    const result=await fn(tx);
    state.writes.push(...staged); return result;
  });
});
describe("simulator transaction persistence (mocked SQL)",()=>{
  it("inserts a new case and its entities and lineage together",async()=>{
    expect(await saveSimVariants([variant])).toEqual({inserted:1,unchanged:0});
    expect(state.writes.filter(w=>w.table===cases)).toHaveLength(1);
    expect(state.writes.filter(w=>w.table===entities)).toHaveLength(variant.entities.length);
    expect(state.writes.filter(w=>w.table===simVariants)).toHaveLength(1);
  });
  it("skips every child write on replay, even with changed regenerated identifier values",async()=>{
    state.existing=true;
    const regenerated={...variant,entities:variant.entities.map(entity=>({...entity,value_normalized:entity.value_normalized+"-NEW"}))};
    expect(await saveSimVariants([regenerated])).toEqual({inserted:0,unchanged:1});
    expect(state.writes).toEqual([]);
  });
  it("fails closed for foreign case collision or inconsistent lineage",async()=>{
    state.existing=true;
    state.source="reporter";
    await expect(saveSimVariants([variant])).rejects.toThrow("collision");
    state.source="sim"; state.lineage=[];
    await expect(saveSimVariants([variant])).rejects.toThrow("lineage");
    state.lineage=[{...lineage,seed:999}];
    await expect(saveSimVariants([variant])).rejects.toThrow("mismatch");
    expect(state.writes).toEqual([]);
  });
});
