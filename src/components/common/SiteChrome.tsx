"use client";

import { usePathname } from "next/navigation";
import Link from "next/link";
import { Menu } from "lucide-react";
import type { SessionData } from "@/lib/auth/session";
import { SyntheticBanner } from "@/components/common/SyntheticBanner";
import { LogoutButton } from "@/components/common/LogoutButton";

const publicLinks = [
  { href: "/report", label: "Báo cáo" },
  { href: "/precheck", label: "Mô phỏng chuyển tiền" },
  { href: "/alerts", label: "Cảnh báo lừa đảo" },
];
const roleLinks = {
  user: { href: "/me", label: "Tài khoản của tôi" },
  analyst: { href: "/analyst", label: "Không gian xử lý" },
  admin: { href: "/admin", label: "Quản trị" },
  anonymous: { href: "/login", label: "Đăng nhập" },
};
const focusClass = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

export function SiteChrome({ children, role = "anonymous" }: {
  children: React.ReactNode;
  role?: SessionData["role"];
}) {
  const pathname = usePathname();
  // Không đưa nhãn, banner hoặc menu tiết lộ tình huống vào DOM của hộp thư.
  if (pathname === "/practice" || pathname.startsWith("/practice/")) {
    return <main id="main-content" className="flex-1">{children}</main>;
  }
  const links = [...publicLinks, roleLinks[role]];
  const navigation = (mobile: boolean) => (
    <nav aria-label={mobile ? "Menu di động" : "Điều hướng chính"}
      className={mobile ? "absolute right-0 top-full z-20 mt-2 grid w-64 max-w-[calc(100vw-2rem)] gap-1 rounded-xl border border-line bg-surface p-2 shadow-md" : "hidden items-center gap-1 lg:flex"}>
      {links.map(({ href, label }) => (
        <Link key={href} href={href} aria-current={pathname === href ? "page" : undefined}
          className={`flex min-h-11 items-center rounded-lg px-3 text-sm font-semibold text-ink-600 hover:bg-primary-50 hover:text-primary ${focusClass}`}>
          {label}
        </Link>
      ))}
      {role !== "anonymous" && <LogoutButton redirectTo="/login" />}
    </nav>
  );
  return (
    <>
      <SyntheticBanner />
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-5 py-3 md:px-8">
          <Link href="/" className={`rounded text-xl font-bold tracking-tight text-primary ${focusClass}`}>ScamDesk<span className="text-plum-900">.</span></Link>
          {navigation(false)}
          <details className="relative shrink-0 lg:hidden">
            <summary aria-label="Menu điều hướng" className={`flex size-11 cursor-pointer list-none items-center justify-center rounded-lg text-primary hover:bg-primary-50 [&::-webkit-details-marker]:hidden ${focusClass}`}>
              <Menu aria-hidden="true" className="size-5" />
            </summary>
            {navigation(true)}
          </details>
        </div>
      </header>
      <main id="main-content" className="flex-1">{children}</main>
      <footer className="border-t border-line bg-surface px-5 py-8 text-sm text-ink-600 md:px-8">
        <div className="mx-auto flex max-w-7xl flex-wrap items-start justify-between gap-5">
          <div><p className="font-bold text-plum-900">ScamDesk © 2026</p><p className="mt-1 max-w-xl">Bản thử nghiệm với dữ liệu giả lập. Không kết nối ngân hàng hoặc ví điện tử.</p></div>
          <Link href="/security-report" className={`inline-flex min-h-11 items-center rounded text-primary underline underline-offset-4 ${focusClass}`}>Báo cáo sự cố bảo mật</Link>
        </div>
      </footer>
    </>
  );
}
