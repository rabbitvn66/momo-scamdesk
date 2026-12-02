import { getSession } from "@/lib/auth/session";
import { roleHome } from "@/lib/auth/access";
import { redirect } from "next/navigation";
import { listAdvisories } from "@/lib/db/queries/advisories";
import { AdvisoryStudioListClient } from "@/components/analyst/AdvisoryStudioListClient";

export const dynamic = "force-dynamic";

export default async function AnalystIntelPage() {
  const session = await getSession();
  if (session.role !== "analyst") redirect(roleHome(session.role));
  const res = await listAdvisories({ limit: 100 });

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 md:px-6 md:py-8">
      <header className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-plum-900">
          Advisory Studio — Bản tin &amp; cảnh báo
        </h1>
        <p className="mt-1 text-sm text-ink-600">
          Biên soạn, kiểm tra an toàn và xuất bản cảnh báo từ tín hiệu hệ thống hoặc nguồn tin tổng
          hợp.
        </p>
      </header>

      <AdvisoryStudioListClient initialItems={res.items} dbReady={res.ok} />
    </div>
  );
}
