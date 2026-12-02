"use client";

import { usePathname } from "next/navigation";
import Link from "next/link";
import type { SessionData } from "@/lib/auth/session";
import { SyntheticBanner } from "@/components/common/SyntheticBanner";
import { WorkspaceShell, userNav, analystNav, adminNav } from "@/components/common/WorkspaceShell";
import { MoriLogo } from "@/components/brand/MoriLogo";
import { PageTrail } from "@/components/common/PageTrail";

const signedNav = { user: userNav, analyst: analystNav, admin: adminNav };

export function SiteChrome({ children, role = "anonymous" }: { children: React.ReactNode; role?: SessionData["role"] }) {
  const pathname = usePathname();
  // Do not render the product chrome or reveal labels in the blind work inbox.
  if (pathname === "/practice" || pathname.startsWith("/practice/")) return <main id="main-content" className="flex-1">{children}</main>;
  // The shared entry point deliberately contains no workspace role names.
  if (pathname === "/login") return <><SyntheticBanner/><main id="main-content" className="flex-1"><PageTrail pathname={pathname} role="anonymous"/>{children}</main></>;
  if (role !== "anonymous") return <WorkspaceShell role={role} items={signedNav[role]}>{children}</WorkspaceShell>;

  return <>
    <SyntheticBanner />
    <header className={`border-b border-line bg-surface ${pathname === "/" ? "sticky top-0 z-30" : ""}`}>
      <div className="mx-auto flex max-w-7xl items-center justify-start gap-4 px-5 py-3 md:gap-6 md:px-8">
        <Link href="/" className="inline-flex min-h-11 shrink-0 items-center rounded-lg text-[30px] leading-none text-primary" aria-label="Mori – trang chủ"><MoriLogo/></Link>
        <nav aria-label="Menu công khai" className="flex shrink-0 items-center">
          <Link href="/login" className="inline-flex min-h-11 items-center rounded-full bg-primary px-4 text-sm font-semibold text-white transition-colors hover:bg-primary-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">Đăng nhập</Link>
        </nav>
      </div>
    </header>
    <main id="main-content" className="flex-1"><PageTrail pathname={pathname} role={role}/>{children}</main>
    <footer className="border-t border-line bg-surface px-5 py-8 text-sm text-ink-600 md:px-8">
      <div className="mx-auto flex max-w-7xl flex-wrap items-start justify-between gap-5">
        <div><MoriLogo className="text-2xl text-primary"/><p className="mt-3 max-w-xl">© 2026 · Bản thử nghiệm với dữ liệu giả lập. Không kết nối ngân hàng hoặc ví điện tử.</p></div>
        <p className="text-xs leading-6 text-ink-600">Dữ liệu giả lập</p>
      </div>
    </footer>
  </>;
}
