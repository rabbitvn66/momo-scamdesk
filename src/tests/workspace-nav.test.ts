import { describe, expect, it } from "vitest";
import { activeWorkspaceHref, adminNav, analystNav, userNav } from "@/lib/ui/workspace-nav";
import { getPageTrail } from "@/lib/ui/page-trail";

describe("workspace navigation", () => {
  it("uses the descriptive user-facing lookup label", () => {
    expect(userNav.find(item => item.href === "/lookup")?.label).toBe("Tra cứu dấu hiệu lừa đảo");
  });
  it("uses distinct admin routes and marks the containing module active", () => {
    expect(adminNav.map(item => item.href)).toEqual(["/admin", "/admin/drills", "/admin/results", "/admin/audit", "/admin/defense-lab"]);
    expect(activeWorkspaceHref("/admin/defense-lab", adminNav)).toBe("/admin/defense-lab");
    expect(getPageTrail("/admin/defense-lab", "admin")?.current).toBe("Phòng kiểm thử phòng vệ");
    expect(activeWorkspaceHref("/admin/results/123", adminNav)).toBe("/admin/results");
    expect(activeWorkspaceHref("/admin/drills/123", adminNav)).toBe("/admin/drills");
    expect(activeWorkspaceHref("/admin/audit", adminNav)).toBe("/admin/audit");
    expect(activeWorkspaceHref("/admin/unknown", adminNav)).toBeUndefined();
    expect(getPageTrail("/admin/results/123", "admin")?.parent?.href).toBe("/admin/results");
  });
  it("groups security routes without selecting the investigation queue on diagnostics", () => {
    expect(analystNav).toHaveLength(4);
    expect(activeWorkspaceHref("/analyst/security/reports", analystNav)).toBe("/analyst/security");
    expect(activeWorkspaceHref("/analyst/cases/123", analystNav)).toBe("/analyst");
    expect(activeWorkspaceHref("/analyst/system", analystNav)).toBeUndefined();
  });
});
