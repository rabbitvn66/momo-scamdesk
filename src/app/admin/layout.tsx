import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { roleHome } from "@/lib/auth/access";
import { WorkspaceShell } from "@/components/common/WorkspaceShell";
import { adminNav } from "@/lib/ui/workspace-nav";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (session.role !== "admin") redirect(roleHome(session.role));
  return (
    <WorkspaceShell role="admin" items={adminNav}>
      <div className="mx-auto max-w-6xl space-y-6 px-4 py-5 md:px-6 md:py-8">{children}</div>
    </WorkspaceShell>
  );
}
