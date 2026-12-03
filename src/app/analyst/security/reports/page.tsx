import { getSession } from "@/lib/auth/session";
import { roleHome } from "@/lib/auth/access";
import { redirect } from "next/navigation";
import { listSecurityReports } from "@/lib/db/queries/securityReports";
import { SecurityReportsClient } from "@/components/analyst/SecurityReportsClient";

export const dynamic = "force-dynamic";

export default async function AnalystSecurityReportsPage() {
  const session = await getSession();
  if (session.role !== "analyst") redirect(roleHome(session.role));
  const res = await listSecurityReports();

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 md:px-6 md:py-8">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-plum-900">
            Sự cố được chuyên viên ghi nhận
          </h1>
          <p className="mt-1 text-sm text-ink-600">
            Nguồn ghi nhận thủ công, phân biệt với cảnh báo do các cơ chế bảo vệ tự phát hiện.
          </p>
        </div>

      </header>

      <SecurityReportsClient initialItems={res.items} dbReady={res.ok} />
    </div>
  );
}
