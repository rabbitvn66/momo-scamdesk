import { describe, expect, it } from "vitest";
import { planReporterConfirmation, type ReporterConfirmInput } from "@/lib/cases/reporter-confirm";
const parent = {status:"needs_confirmation",amount_vnd:null,transaction_time:null,field_state:{}};
const first = {id:"a",type:"account" as const,value_normalized:"DEMO-ACC-0001",needs_confirmation:true,confirmed_by:null};
const second = {...first,id:"b",value_normalized:"DEMO-ACC-0002"};
const input: ReporterConfirmInput = {action:"reporter_confirm",entities:[{id:"a",value:"DEMO-ACC-0001"},{id:"b",value:"DEMO-ACC-0002"}],new_entities:[]};
describe("reporter confirmation planning", () => {
  it("validates the whole plan before writing, rejects foreign or invalid second entity", () => {
    expect(() => planReporterConfirmation({...input,entities:[input.entities[0],{id:"b",value:"123"}]},parent,[first,second])).toThrow();
    expect(() => planReporterConfirmation({...input,entities:[input.entities[0],{id:"foreign",value:"DEMO-ACC-0002"}]},parent,[first,second])).toThrow();
    expect(() => planReporterConfirmation({...input,entities:[input.entities[0]]},parent,[first,second])).toThrow();
  });
  it("does not reconfirm a case already made ready by another actor", () => {
    expect(() => planReporterConfirmation(input,{...parent,status:"ready"},[first,second])).toThrow();
  });
  it("rejects duplicated identifiers and requires an identifier or amount", () => {
    expect(() => planReporterConfirmation({...input,entities:[input.entities[0],{id:"b",value:"DEMO-ACC-0001"}]},parent,[first,second])).toThrow();
    expect(() => planReporterConfirmation({...input,entities:[]},parent,[])).toThrow();
  });
  it("keeps provenance and manual bank metadata", () => {
    const plan = planReporterConfirmation({action:"reporter_confirm",entities:[],new_entities:[{type:"account",value:"DEMO-ACC-0001",bank:"DEMO"}],amount_vnd:0},{...parent,status:"degraded"},[]);
    expect(plan.inserts[0]).toMatchObject({bank:"DEMO",value_normalized:"DEMO-ACC-0001"});
    expect(plan.fieldState).toMatchObject({account:"reporter_confirmed",amount_vnd:"reporter_confirmed"});
  });
});
