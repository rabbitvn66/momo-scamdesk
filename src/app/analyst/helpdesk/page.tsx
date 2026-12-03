import { getSession } from "@/lib/auth/session";
import { roleHome } from "@/lib/auth/access";
import { redirect } from "next/navigation";
import { listHelpdeskRequests } from "@/lib/db/queries/helpdesk";
import { HelpdeskQueue } from "@/components/analyst/HelpdeskQueue";
import { WorkItemsPanel } from "@/components/analyst/WorkItemsPanel";

export const dynamic = "force-dynamic";
export default async function HelpdeskPage() {
  const session = await getSession();
  if (session.role !== "analyst") redirect(roleHome(session.role));
  let items: Awaited<ReturnType<typeof listHelpdeskRequests>> = [];
  let ready = true;
  try { items = await listHelpdeskRequests(); } catch { ready = false; }
  return <main className="mx-auto max-w-7xl space-y-5 px-4 py-6 md:px-6">
    <h1 className="text-2xl font-bold text-plum-900">Hỗ trợ CNTT</h1>
    <p className="text-sm text-ink-600">Yêu cầu hỗ trợ nội bộ; báo cáo lừa đảo của người dùng được xử lý tại Bàn điều tra.</p>
    <WorkItemsPanel queue="helpdesk" />
    <HelpdeskQueue initialItems={items} ready={ready} analystId={session.userId ?? ""} />
  </main>;
}
