import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { roleHome } from "@/lib/auth/access";
import { WorkspaceShell } from "@/components/common/WorkspaceShell";
import { adminNav } from "@/lib/ui/workspace-nav";
import Link from "next/link";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (session.role !== "admin") redirect(roleHome(session.role));
  return (
    <WorkspaceShell role="admin" items={adminNav}>
      <div className="mx-auto max-w-6xl space-y-6 px-4 py-5 md:px-6 md:py-8">
        <nav aria-label="Diễn tập an ninh" className="flex flex-wrap gap-2 text-sm">
          {[["/admin", "Tổng quan"], ["/admin/security-drills", "Đợt diễn tập"], ["/admin/drills", "Tình huống"], ["/admin/defense-lab", "Kiểm thử kỹ thuật"], ["/admin/results", "Kết quả"], ["/admin/audit", "Lịch sử"]].map(([href, label]) =>
            <Link key={href} href={href} className="rounded-lg border border-line px-3 py-2 hover:bg-primary-50">{label}</Link>) }
        </nav>
        {children}
      </div>
    </WorkspaceShell>
  );
}
