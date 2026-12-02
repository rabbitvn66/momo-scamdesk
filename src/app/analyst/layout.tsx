import Link from "next/link";
import { redirect } from "next/navigation";
import { roleHome } from "@/lib/auth/access";
import { Menu, ShieldCheck } from "lucide-react";
import { isActiveNavigationPath } from "@/lib/ui/roleNavigation";
import { getSession } from "@/lib/auth/session";
import { countOpenSecurityAlerts } from "@/lib/db/queries/securityAlerts";
import { countNewSecurityReports } from "@/lib/db/queries/securityReports";
import { countPendingAdvisories } from "@/lib/db/queries/advisories";
import { SyntheticBanner } from "@/components/common/SyntheticBanner";
import { LogoutButton } from "@/components/common/LogoutButton";
import { getWorkNotice } from "@/lib/db/queries/drills";
import { WorkNotice } from "@/components/analyst/WorkNotice";

export default async function AnalystLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getSession();
  if (session.role !== "analyst") {
    redirect(roleHome(session.role));
  }

  const [alertsRes, reportsRes, advisoriesRes, notice] = await Promise.all([
    countOpenSecurityAlerts(),
    countNewSecurityReports(),
    countPendingAdvisories(),
    session.userId ? getWorkNotice(session.userId).catch(() => ({ assignment: null })) : Promise.resolve({ assignment: null }),
  ]);

  const navItems = [
    { href: "/analyst", label: "Trung tâm vận hành" },
    {
      href: "/analyst/intel",
      label: "Bản tin & cảnh báo",
      badge: advisoriesRes.ok && advisoriesRes.count > 0 ? advisoriesRes.count : undefined,
    },
    {
      href: "/analyst/security",
      label: "Bảo mật hệ thống",
      badge: alertsRes.ok && alertsRes.count > 0 ? alertsRes.count : undefined,
    },
    {
      href: "/analyst/security/reports",
      label: "Báo cáo sự cố",
      badge: reportsRes.ok && reportsRes.count > 0 ? reportsRes.count : undefined,
    },
    { href: "/analyst/audit", label: "Nhật ký" },
    { href: "/analyst/system", label: "Hệ thống" },
  ];

  return (
    <>
      <SyntheticBanner />
      <div className="flex flex-1 flex-col md:flex-row">
        <aside className="border-b border-line bg-surface md:w-64 md:shrink-0 md:border-b-0 md:border-r">
          <div className="flex items-center justify-between px-4 py-3 md:border-b md:border-line">
            <Link href="/analyst" className="inline-flex min-h-11 items-center gap-2 text-base font-bold text-primary">
              <ShieldCheck aria-hidden="true" className="size-5" /> ScamDesk
            </Link>
            <details className="relative md:hidden">
              <summary
                aria-label="Menu nhân viên"
                className="flex size-10 cursor-pointer list-none items-center justify-center rounded-lg text-primary hover:bg-primary-50 [&::-webkit-details-marker]:hidden"
              >
                <Menu aria-hidden="true" className="size-5" />
              </summary>
              <nav
                aria-label="Điều hướng nhân viên di động"
                className="absolute right-0 top-full z-20 mt-2 grid w-60 gap-1 rounded-xl border border-line bg-surface p-2 shadow-md"
              >
                {navItems.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    className="flex min-h-11 items-center justify-between rounded-lg px-3 text-sm font-medium text-ink-900 hover:bg-primary-50"
                  >
                    <span>{item.label}</span>
                    {item.badge !== undefined && (
                      <span className="rounded-full bg-primary-100 px-2 py-0.5 text-xs font-semibold text-primary">
                        {item.badge}
                      </span>
                    )}
                  </Link>
                ))}
                <LogoutButton redirectTo="/login" />
              </nav>
            </details>
          </div>

          <nav
            aria-label="Điều hướng nhân viên"
            className="hidden flex-col gap-1 p-3 md:flex"
          >
            {navItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="flex min-h-11 items-center justify-between rounded-xl px-3 text-sm font-medium text-ink-900 hover:bg-primary-50 hover:text-primary"
              >
                <span>{item.label}</span>
                {item.badge !== undefined && (
                  <span className="rounded-full bg-primary-100 px-2 py-0.5 text-xs font-semibold text-primary">
                    {item.badge}
                  </span>
                )}
              </Link>
            ))}
            <div className="mt-4 border-t border-line pt-3">
              <LogoutButton redirectTo="/login" className="w-full text-left rounded-lg px-3 py-2 text-sm font-medium text-ink-600 hover:bg-primary-50 hover:text-primary" />
            </div>
          </nav>
        </aside>

        <main id="main-content" className="flex-1">
          <WorkNotice initial={notice} />
          {children}
        </main>
      </div>
    </>
  );
}
