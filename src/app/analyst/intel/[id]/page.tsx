import { getSession } from "@/lib/auth/session";
import { roleHome } from "@/lib/auth/access";
import { redirect } from "next/navigation";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getAdvisoryById } from "@/lib/db/queries/advisories";
import { AdvisoryEditorClient } from "@/components/analyst/AdvisoryEditorClient";
import { secondaryButton } from "@/components/ui/button-styles";

export const dynamic = "force-dynamic";

export default async function AnalystIntelDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await getSession();
  if (session.role !== "analyst") redirect(roleHome(session.role));
  const { id } = await params;
  const res = await getAdvisoryById(id);
  if (!res.ok || !res.item) {
    notFound();
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 md:px-6 md:py-8">
      <header className="mb-6 flex items-center justify-between gap-3">
        <h1 className="text-xl font-bold text-plum-900">Biên soạn cảnh báo</h1>
        <Link href="/analyst/intel" className={secondaryButton}>
          Quay lại bản tin và cảnh báo
        </Link>
      </header>
      <AdvisoryEditorClient initialItem={res.item} />
    </div>
  );
}
