import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { roleHome } from "@/lib/auth/access";
import { getOpsSummary } from "@/lib/db/queries/ops";
import { OpsSummaryStrip } from "@/components/analyst/OpsSummaryStrip";
import { AnalystQueue } from "@/components/analyst/AnalystQueue";
import { RoleHero } from "@/components/brand/RoleHero";
import { WorkItemsPanel } from "@/components/analyst/WorkItemsPanel";

export default async function AnalystPage() {
  const session = await getSession();
  if (session.role !== "analyst") redirect(roleHome(session.role));
  // Reuse the existing ops summary (including existing campaign aggregates), without changing its queries.
  const summary = await getOpsSummary();
  return <div className="mx-auto max-w-7xl space-y-6 px-4 py-5 md:px-6 md:py-8">
    <RoleHero eyebrow="Không gian nhân viên" title="Bàn điều tra" description="Nhìn tổng thể hàng đợi, đọc dấu hiệu và cân nhắc liên kết giữa các hồ sơ. Mọi đề xuất đều cần người xác nhận."/>
    <OpsSummaryStrip summary={summary}/>
    <WorkItemsPanel queue="investigation" />
    <AnalystQueue/>
  </div>;
}
