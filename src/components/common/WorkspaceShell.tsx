"use client";

import { usePathname } from "next/navigation";
import Link from "next/link";
import { useRef } from "react";
import { Menu, ArrowRight, LayoutDashboard, FileText, Search, ShieldCheck, Bell, ListChecks, Activity, History, Settings } from "lucide-react";
import { MoriLogo } from "@/components/brand/MoriLogo";
import { SyntheticBanner } from "@/components/common/SyntheticBanner";
import { LogoutButton } from "@/components/common/LogoutButton";
import { PageTrail } from "@/components/common/PageTrail";

export type WorkspaceRole = "user" | "analyst" | "admin";
export type WorkspaceItem = { href: string; label: string; badge?: number; group?: string };
const roleLabels: Record<WorkspaceRole, string> = { user: "Người dùng", analyst: "Nhân viên", admin: "Quản trị viên" };
const roleDescriptions: Record<WorkspaceRole,string> = {
  user: "Ghi nhận và kiểm tra dấu hiệu",
  analyst: "Tiếp nhận, điều tra và xác nhận",
  admin: "Điều phối chương trình diễn tập",
};
export const userNav: WorkspaceItem[] = [
  { href: "/me", label: "Tổng quan" }, { href: "/report", label: "Gửi báo cáo" },
  { href: "/precheck", label: "Kiểm tra chuyển tiền" }, { href: "/lookup", label: "Tra cứu" }, { href: "/alerts", label: "Cảnh báo" },
];
export const analystNav: WorkspaceItem[] = [
  { href: "/analyst", label: "Bàn điều tra" }, { href: "/analyst/intel", label: "Bản tin và cảnh báo" },
  { href: "/analyst/security", label: "Bảo mật hệ thống" }, { href: "/analyst/security/reports", label: "Báo cáo sự cố" },
  { href: "/analyst/audit", label: "Nhật ký" }, { href: "/analyst/system", label: "Hệ thống" },
];
export const adminNav: WorkspaceItem[] = [
  { href: "/admin", label: "Tổng quan diễn tập", group: "Chương trình nội bộ" },
  { href: "/admin#kich-hoat", label: "Kích hoạt diễn tập", group: "Chương trình nội bộ" },
  { href: "/admin#ket-qua", label: "Kết quả và nhật ký", group: "Chương trình nội bộ" },
];
const icons: Record<string, typeof LayoutDashboard> = {
  "/me": LayoutDashboard, "/report": FileText, "/precheck": ShieldCheck, "/lookup": Search, "/alerts": Bell,
  "/analyst": Search, "/analyst/intel": Bell, "/analyst/security": ShieldCheck, "/analyst/security/reports": FileText, "/analyst/audit": History, "/analyst/system": Activity, "/admin": ListChecks, "/admin#kich-hoat": Activity, "/admin#ket-qua": History,
};
const homes: Record<WorkspaceRole, string> = { user: "/me", analyst: "/analyst", admin: "/admin" };

export function WorkspaceShell({ role, items, children }: { role: WorkspaceRole; items: WorkspaceItem[]; children: React.ReactNode }) {
  const pathname = usePathname();
  const details = useRef<HTMLDetailsElement>(null);
  const active = [...items].sort((a,b) => b.href.length-a.href.length).find(({href}) => pathname===href || pathname.startsWith(href+"/"))?.href;
  function nav(mobile: boolean) {
    return <nav aria-label={mobile ? "Điều hướng không gian di động" : "Điều hướng không gian"} className="grid gap-1.5">
      {items.map(({href,label,badge,group},index) => {
        const Icon = icons[href] ?? Settings;
        return <div key={href} className="min-w-0">
        {group && (index === 0 || items[index-1].group !== group) && <p className="mb-2 mt-4 px-3 text-xs font-semibold text-ink-600 first:mt-0">{group}</p>}
        <Link href={href} aria-current={active === href ? "page" : undefined}
          onClick={() => { if (details.current) details.current.open = false; }}
          className={`flex min-h-11 items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${active === href ? "bg-primary-100 text-plum-900 font-bold" : "text-ink-600 hover:bg-primary-50 hover:text-primary"}`}>
          <Icon aria-hidden="true" className="size-5 shrink-0"/><span className="min-w-0 flex-1">{label}</span>
          {badge !== undefined && <span className="rounded-full bg-primary-100 px-2 py-0.5 text-xs font-bold text-plum-900">{badge}</span>}
          {active===href && <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-primary"/>}
        </Link></div>;
      })}
      <div className="mt-4 border-t border-line pt-4"><LogoutButton redirectTo="/login" className="flex min-h-11 w-full items-center rounded-xl px-3 text-left text-sm font-semibold text-ink-600 hover:bg-primary-50 hover:text-primary"/></div>
    </nav>;
  }
  return <>
    <SyntheticBanner />
    <div className="flex min-w-0 flex-1 flex-col md:flex-row">
      <aside className="min-w-0 border-b border-line bg-surface md:w-60 md:shrink-0 md:border-b-0 md:border-r lg:w-64">
        <div className="flex items-center justify-between gap-3 px-4 py-3 md:flex-col md:items-start md:gap-4 md:p-6">
          <Link href={homes[role]} aria-label="Mori – không gian của bạn" className="rounded-lg text-[30px] leading-none text-primary"><MoriLogo /></Link>
          <div className="min-w-0 md:w-full md:rounded-xl md:border md:border-primary-100 md:bg-primary-50 md:p-4">
            <p className="text-xs font-bold text-plum-900 sm:text-sm">{roleLabels[role]}</p>
            <p className="mt-1 hidden text-xs leading-5 text-ink-600 md:block">{roleDescriptions[role]}</p>
          </div>
          <details ref={details} className="relative md:hidden">
            <summary aria-label="Mở menu tài khoản" className="flex size-11 cursor-pointer list-none items-center justify-center rounded-lg text-primary hover:bg-primary-50 [&::-webkit-details-marker]:hidden"><Menu aria-hidden="true" className="size-5"/></summary>
            <div className="absolute right-0 top-full z-30 mt-2 w-64 max-w-[calc(100vw-2rem)] rounded-2xl border border-line bg-surface p-3 shadow-lg">{nav(true)}</div>
          </details>
        </div>
        <div className="hidden px-3 pb-6 md:block">
          <div className="mb-3 flex items-center gap-2 border-y border-line px-3 py-3 text-xs font-semibold text-ink-600">{role === "user" ? "Công cụ cá nhân" : role === "analyst" ? "Nghiệp vụ xử lý" : "Quản lý chương trình"} <ArrowRight aria-hidden="true" className="ml-auto size-3"/></div>
          {nav(false)}
          <p className="mt-8 px-3 text-xs text-ink-600">MoMo Hackathon · Dữ liệu giả lập</p>
        </div>
      </aside>
      <main id="main-content" className="min-w-0 flex-1 bg-bg"><PageTrail pathname={pathname} role={role}/>{children}</main>
    </div>
  </>;
}
