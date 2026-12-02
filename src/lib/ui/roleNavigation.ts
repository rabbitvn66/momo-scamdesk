import type { AccessRole } from "@/lib/auth/access";

export type NavigationItem = Readonly<{ href: string; label: string }>;

/**
 * Tabs are part of the signed-in workspace, never the public marketing header.
 * This controls visibility only; middleware, page guards and API guards enforce access.
 */
export function navigationForRole(role: AccessRole): readonly NavigationItem[] {
  switch (role) {
    case "user":
      return [
        { href: "/me", label: "Tổng quan" },
        { href: "/report", label: "Gửi báo cáo" },
        { href: "/precheck", label: "Kiểm tra chuyển tiền" },
        { href: "/lookup", label: "Tra cứu" },
        { href: "/alerts", label: "Cảnh báo" },
      ];
    case "analyst":
      return [{ href: "/analyst", label: "Không gian xử lý" }];
    case "admin":
      return [{ href: "/admin", label: "Quản trị" }];
    case "anonymous":
      return [];
  }
}

export const roleDisplayName: Record<Exclude<AccessRole, "anonymous">, string> = {
  user: "Người dùng",
  analyst: "Chuyên viên",
  admin: "Quản trị viên",
};

/** Match nested pages without highlighting unrelated routes. */
export function isActiveNavigationPath(pathname: string, href: string): boolean {
  return pathname === href || (href !== "/" && pathname.startsWith(href + "/"));
}
