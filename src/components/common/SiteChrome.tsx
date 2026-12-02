"use client";

import { usePathname } from "next/navigation";
import Link from "next/link";
import { Menu, ShieldCheck } from "lucide-react";
import type { SessionData } from "@/lib/auth/session";
import { navigationForRole, isActiveNavigationPath, roleDisplayName } from "@/lib/ui/roleNavigation";
import { SyntheticBanner } from "@/components/common/SyntheticBanner";
import { LogoutButton } from "@/components/common/LogoutButton";

const focusClass = "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

/**
 * The guest header is deliberately not a tab bar. Signed-in users receive
 * only the navigation for their server-verified role.
 */
export function SiteChrome({ children, role = "anonymous" }: {
  children: React.ReactNode;
  role?: SessionData["role"];
}) {
  const pathname = usePathname();
  // The internal training inbox must not leak its reveal/context in navigation.
  if (pathname === "/practice" || pathname.startsWith("/practice/")) {
    return <main id="main-content" className="flex-1">{children}</main>;
  }

  const signedIn = role !== "anonymous";
  const items = navigationForRole(role);

  const navigation = (mobile: boolean) => (
    <nav
      aria-label={mobile ? "Điều hướng tài khoản trên điện thoại" : "Điều hướng tài khoản"}
      className={mobile
        ? "absolute right-0 top-full z-30 mt-2 grid w-72 max-w-[calc(100vw-2rem)] gap-1 rounded-2xl border border-line bg-surface p-3 shadow-lg"
        : "hidden items-center gap-1 lg:flex"}
    >
      {items.map(({ href, label }) => {
        const active = isActiveNavigationPath(pathname, href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={`flex min-h-11 items-center rounded-xl px-3 text-sm font-semibold transition-colors ${active ? "bg-primary-100 text-primary" : "text-ink-600 hover:bg-primary-50 hover:text-primary"} ${focusClass}`}
          >
            {label}
          </Link>
        );
      })}
      {mobile && signedIn && (
        <div className="mt-2 border-t border-line pt-2">
          <LogoutButton redirectTo="/login" className="inline-flex min-h-11 w-full items-center rounded-xl px-3 text-sm font-semibold text-ink-600 hover:bg-primary-50 hover:text-primary" />
        </div>
      )}
    </nav>
  );

  return (
    <>
      <SyntheticBanner />
      <header className="sticky top-0 z-30 border-b border-line bg-surface/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-5 py-3 md:px-8">
          <Link href="/" className={`inline-flex min-h-11 shrink-0 items-center gap-2 rounded-lg text-xl font-bold tracking-tight text-primary ${focusClass}`}>
            <ShieldCheck aria-hidden="true" className="size-6" />
            ScamDesk<span className="-ml-2 text-plum-900">.</span>
          </Link>
          {signedIn ? (
            <div className="flex items-center gap-2">
              <span className="hidden rounded-full bg-primary-50 px-3 py-2 text-xs font-bold text-plum-900 sm:inline-flex">{role === "anonymous" ? "" : roleDisplayName[role]}</span>
              {navigation(false)}
              <div className="hidden lg:block">
                <LogoutButton redirectTo="/login" className={`inline-flex min-h-11 items-center rounded-full border border-line px-4 text-sm font-semibold text-ink-600 hover:border-primary hover:text-primary ${focusClass}`} />
              </div>
              <details className="relative shrink-0 lg:hidden">
                <summary aria-label="Mở menu tài khoản" className={`flex size-11 cursor-pointer list-none items-center justify-center rounded-xl text-primary hover:bg-primary-50 [&::-webkit-details-marker]:hidden ${focusClass}`}>
                  <Menu aria-hidden="true" className="size-5" />
                </summary>
                {navigation(true)}
              </details>
            </div>
          ) : (
            <Link href="/login" className={`inline-flex min-h-11 items-center justify-center rounded-full bg-primary px-5 text-sm font-bold text-white transition-colors hover:bg-primary-700 ${focusClass}`}>
              Đăng nhập để bắt đầu
            </Link>
          )}
        </div>
      </header>
      <main id="main-content" className="flex-1">{children}</main>
      <footer className="border-t border-line bg-surface px-5 py-8 text-sm text-ink-600 md:px-8">
        <div className="mx-auto flex max-w-7xl flex-wrap items-start justify-between gap-5">
          <div>
            <p className="font-bold text-plum-900">ScamDesk © 2026</p>
            <p className="mt-1 max-w-xl">Bản thử nghiệm với dữ liệu giả lập. Không kết nối ngân hàng hoặc ví điện tử.</p>
          </div>
          <Link href="/security-report" className={`inline-flex min-h-11 items-center rounded text-primary underline underline-offset-4 ${focusClass}`}>Báo cáo sự cố bảo mật</Link>
        </div>
      </footer>
    </>
  );
}
