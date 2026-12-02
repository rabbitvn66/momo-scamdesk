import { describe, expect, it } from "vitest";
import { acceptFeedUpdate, markFeedUnavailable, PublicFeedItemSchema, PublicFeedResponseSchema, reconcileFeed, toPublicFeedItem, type FeedState } from "@/lib/advisories/public-feed";
const content = {
  hook: "Kiểm chứng trước khi giao dịch.", story: "Tình huống tổng hợp giúp người dùng nhận biết nguy cơ.",
  levers: ["urgency"], how_they_manipulate: "Tạo áp lực thời gian để bỏ qua bước xác minh.",
  warning_signs: ["Yêu cầu chuyển tiền gấp", "Không có kênh đối chiếu"], stop_moment: "Trước khi thực hiện yêu cầu.",
  safe_script: ["Tôi sẽ xác minh lại."], if_happened: "Dừng giao dịch và lưu tài liệu liên quan.",
  reassurance: "Hãy bình tĩnh kiểm tra thông tin.", is_composite: true,
};
function item(title:string) {
  return PublicFeedItemSchema.parse({title,category:"fraud",scenario_family:null,origin:"system_cases",content,evidence:null,sources:null,published_at:"2026-12-03T00:00:00Z"});
}
const a = item("A"), b = item("B"), c = item("C");
const state = (items = [a]): FeedState => ({items,pending:null,unavailable:false});
describe("live feed reconciliation", () => {
  it("never restores a withdrawn pending article", () => {
    const pending = reconcileFeed(state(),[a,b]);
    expect(pending.pending).toEqual([a,b]);
    const withdrawn = reconcileFeed(pending,[a]);
    expect(withdrawn.pending).toBeNull();
    expect(acceptFeedUpdate(withdrawn).items).toEqual([a]);
  });
  it("removes displayed withdrawals immediately, new articles wait for acknowledgement", () => {
    const next = reconcileFeed(state([a,b]),[b,c]);
    expect(next.items).toEqual([b]);
    expect(next.pending).toEqual([b,c]);
    expect(acceptFeedUpdate(next).items).toEqual([b,c]);
  });
  it("clears visible and pending articles on a valid empty response", () => {
    expect(reconcileFeed(reconcileFeed(state(),[a,b]),[])).toEqual(state([]));
  });
  it("keeps the last visible content but discards stale pending after a failed poll", () => {
    const failed = markFeedUnavailable(reconcileFeed(state(),[a,b]));
    expect(failed).toEqual({items:[a],pending:null,unavailable:true});
    expect(acceptFeedUpdate(failed)).toEqual(failed);
  });
  it("removes a withdrawal even if another stored article was withheld", () => {
    expect(reconcileFeed(state([a,b]),[b],true)).toEqual({items:[b],pending:null,unavailable:false,incomplete:true});
  });
  it("rejects malformed content and strips internal properties", () => {
    expect(PublicFeedResponseSchema.safeParse({items:[{...a,content:{hook:"missing"}}]}).success).toBe(false);
    const parsed = toPublicFeedItem({...a,published_at:new Date(a.published_at),content:{...content,internal_id:"secret"},evidence:{total:3,window_days:7,case_ids:["secret"]}});
    expect(parsed).not.toBeNull();
    expect(JSON.stringify(parsed)).not.toContain("secret");
  });
});
