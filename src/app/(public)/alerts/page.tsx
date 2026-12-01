import { ShieldAlert } from "lucide-react";
import { getPublicAlertsAggregate } from "@/lib/db/queries/alerts";
import { listPublicFeedAdvisories } from "@/lib/db/queries/advisories";
import { AdvisoryContentSchema } from "@/lib/advisories/content";
import type { AdvisoryCardItem } from "@/components/alerts/AdvisoryCard";
import { LiveAlertsFeedClient } from "@/components/alerts/LiveAlertsFeedClient";

export const revalidate = 60;

export default async function AlertsPage() {
  const [aggRes, feedRes] = await Promise.all([
    getPublicAlertsAggregate(),
    listPublicFeedAdvisories({ limit: 20 }),
  ]);

  const initialItems: AdvisoryCardItem[] = [];
  if (feedRes.ok) {
    for (const row of feedRes.items) {
      const parsed = AdvisoryContentSchema.safeParse(row.content);
      if (!parsed.success) continue;
      initialItems.push({
        title: row.title,
        category: row.category,
        origin: row.origin,
        content: parsed.data,
        evidence:
          row.evidence && typeof row.evidence === "object"
            ? (row.evidence as { total?: number; window_days?: number })
            : null,
        sources: Array.isArray(row.sources)
          ? (row.sources as Array<{ name: string; url: string; published_at?: string }>)
          : null,
        published_at: row.published_at ? row.published_at.toISOString() : null,
      });
    }
  }

  const pulse = aggRes.ok ? aggRes.data : null;

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-6 md:px-6 md:py-10">
      <header className="rounded-2xl border border-primary-100 bg-primary-50 p-5 md:p-6">
        <div className="flex items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-surface text-primary shadow-sm">
            <ShieldAlert aria-hidden="true" className="size-5" />
          </span>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-plum-900 md:text-3xl">
              Cảnh báo thủ đoạn lừa đảo
            </h1>
            <p className="mt-1.5 text-sm leading-6 text-ink-600">
              Bảng tin cảnh báo do đội vận hành biên soạn và duyệt từ tín hiệu hệ thống cùng tin
              tức tổng hợp. Không công khai thông tin cá nhân hay định danh vụ việc.
            </p>
          </div>
        </div>

        <ul className="mt-4 grid gap-2 rounded-xl border border-primary-100 bg-surface p-3.5 text-xs leading-5 text-ink-600 md:grid-cols-3">
          <li>• Dữ liệu trong bản demo là synthetic.</li>
          <li>
            • Số liệu chỉ đếm các ca được chuyên viên xác nhận trong hệ thống, không phản ánh quy
            mô lừa đảo thực tế.
          </li>
          <li>• Chưa thấy cảnh báo không đồng nghĩa an toàn.</li>
        </ul>
      </header>

      <section className="rounded-2xl border border-line bg-surface p-4 md:p-5">
        <h2 className="text-sm font-bold text-plum-900">Nhịp đập hệ thống</h2>
        {!pulse ? (
          <p className="mt-1 text-xs text-ink-600">Tạm thời không khả dụng</p>
        ) : (
          <div className="mt-2 grid gap-3 sm:grid-cols-3">
            {(
              [
                ["police_impersonation", "Giả danh cơ quan chức năng"],
                ["investment_or_job", "Đầu tư & việc làm trực tuyến"],
                ["fake_receipt", "Giả mạo biên lai chuyển khoản"],
              ] as const
            ).map(([fam, label]) => {
              const count = pulse.families[fam]?.confirmedCount ?? 0;
              return (
                <div key={fam} className="rounded-xl bg-bg p-3 text-xs">
                  <div className="font-medium text-ink-900">{label}</div>
                  <div className="mt-1 font-bold text-primary">
                    {count > 0 && count < 3 ? "Ít hơn 3 ca" : `${count} ca xác nhận`}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <LiveAlertsFeedClient initialItems={initialItems} />
    </div>
  );
}
