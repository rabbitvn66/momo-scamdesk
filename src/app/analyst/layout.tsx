import { redirect } from "next/navigation";
import { roleHome } from "@/lib/auth/access";
import { getSession } from "@/lib/auth/session";
import { countOpenSecurityAlerts } from "@/lib/db/queries/securityAlerts";
import { countNewSecurityReports } from "@/lib/db/queries/securityReports";
import { countPendingAdvisories } from "@/lib/db/queries/advisories";
import { WorkspaceShell } from "@/components/common/WorkspaceShell";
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
    { href: "/analyst", label: "Bàn điều tra", group: "Hồ sơ" },
    {
      href: "/analyst/intel",
      label: "Bản tin và cảnh báo",
      group: "Cảnh báo và bảo mật",
      badge: advisoriesRes.ok && advisoriesRes.count > 0 ? advisoriesRes.count : undefined,
    },
    {
      href: "/analyst/security",
      label: "Bảo mật hệ thống",
      group: "Cảnh báo và bảo mật",
      badge: alertsRes.ok && alertsRes.count > 0 ? alertsRes.count : undefined,
    },
    {
      href: "/analyst/security/reports",
      label: "Báo cáo sự cố",
      group: "Cảnh báo và bảo mật",
      badge: reportsRes.ok && reportsRes.count > 0 ? reportsRes.count : undefined,
    },
    { href: "/analyst/audit", label: "Nhật ký", group: "Vận hành" },
    { href: "/analyst/system", label: "Hệ thống", group: "Vận hành" },
  ];

  return <WorkspaceShell role="analyst" items={navItems}><WorkNotice initial={notice} />{children}</WorkspaceShell>;
}
