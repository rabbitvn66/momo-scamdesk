import { getSession } from "@/lib/auth/session";
import { roleHome } from "@/lib/auth/access";
import { redirect } from "next/navigation";
import { getSecurityAlertById, listSecurityAlerts } from "@/lib/db/queries/securityAlerts";
import { SecurityAlertsClient } from "@/components/analyst/SecurityAlertsClient";
import { z } from "zod";
import { WorkItemsPanel } from "@/components/analyst/WorkItemsPanel";

export const dynamic = "force-dynamic";

export default async function AnalystSecurityPage({ searchParams }: { searchParams: Promise<{ alert?: string }> }) {
  const session = await getSession();
  if (session.role !== "analyst") redirect(roleHome(session.role));
  const requestedId = (await searchParams).alert;
  const res = await listSecurityAlerts();
  const linked = requestedId && z.string().uuid().safeParse(requestedId).success
    ? await getSecurityAlertById(requestedId) : null;
  const linkedItem = linked?.ok ? linked.item : null;
  const items = linkedItem && !res.items.some(item => item.id === linkedItem.id)
    ? [linkedItem, ...res.items] : res.items;

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 md:px-6 md:py-8">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-plum-900">
              Hàng đợi bảo mật hệ thống
            </h1>
            <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-900">
              Luật minh họa (illustrative)
            </span>
          </div>
          <p className="mt-1 text-sm text-ink-600">
            Cảnh báo từ xác thực, phân quyền, giới hạn tần suất, tải tệp và kiểm tra đầu vào đang chạy.
            Đây là dấu hiệu nghi vấn cần chuyên viên xem xét; các yêu cầu vượt chính sách được từ chối tại API.
          </p>
        </div>

      </header>

      <div className="mb-5"><WorkItemsPanel queue="security" /></div>
      <SecurityAlertsClient initialItems={items} dbReady={res.ok} selectedAlertId={linkedItem?.id} />
    </div>
  );
}
