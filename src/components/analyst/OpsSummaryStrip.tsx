"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";
import type { OpsSummary } from "@/lib/db/queries/ops";
import { displayLabel } from "@/lib/analyst/labels";
import { caseReference } from "@/lib/analyst/references";

function formatTimeHHmm(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "--:--";
  return new Intl.DateTimeFormat("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(d);
}

function KpiCard({
  label,
  value,
  sub,
}: {
  label: string;
  value: string;
  sub?: string;
}) {
  return (
    <div className="rounded-xl border border-line bg-surface p-3.5 shadow-sm">
      <div className="text-xs font-medium text-ink-600">{label}</div>
      <div className="mt-1 break-words text-xl font-bold text-plum-900">{value}</div>
      {sub && <div className="mt-0.5 text-[11px] text-ink-600">{sub}</div>}
    </div>
  );
}

export function OpsSummaryStrip({ summary }: { summary: OpsSummary }) {
  const router = useRouter();
  const updatedTime = formatTimeHHmm(summary.generatedAt);

  const series = summary.dailySeries14d.ok ? summary.dailySeries14d.value ?? [] : null;
  const maxCount = series ? Math.max(1, ...series.map((s) => s.count)) : 1;

  return (
    <section className="mb-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-bold text-plum-900">Trung tâm vận hành</h2>
        <div className="flex items-center gap-3 text-xs text-ink-600">
          <span>Cập nhật lúc {updatedTime}</span>
          <button
            type="button"
            onClick={() => router.refresh()}
            className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface px-2.5 py-1 text-xs font-medium text-ink-900 hover:bg-primary-50"
          >
            <RefreshCw aria-hidden="true" className="size-3.5" />
            Làm mới
          </button>
        </div>
      </div>

      <p className="text-xs leading-5 text-ink-600">
        Báo cáo lừa đảo hoặc giao dịch đáng ngờ được tiếp nhận tại bàn điều tra.
        Sự cố do người dùng báo và cảnh báo tự động được chuyển tới khu vực an ninh hệ thống.
        Các bản tin công khai chỉ được hiển thị sau khi chuyên viên biên soạn và duyệt.
        {" "}<Link href="/analyst/security/reports" className="font-semibold text-primary underline">Xem báo cáo sự cố bảo mật</Link>.
      </p>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
        <KpiCard
          label="Ca chờ xử lý"
          value={
            summary.pendingCases.ok && summary.pendingCases.value !== null
              ? String(summary.pendingCases.value)
              : "Không khả dụng"
          }
        />
        <KpiCard
          label="Ca mới (24h)"
          value={
            summary.newCases24h.ok && summary.newCases24h.value !== null
              ? String(summary.newCases24h.value)
              : "Không khả dụng"
          }
        />
        <KpiCard
          label="Ca khẩn"
          value={
            summary.urgentCases.ok && summary.urgentCases.value !== null
              ? String(summary.urgentCases.value)
              : "Không khả dụng"
          }
        />
        <KpiCard
          label="Liên kết chờ duyệt"
          value={
            summary.suspectedLinks.ok && summary.suspectedLinks.value !== null
              ? String(summary.suspectedLinks.value)
              : "Không khả dụng"
          }
        />
        <KpiCard
          label="Chỉ báo tra cứu"
          value={
            summary.confirmedIndicators.ok && summary.confirmedIndicators.value !== null
              ? String(summary.confirmedIndicators.value)
              : "Không khả dụng"
          }
        />
        <KpiCard
          label="Cảnh báo bảo mật"
          value={
            summary.openSecurityAlerts.ok && summary.openSecurityAlerts.value
              ? String(summary.openSecurityAlerts.value.total)
              : "Không khả dụng"
          }
          sub={
            summary.openSecurityAlerts.ok && summary.openSecurityAlerts.value
              ? `${summary.openSecurityAlerts.value.high} mức cao`
              : undefined
          }
        />
        <KpiCard
          label="Báo cáo sự cố mới"
          value={
            summary.newSecurityReports.ok && summary.newSecurityReports.value !== null
              ? String(summary.newSecurityReports.value)
              : "Không khả dụng"
          }
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-line bg-surface p-4">
          <div className="flex items-center justify-between text-xs text-ink-600">
            <span className="font-semibold text-plum-900">Số ca theo ngày (14 ngày)</span>
            <span>Cập nhật lúc {updatedTime}</span>
          </div>
          {!series ? (
            <p className="mt-3 text-xs text-ink-600">Không khả dụng</p>
          ) : (
            <div className="mt-3 flex h-24 items-end gap-1" aria-label="Biểu đồ ca 14 ngày">
              {series.map((pt) => {
                const heightPct = Math.round((pt.count / maxCount) * 100);
                return (
                  <div
                    key={pt.date}
                    title={`${pt.date}: ${pt.count} ca`}
                    className="flex h-full flex-1 flex-col items-center justify-end gap-1"
                  >
                    <div
                      className="w-full rounded-t bg-primary/80"
                      style={{ height: `${pt.count === 0 ? 0 : Math.max(4, heightPct)}%` }}
                    />
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-line bg-surface p-4">
          <div className="flex items-center justify-between text-xs text-ink-600">
            <span className="font-semibold text-plum-900">Cụm hồ sơ đã xác nhận (30 ngày)</span>
            <span>Cập nhật lúc {updatedTime}</span>
          </div>
          <p className="mt-1 text-[11px] text-ink-600">
            Hiển thị tối đa 5 cụm từ tối đa 500 liên kết đã xác nhận gần nhất; cùng họ thủ đoạn không đồng nghĩa cùng chiến dịch.
          </p>
          {!summary.clusters.ok || !summary.clusters.value ? (
            <p className="mt-3 text-xs text-ink-600">Không khả dụng</p>
          ) : summary.clusters.value.length === 0 ? (
            <p className="mt-3 text-xs text-ink-600">Chưa có cụm hồ sơ nào được xác nhận.</p>
          ) : (
            <ul className="mt-2 divide-y divide-line text-xs">
              {summary.clusters.value.map((cl) => (
                <li
                  key={cl.representative_case_id}
                  className="flex flex-wrap items-center justify-between gap-2 py-3"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <svg viewBox="0 0 88 44" aria-hidden="true" className="h-11 w-[88px] shrink-0 rounded-lg bg-primary-50">
                      <ellipse cx="44" cy="22" rx="37" ry="16" fill="none" stroke="var(--brand-500)" strokeDasharray="3 4"/>
                      {Array.from({length: Math.min(7,cl.size)},(_,index) => {
                        const angle = index * 2 * Math.PI / Math.min(7,cl.size);
                        return <circle key={index} cx={44 + 25*Math.cos(angle)} cy={22 + 11*Math.sin(angle)} r="3.3" fill="var(--brand-600)"/>;
                      })}
                    </svg>
                    <div><span className="font-semibold text-ink-900">{displayLabel(cl.scenario_family)}</span>{" "}
                    <span className="text-ink-600">
                      ({cl.size} hồ sơ ·{" "}
                      {cl.shared_indicators_count !== null
                        ? `${cl.shared_indicators_count} định danh dùng chung`
                        : "định danh dùng chung: không khả dụng"}
                      )
                    </span></div>
                  </div>
                  <div className="flex flex-col items-start gap-2">
                    <Link
                      href={`/analyst/cases/${cl.representative_case_id}`}
                      className="font-medium text-primary underline underline-offset-2"
                    >
                      Mở hồ sơ mới nhất
                    </Link>
                    <p className="text-[11px] text-ink-600">
                      Mới nhất theo ngày tạo, không phải mặc định nguy hiểm nhất.
                    </p>
                    <div className="w-full text-xs">
                      <p className="mb-1 text-ink-600">Hồ sơ trong cụm có liên kết đã xác nhận:</p>
                      <div className="flex flex-wrap gap-x-4 gap-y-2">
                        {cl.case_ids.map((id) => (
                          <Link key={id} href={`/analyst/cases/${id}`} className="text-primary underline underline-offset-2">
                            {caseReference(id)}
                          </Link>
                        ))}
                      </div>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
