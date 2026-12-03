import { describe, expect, it } from "vitest";
import { activeWorkspaceHref, adminNav, analystNav, userNav } from "@/lib/ui/workspace-nav";
import { getPageTrail } from "@/lib/ui/page-trail";

describe("workspace navigation", () => {
  it("uses the descriptive user-facing lookup label", () => {
    expect(userNav.find(item => item.href === "/lookup")?.label).toBe("Tra cứu dấu hiệu lừa đảo");
  });
  it("groups admin drill routes under one workspace with working page trails", () => {
    expect(adminNav.map(item => item.href)).toEqual(["/admin"]);
    expect(activeWorkspaceHref("/admin/defense-lab", adminNav)).toBe("/admin");
    expect(getPageTrail("/admin/defense-lab", "admin")?.current).toBe("Phòng kiểm thử phòng vệ");
    expect(activeWorkspaceHref("/admin/results/123", adminNav)).toBe("/admin");
    expect(activeWorkspaceHref("/admin/drills/123", adminNav)).toBe("/admin");
    expect(activeWorkspaceHref("/admin/audit", adminNav)).toBe("/admin");
    expect(activeWorkspaceHref("/admin/security-drills", adminNav)).toBe("/admin");
    expect(getPageTrail("/admin/results/123", "admin")?.parent?.href).toBe("/admin/results");
  });
  it("groups security routes without selecting the investigation queue on diagnostics", () => {
    expect(analystNav.map(item => item.href)).toContain("/analyst/helpdesk");
    expect(activeWorkspaceHref("/analyst/security/reports", analystNav)).toBe("/analyst/security");
    expect(activeWorkspaceHref("/analyst/cases/123", analystNav)).toBe("/analyst");
    expect(activeWorkspaceHref("/analyst/system", analystNav)).toBeUndefined();
  });
});
