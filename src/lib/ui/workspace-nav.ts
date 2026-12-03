export type WorkspaceRole = "user" | "analyst" | "admin";
export type WorkspaceItem = { href: string; label: string; badge?: number; group?: string };

export const userNav: WorkspaceItem[] = [
  { href: "/me", label: "Tổng quan" },
  { href: "/report", label: "Gửi báo cáo" },
  { href: "/precheck", label: "Kiểm tra chuyển tiền" },
  { href: "/lookup", label: "Tra cứu dấu hiệu lừa đảo" },
  { href: "/alerts", label: "Cảnh báo" },
];

export const analystNav: WorkspaceItem[] = [
  { href: "/analyst", label: "Bàn điều tra" },
  { href: "/analyst/intel", label: "Bản tin và cảnh báo" },
  { href: "/analyst/security", label: "An ninh hệ thống" },
  { href: "/analyst/helpdesk", label: "Hỗ trợ CNTT" },
  { href: "/analyst/audit", label: "Nhật ký hoạt động" },
];

export const adminNav: WorkspaceItem[] = [
  { href: "/admin", label: "Diễn tập an ninh" },
];

export function activeWorkspaceHref(pathname: string, items: WorkspaceItem[]): string | undefined {
  const path = pathname.replace(/\/+$/, "") || "/";
  return [...items].sort((a, b) => b.href.length - a.href.length).find(({ href }) => {
    if (path === href) return true;
    if (href === "/analyst") return path.startsWith("/analyst/cases/");
    if (href === "/admin") return path.startsWith("/admin/");
    if (href === "/me") return false;
    return path.startsWith(href + "/");
  })?.href;
}
