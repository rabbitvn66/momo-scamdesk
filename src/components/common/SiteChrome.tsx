"use client";

import { usePathname } from "next/navigation";
import Link from "next/link";
import { Menu } from "lucide-react";
import type { SessionData } from "@/lib/auth/session";
import { SyntheticBanner } from "@/components/common/SyntheticBanner";
import { WorkspaceShell, userNav, analystNav, adminNav } from "@/components/common/WorkspaceShell";
import { MoriLogo } from "@/components/brand/MoriLogo";

const publicLinks = [
  { href: "/report", label: "Báo cáo" },
  { href: "/precheck", label: "Mô phỏng chuyển tiền" },
  { href: "/alerts", label: "Cảnh báo" },
  { href: "/login", label: "Đăng nhập" },
];
const signedNav = { user: userNav, analyst: analystNav, admin: adminNav };

export function SiteChrome({ children, role = "anonymous" }: { children: React.ReactNode; role?: SessionData["role"] }) {
  const pathname = usePathname();
  // Do not render the product chrome or reveal labels in the blind work inbox.
  if (pathname === "/practice" || pathname.startsWith("/practice/")) return <main id="main-content" className="flex-1">{children}</main>;
  // The shared entry point deliberately contains no workspace role names.
  if (pathname === "/login") return <><SyntheticBanner/><main id="main-content" className="flex-1">{children}</main></>;
  if (role !== "anonymous") return <WorkspaceShell role={role} items={signedNav[role]}>{children}</WorkspaceShell>;

  const navigation = (mobile: boolean) => <nav aria-label={mobile ? "Menu công khai di động" : "Menu công khai"}
    className={mobile ? "absolute right-0 top-full z-30 mt-2 grid w-64 max-w-[calc(100vw-2rem)] gap-1 rounded-2xl border border-line bg-surface p-2 shadow-lg" : "hidden items-center gap-1 lg:flex"}>
    {publicLinks.map(({href,label}) => <Link key={href} href={href} aria-current={pathname===href?"page":undefined}
      className={`flex min-h-11 items-center rounded-full px-4 text-sm font-semibold transition-colors ${href==="/login"?"bg-primary text-white hover:bg-primary-700": "text-ink-600 hover:bg-primary-50 hover:text-primary"}`}>{label}</Link>)}
  </nav>;
  return <>
    <SyntheticBanner />
    <header className="border-b border-line bg-surface">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-5 py-3 md:px-8">
        <div className="flex min-w-0 items-center gap-4"><Link href="/" className="rounded-lg text-[30px] leading-none text-primary"><MoriLogo/></Link><span className="hidden rounded-full bg-primary-100 px-3 py-1.5 text-xs font-medium text-plum-900 sm:inline-flex">MoMo Hackathon</span></div>
        {navigation(false)}
        <details className="relative shrink-0 lg:hidden"><summary aria-label="Menu điều hướng" className="flex size-11 cursor-pointer list-none items-center justify-center rounded-xl text-primary hover:bg-primary-50 [&::-webkit-details-marker]:hidden"><Menu aria-hidden="true" className="size-5"/></summary>{navigation(true)}</details>
      </div>
    </header>
    <main id="main-content" className="flex-1">{children}</main>
    <footer className="border-t border-line bg-surface px-5 py-8 text-sm text-ink-600 md:px-8">
      <div className="mx-auto flex max-w-7xl flex-wrap items-start justify-between gap-5">
        <div><MoriLogo className="text-2xl text-primary"/><p className="mt-3 max-w-xl">© 2026 · Bản thử nghiệm với dữ liệu giả lập. Không kết nối ngân hàng hoặc ví điện tử.</p></div>
        <Link href="/security-report" className="inline-flex min-h-11 items-center rounded text-primary underline underline-offset-4">Báo cáo sự cố bảo mật</Link>
      </div>
    </footer>
  </>;
}
