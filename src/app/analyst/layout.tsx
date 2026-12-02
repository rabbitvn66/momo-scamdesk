import { redirect } from "next/navigation";
import { roleHome } from "@/lib/auth/access";
import { getSession } from "@/lib/auth/session";
import { countOpenSecurityAlerts } from "@/lib/db/queries/securityAlerts";
import { countNewSecurityReports } from "@/lib/db/queries/securityReports";
import { countPendingAdvisories } from "@/lib/db/queries/advisories";
import { WorkspaceShell } from "@/components/common/WorkspaceShell";
import { analystNav } from "@/lib/ui/workspace-nav";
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

  const securityCount = (alertsRes.ok ? alertsRes.count : 0) + (reportsRes.ok ? reportsRes.count : 0);
  const navItems = analystNav.map((item) => {
    const count = item.href === "/analyst/security"
      ? securityCount
      : item.href === "/analyst/intel" && advisoriesRes.ok ? advisoriesRes.count : 0;
    return { ...item, badge: count > 0 ? count : undefined };
  });

  return <WorkspaceShell role="analyst" items={navItems}><WorkNotice initial={notice} />{children}</WorkspaceShell>;
}
