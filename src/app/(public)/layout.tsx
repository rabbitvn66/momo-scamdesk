import Link from "next/link";
import { Menu } from "lucide-react";
import { getSession } from "@/lib/auth/session";
import { SyntheticBanner } from "@/components/common/SyntheticBanner";
import { LogoutButton } from "@/components/common/LogoutButton";

const publicLinks = [
  { href: "/report", label: "Báo cáo lừa đảo" },
  { href: "/precheck", label: "Kiểm tra trước khi chuyển" },
  { href: "/alerts", label: "Cảnh báo lừa đảo" },
  { href: "/lookup", label: "Tra cứu" },
  { href: "/security-report", label: "Báo cáo sự cố bảo mật" },
];

export default async function PublicLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getSession();
  const isUser = session.role === "user";

  return (
    <>
      <SyntheticBanner />
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-2 md:px-6">
          <div className="flex items-center gap-3">
            <Link href="/" className="text-lg font-bold tracking-tight text-primary">
              ScamDesk
            </Link>
          </div>

          <nav aria-label="Điều hướng người dùng" className="hidden items-center gap-1 lg:flex">
            {publicLinks.map(({ href, label }) => (
              <Link
                key={href}
                href={href}
                className="flex min-h-11 items-center whitespace-nowrap rounded-lg px-2.5 text-sm font-medium text-ink-600 hover:bg-primary-50 hover:text-primary"
              >
                {label}
              </Link>
            ))}
          </nav>

          <div className="hidden items-center gap-2 lg:flex">
            {isUser ? (
              <>
                <Link
                  href="/me"
                  className="flex min-h-11 items-center rounded-lg px-3 text-sm font-semibold text-primary hover:bg-primary-50"
                >
                  Tài khoản của tôi
                </Link>
                <LogoutButton redirectTo="/login" />
              </>
            ) : (
              <Link
                href="/login"
                className="flex min-h-11 items-center rounded-lg px-3 text-sm font-semibold text-primary hover:bg-primary-50"
              >
                Đăng nhập
              </Link>
            )}
            <Link
              href="/analyst/login"
              className="text-xs font-medium text-ink-600 underline underline-offset-2 hover:text-primary"
            >
              Dành cho nhân viên →
            </Link>
          </div>

          <details className="relative shrink-0 lg:hidden">
            <summary
              aria-label="Menu điều hướng"
              className="flex size-11 cursor-pointer list-none items-center justify-center rounded-lg text-primary hover:bg-primary-50 [&::-webkit-details-marker]:hidden"
            >
              <Menu aria-hidden="true" className="size-5" />
            </summary>
            <nav
              aria-label="Menu di động"
              className="absolute right-0 top-full z-20 mt-2 grid w-64 gap-1 rounded-xl border border-line bg-surface p-2 shadow-md"
            >
              {publicLinks.map(({ href, label }) => (
                <Link
                  key={href}
                  href={href}
                  className="flex min-h-11 items-center rounded-lg px-3 text-sm font-medium text-ink-600 hover:bg-primary-50 hover:text-primary"
                >
                  {label}
                </Link>
              ))}
              <hr className="my-1 border-line" />
              {isUser ? (
                <>
                  <Link
                    href="/me"
                    className="flex min-h-11 items-center rounded-lg px-3 text-sm font-semibold text-primary hover:bg-primary-50"
                  >
                    Tài khoản của tôi
                  </Link>
                  <LogoutButton redirectTo="/login" />
                </>
              ) : (
                <Link
                  href="/login"
                  className="flex min-h-11 items-center rounded-lg px-3 text-sm font-semibold text-primary hover:bg-primary-50"
                >
                  Đăng nhập
                </Link>
              )}
              <Link
                href="/analyst/login"
                className="flex min-h-11 items-center rounded-lg px-3 text-xs font-medium text-ink-600 hover:bg-primary-50"
              >
                Dành cho nhân viên →
              </Link>
            </nav>
          </details>
        </div>
      </header>
      <main id="main-content" className="flex-1">
        {children}
      </main>
      <footer className="border-t border-line bg-surface px-4 py-5 text-center text-[13px] leading-5 text-ink-600 md:px-6">
        ScamDesk © 2026. Dữ liệu 100% synthetic.
      </footer>
    </>
  );
}
