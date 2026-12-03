import { roleHome, type AccessRole } from "@/lib/auth/access";

type TrailItem = { href: string; label: string };
export type PageTrail = { home: TrailItem; current: string; parent?: TrailItem };

const labels: Record<string, string> = {
  "/": "Trang chủ",
  "/login": "Đăng nhập",
  "/me": "Tổng quan",
  "/report": "Gửi báo cáo",
  "/precheck": "Kiểm tra chuyển tiền",
  "/lookup": "Tra cứu dấu hiệu lừa đảo",
  "/alerts": "Cảnh báo",
  "/security-report": "Báo cáo sự cố bảo mật",
  "/analyst": "Bàn điều tra",
  "/analyst/intel": "Bản tin và cảnh báo",
  "/analyst/security": "An ninh hệ thống",
  "/analyst/security/reports": "Báo cáo sự cố",
  "/analyst/helpdesk": "Hỗ trợ CNTT",
  "/analyst/audit": "Nhật ký hoạt động",
  "/analyst/system": "Hệ thống",
  "/admin": "Diễn tập an ninh",
  "/admin/security-drills": "Đợt diễn tập nhân viên",
  "/admin/drills": "Quản lý diễn tập",
  "/admin/results": "Kết quả",
  "/admin/audit": "Nhật ký diễn tập",
  "/admin/defense-lab": "Phòng kiểm thử phòng vệ",
};

/** Deterministic internal links, not browser history or arbitrary user input. */
export function getPageTrail(pathname: string, role: AccessRole): PageTrail | null {
  const path = pathname.replace(/\/+$/, "") || "/";
  if (path === "/" || path === "/practice" || path.startsWith("/practice/")) return null;
  const homePath = role === "anonymous" || path === "/login" ? "/" : roleHome(role);
  const home = { href: homePath, label: labels[homePath] };
  let current = Object.hasOwn(labels, path) ? labels[path] : "Trang hiện tại";
  let parent = home;
  if (path.startsWith("/report/")) {
    current = "Chi tiết báo cáo";
    if (role === "anonymous" || role === "user") parent = { href: "/report", label: labels["/report"] };
  } else if (path.startsWith("/analyst/cases/")) {
    current = "Chi tiết hồ sơ";
  } else if (path.startsWith("/analyst/intel/")) {
    current = "Biên soạn cảnh báo";
    if (role === "analyst") parent = { href: "/analyst/intel", label: labels["/analyst/intel"] };
  } else if (role === "admin" && path.startsWith("/admin/drills/")) {
    current = "Chi tiết đợt diễn tập";
    parent = { href: "/admin/drills", label: labels["/admin/drills"] };
  } else if (role === "admin" && path.startsWith("/admin/results/")) {
    current = "Chi tiết kết quả";
    parent = { href: "/admin/results", label: labels["/admin/results"] };
  } else if (path === "/analyst/security/reports" && role === "analyst") {
    parent = { href: "/analyst/security", label: labels["/analyst/security"] };
  }
  return { home, current, ...(path !== homePath ? { parent } : {}) };
}
