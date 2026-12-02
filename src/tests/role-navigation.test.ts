import { describe, expect, it } from "vitest";
import { isActiveNavigationPath, navigationForRole, roleDisplayName } from "@/lib/ui/roleNavigation";

describe("Role-aware navigation", () => {
  it("does not expose any workspace tabs before login", () => {
    expect(navigationForRole("anonymous")).toEqual([]);
  });

  it("shows only the end-user tabs after a user login", () => {
    expect(navigationForRole("user").map((item) => item.href)).toEqual([
      "/me", "/report", "/precheck", "/lookup", "/alerts",
    ]);
    expect(navigationForRole("user").some((item) => item.href.startsWith("/analyst") || item.href.startsWith("/admin"))).toBe(false);
  });

  it("keeps analyst and admin workspaces separate", () => {
    expect(navigationForRole("analyst")).toEqual([{ href: "/analyst", label: "Không gian xử lý" }]);
    expect(navigationForRole("admin")).toEqual([{ href: "/admin", label: "Quản trị" }]);
    expect(roleDisplayName.analyst).toBe("Chuyên viên");
    expect(roleDisplayName.admin).toBe("Quản trị viên");
  });

  it("highlights a tab for its sub-pages but not for unrelated paths", () => {
    expect(isActiveNavigationPath("/report/abc", "/report")).toBe(true);
    expect(isActiveNavigationPath("/reporting", "/report")).toBe(false);
    expect(isActiveNavigationPath("/me", "/me")).toBe(true);
    expect(isActiveNavigationPath("/login", "/me")).toBe(false);
  });
});
