import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { POST as publish } from "@/app/api/advisories/[id]/publish/route";
import { PATCH as edit } from "@/app/api/advisories/[id]/route";
import { POST as archive } from "@/app/api/advisories/[id]/archive/route";
import { POST as reject } from "@/app/api/advisories/[id]/reject/route";
import news from "../../data/seed/advisories.news.json";
const mocks = vi.hoisted(() => ({ get: vi.fn(), update: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({ requireAnalyst: async () => ({ role: "analyst", userId: "analyst-test" }) }));
vi.mock("@/lib/db/queries/advisories", () => ({ getAdvisoryById: mocks.get, updateAdvisory: mocks.update }));
const id = "00000000-0000-4000-8000-000000000001";
const updated_at = new Date("2026-12-03T00:00:00Z");
const source = news[0];
const content = {
  hook: "Cần kiểm tra nguồn tin trước khi quyết định.", story: source.summary_vi,
  levers: source.levers, how_they_manipulate: source.how_they_manipulate, warning_signs: source.warning_signs,
  stop_moment: source.stop_moment, safe_script: source.safe_script, if_happened: source.if_happened,
  reassurance: "Hãy bình tĩnh kiểm chứng qua kênh chính thức.", is_composite: false,
};
const row = { id, status: "draft", origin: "news", audience: "public", category: source.category,
  scenario_family: source.scenario_family, title: source.title_vi, content,
  sources: [{name:source.source_name,url:source.source_url,published_at:source.source_published_at}],
  updated_at, review_note: null };
const ctx = { params: Promise.resolve({ id }) };
const version = updated_at.toISOString();
const body = { expected_updated_at: version, confirm_no_identifiers: true, review_note: "Đã đối chiếu nguồn và nội dung." };
function req(method: "POST" | "PATCH", data: unknown) {
  return new NextRequest("http://localhost/api/advisories/" + id, { method, headers: {"content-type":"application/json"}, body:JSON.stringify(data) });
}
beforeEach(() => {
  mocks.get.mockReset().mockResolvedValue({ok:true,item:row});
  mocks.update.mockReset().mockImplementation(async (_id, changes) => ({ok:true,item:{...row,...changes}}));
});
describe("advisory routes with mocked storage", () => {
  it("publishes a verified saved draft through the audited update", async () => {
    const res = await publish(req("POST", body), ctx);
    expect(res.status).toBe(200);
    expect(mocks.update).toHaveBeenCalledWith(id, expect.objectContaining({status:"published"}), row, {action:"advisory_published",analystId:"analyst-test"});
  });
  it("rejects missing confirmation and stale browser versions", async () => {
    expect((await publish(req("POST",{...body,confirm_no_identifiers:false}),ctx)).status).toBe(400);
    expect((await publish(req("POST",{...body,expected_updated_at:"2026-12-02T00:00:00Z"}),ctx)).status).toBe(400);
    expect(mocks.update).not.toHaveBeenCalled();
  });
  it("blocks unverified news and unsafe titles", async () => {
    mocks.get.mockResolvedValueOnce({ok:true,item:{...row,sources:[{name:"Unknown",url:"https://unverified.example",published_at:"2026-12-03"}]}});
    expect((await publish(req("POST",body),ctx)).status).toBe(400);
    mocks.get.mockResolvedValueOnce({ok:true,item:{...row,title:"DEMO-ACC-9999"}});
    expect((await publish(req("POST",body),ctx)).status).toBe(400);
    expect(mocks.update).not.toHaveBeenCalled();
  });
  it("returns a real error if database or audit fails, or another version wins", async () => {
    mocks.update.mockResolvedValueOnce({ok:false,item:null});
    expect((await publish(req("POST",body),ctx)).status).toBe(503);
    mocks.update.mockResolvedValueOnce({ok:true,item:null});
    expect((await publish(req("POST",body),ctx)).status).toBe(400);
  });
  it("blocks publication when the reviewed aggregate is no longer eligible", async () => {
    mocks.get.mockResolvedValue({ok:true,item:{...row,origin:"system_cases",content:{...content,is_composite:true},evidence:{total:3,confirmed_count:2}}});
    mocks.update.mockResolvedValueOnce({ok:true,item:null,reason:"threshold"});
    expect((await publish(req("POST",body),ctx)).status).toBe(400);
  });
  it("does not let an edit reclassify sourced evidence or overwrite a stale draft", async () => {
    expect((await edit(req("PATCH",{expected_updated_at:version,scenario_family:"fake_receipt"}),ctx)).status).toBe(400);
    expect((await edit(req("PATCH",{expected_updated_at:"2026-12-02T00:00:00Z",title:"Bản tin đã sửa"}),ctx)).status).toBe(400);
    expect(mocks.update).not.toHaveBeenCalled();
    expect((await edit(req("PATCH",{expected_updated_at:version,title:"Bản tin đã sửa",content}),ctx)).status).toBe(200);
    expect(mocks.update).toHaveBeenCalledWith(id,expect.objectContaining({status:"draft"}),row,expect.objectContaining({action:"advisory_edited"}));
  });
  it("requires the correct state and revision to reject or archive", async () => {
    expect((await archive(req("POST",{expected_updated_at:version}),ctx)).status).toBe(400);
    expect((await reject(req("POST",{expected_updated_at:version,reason:"Thiếu dữ liệu nguồn để xác minh."}),ctx)).status).toBe(200);
    const published = {...row,status:"published"};
    mocks.get.mockResolvedValue({ok:true,item:published});
    expect((await reject(req("POST",{expected_updated_at:version,reason:"Thiếu dữ liệu nguồn để xác minh."}),ctx)).status).toBe(400);
    expect((await archive(req("POST",{expected_updated_at:version}),ctx)).status).toBe(200);
    expect(mocks.update).toHaveBeenLastCalledWith(id,{status:"archived"},published,expect.objectContaining({action:"advisory_archived"}));
  });
});
