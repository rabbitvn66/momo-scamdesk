import { describe, expect, it } from "vitest";
import { queueCaseHref, queueReturnHref } from "@/lib/analyst/queue-navigation";
describe("queue return navigation", () => {
  it("preserves filters and the effective clamped page", () => {
    const path = queueCaseHref("case-id", "q=HS-1234&owner=Chuy%C3%AAn+vi%C3%AAn&source=seed&sort=amount&page=9&status=closed", 2);
    const detail = new URL(path,"https://mori.example");
    expect(detail.pathname).toBe("/analyst/cases/case-id");
    const back = new URL(queueReturnHref(detail.searchParams.get("queue")),"https://mori.example");
    expect(back.pathname).toBe("/analyst");
    expect(Object.fromEntries(back.searchParams)).toEqual({q:"HS-1234",status:"closed",source:"seed",owner:"Chuyên viên",sort:"amount",page:"2"});
  });
  it("does not accept an external return URL or unexpected parameters", () => {
    expect(queueReturnHref("https://evil.example")).toBe("/analyst");
    expect(queueReturnHref("next=https://evil.example&source=sim")).toBe("/analyst?source=sim");
  });
});
