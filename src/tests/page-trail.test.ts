import { describe, expect, it } from "vitest";
import { getPageTrail } from "@/lib/ui/page-trail";

describe("Page return navigation", () => {
  it("keeps the public homepage and blind inbox free of workspace breadcrumbs", () => {
    expect(getPageTrail("/", "anonymous")).toBeNull();
    expect(getPageTrail("/practice", "analyst")).toBeNull();
  });
  it("returns guests to the homepage and reports to their parent", () => {
    expect(getPageTrail("/login", "anonymous")?.parent?.href).toBe("/");
    expect(getPageTrail("/lookup", "anonymous")?.parent?.href).toBe("/");
    expect(getPageTrail("/lookup", "anonymous")?.current).toBe("Tra cứu dấu hiệu lừa đảo");
    expect(getPageTrail("/report/DEMO-mobile", "anonymous")?.parent?.href).toBe("/report");
  });
  it("returns signed-in users to their own workspace", () => {
    expect(getPageTrail("/lookup", "user")?.parent?.href).toBe("/me");
    expect(getPageTrail("/analyst/cases/DEMO-case", "analyst")?.parent?.href).toBe("/analyst");
    expect(getPageTrail("/analyst/intel/DEMO-post", "analyst")?.parent?.href).toBe("/analyst/intel");
    expect(getPageTrail("/analyst/security/reports", "analyst")?.parent?.href).toBe("/analyst/security");
    expect(getPageTrail("/admin", "admin")?.parent).toBeUndefined();
  });
  it("does not expose an identifier as a title or use an arbitrary return URL", () => {
    expect(getPageTrail("/report/abc_def", "user")?.current).toBe("Chi tiết báo cáo");
    expect(getPageTrail("/something-unknown", "analyst")?.parent?.href).toBe("/analyst");
    expect(getPageTrail("//evil.example", "user")?.parent?.href).toBe("/me");
  });
});
