import { describe, expect, it } from "vitest";
import original from "../../data/eval/url-regression.json";
import proposal from "../../data/eval/url-regression.v2-delta.json";
import { analyzeUrl } from "@/lib/precheck/url-check";

describe("U30 URL specification review", () => {
  it("keeps v1 intact and records the WHATWG interpretation as a proposed v2 label", () => {
    const fixture = original.cases.find(item => item.id === "U30");
    expect(fixture).toBeDefined();
    const parsed = new URL(fixture!.value);
    expect(parsed.hostname).toBe("safe.example");
    expect(parsed.username).toBe("");
    expect(parsed.pathname).toBe("/@DEMO-USER.example/path");
    expect(analyzeUrl(fixture!.value)).toEqual({ host: "safe.example", signals: [] });
    expect(proposal.overrides).toEqual([{ id: "U30", expected_host: "safe.example", expected_signals: [] }]);
    expect(proposal.review_status).toBe("pending_owner_review");
    expect(fixture!.expected_host).toBe("demo-user.example");
  });
});
