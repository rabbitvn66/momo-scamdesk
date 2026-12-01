"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { mapApiErrorToMessage } from "@/lib/client/api";
import { colorTransition, controlFocus, secondaryButton } from "@/components/ui/button-styles";

type QueueCase = {
  id: string; is_synthetic: boolean; status: string; summary: string | null;
  scenario_family: string | null; urgency_score: number | null; owner: string | null;
  due_at: string | null; linked_count: number; created_at: string; amount_vnd: number | null;
};
const statusLabels: Record<string, string> = {
  processing: "Đang xử lý", needs_confirmation: "Chờ xác nhận", ready: "Sẵn sàng",
  in_progress: "Đang điều tra", closed: "Đã đóng", degraded: "Cần nhập tay",
};
const filterBase = `mt-1 block h-12 w-full border px-3 text-sm ${colorTransition} ${controlFocus}`;
const filterClass = `${filterBase} rounded-xl border-line bg-surface text-ink-900`;
const queueColumns = [
  {
    label: "Ca / Tóm tắt",
    render: (item: QueueCase) => (
      <>
        <Link href={`/analyst/cases/${item.id}`} className={`rounded-sm font-mono font-semibold text-primary underline underline-offset-2 hover:text-primary-700 ${controlFocus}`}>
          #{item.id.slice(0, 8)}
        </Link>
        <p className="mt-1 line-clamp-2 break-words">{item.summary || "Chưa có tóm tắt"}</p>
        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-ink-600">
          <span>{item.scenario_family?.replaceAll("_", " ") || "Chưa phân loại"}</span>
          <span className="rounded-full bg-primary-100 px-2 py-1 font-semibold text-plum-900">
            {item.is_synthetic ? "Mô phỏng" : "Chưa xác định"}
          </span>
        </div>
      </>
    ),
  },
  {
    label: "Ưu tiên",
    render: (item: QueueCase) => (
      <span className="inline-flex min-h-6 items-center whitespace-nowrap rounded-full bg-warning-bg px-2 text-xs font-semibold tabular-nums text-warning">
        Ưu tiên {item.urgency_score == null ? "—" : item.urgency_score.toFixed(1)}
      </span>
    ),
  },
  {
    label: "Số tiền",
    render: (item: QueueCase) => (
      <span className="whitespace-nowrap font-semibold tabular-nums">{item.amount_vnd == null ? "—" : `${item.amount_vnd.toLocaleString("vi-VN")} ₫`}</span>
    ),
  },
  {
    label: "Trạng thái",
    render: (item: QueueCase) => (
      <span className="inline-flex min-h-6 items-center whitespace-nowrap rounded-full bg-bg px-2 text-xs font-semibold text-ink-600">
        {statusLabels[item.status] || item.status}
      </span>
    ),
  },
  { label: "Liên kết", render: (item: QueueCase) => item.linked_count },
  {
    label: "Người phụ trách / Hạn",
    render: (item: QueueCase) => (
      <>
        {item.owner || "Chưa phân công"}<br />
        <span className="text-xs text-ink-600">
          {item.due_at ? new Date(item.due_at).toLocaleDateString("vi-VN") : "Chưa có hạn"}
        </span>
      </>
    ),
  },
  { label: "Thời gian", render: (item: QueueCase) => new Date(item.created_at).toLocaleString("vi-VN") },
];

export default function AnalystQueuePage() {
  const [cases, setCases] = useState<QueueCase[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState("all");
  const [family, setFamily] = useState("all");
  const [synthetic, setSynthetic] = useState("all");
  const [sort, setSort] = useState("priority");
  useEffect(() => {
    let active = true;
    fetch("/api/cases", { cache: "no-store" }).then(async (response) => {
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(mapApiErrorToMessage(response.status, data));
      return data as { cases: QueueCase[] };
    }).then((data) => { if (active) setCases(data.cases); })
      .catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : "Không tải được hàng đợi."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);
  const families = useMemo(() => [...new Set(cases.map((item) => item.scenario_family).filter((value): value is string => Boolean(value)))].sort(), [cases]);
  const visible = useMemo(() => cases.filter((item) =>
    (status === "all" || item.status === status) &&
    (family === "all" || item.scenario_family === family) &&
    (synthetic === "all" || String(item.is_synthetic) === synthetic)
  ).sort((a, b) => sort === "newest"
    ? new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    : (b.urgency_score ?? -1) - (a.urgency_score ?? -1) || new Date(b.created_at).getTime() - new Date(a.created_at).getTime()), [cases, status, family, synthetic, sort]);
  return (
    <div className="mx-auto max-w-7xl space-y-5 px-4 py-6 md:px-6 md:py-8">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-primary">Analyst workspace</p>
          <h1 className="mt-1 text-3xl font-bold text-plum-900">Hàng đợi ca</h1>
          <p className="mt-2 text-sm text-ink-600">Ưu tiên điều tra và theo dõi các báo cáo mô phỏng.</p>
        </div>
        <Link href="/analyst/security" className={secondaryButton}>Bảo mật</Link>
        <Link href="/analyst/system" className={secondaryButton}>Hệ thống</Link>
        <Link href="/analyst/audit" className={secondaryButton}>Nhật ký kiểm toán</Link>
      </header>
      <section aria-label="Bộ lọc hàng đợi" className="grid gap-3 rounded-2xl border border-line bg-surface p-4 sm:grid-cols-2 lg:grid-cols-4">
        <label className="min-w-0 text-xs font-semibold text-ink-600">
          Trạng thái
          <select value={status} onChange={(event) => setStatus(event.target.value)} className={`${filterBase} rounded-full border-primary-100 bg-primary-50 font-semibold text-primary`}>
            <option value="all">Tất cả</option>
            {Object.entries(statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <label className="min-w-0 text-xs font-semibold text-ink-600">
          Họ kịch bản
          <select value={family} onChange={(event) => setFamily(event.target.value)} className={filterClass}>
            <option value="all">Tất cả</option>
            {families.map((value) => <option key={value} value={value}>{value.replaceAll("_", " ")}</option>)}
          </select>
        </label>
        <label className="min-w-0 text-xs font-semibold text-ink-600">
          Dữ liệu
          <select value={synthetic} onChange={(event) => setSynthetic(event.target.value)} className={filterClass}>
            <option value="all">Tất cả</option><option value="true">Mô phỏng</option><option value="false">Khác</option>
          </select>
        </label>
        <label className="min-w-0 text-xs font-semibold text-ink-600">
          Sắp xếp
          <select value={sort} onChange={(event) => setSort(event.target.value)} className={filterClass}>
            <option value="priority">Ưu tiên cao nhất</option><option value="newest">Mới nhất</option>
          </select>
        </label>
      </section>
      {loading ? (
        <p role="status" className="rounded-2xl border border-line bg-surface p-6 text-ink-600">Đang tải hàng đợi…</p>
      ) : error ? (
        <p role="alert" className="rounded-xl border-l-4 border-danger bg-danger-bg p-4 text-danger">{error}</p>
      ) : visible.length === 0 ? (
        <p className="rounded-2xl border border-line bg-surface p-6 text-ink-600">Không có ca phù hợp bộ lọc.</p>
      ) : (
        <>
          <ul className="grid gap-3 md:hidden">
            {visible.map((item) => (
              <li key={item.id} className="min-w-0 rounded-2xl border border-line bg-surface p-4 text-sm shadow-sm">
                {queueColumns[0].render(item)}
                <dl className="mt-3 grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-x-3 gap-y-2 border-t border-line pt-3">
                  {queueColumns.slice(1).map(({ label, render }) => (
                    <div className="contents" key={label}>
                      <dt className="text-ink-600">{label}</dt>
                      <dd className="min-w-0 break-words">{render(item)}</dd>
                    </div>
                  ))}
                </dl>
              </li>
            ))}
          </ul>
          <div className="hidden overflow-x-auto rounded-2xl border border-line bg-surface md:block">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line bg-primary-50 text-xs uppercase text-ink-600">
                <tr>{queueColumns.map(({ label }) => <th key={label} scope="col" className="px-2 py-3 lg:px-3">{label}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-line">
                {visible.map((item) => (
                  <tr key={item.id} className={`align-top hover:bg-bg ${colorTransition}`}>
                    {queueColumns.map(({ label, render }) => (
                      <td key={label} className="max-w-xs break-words px-2 py-3 lg:px-3">{render(item)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      {!loading && !error && (
        <div className="space-y-1 text-xs text-ink-600">
          <p>Hiển thị {visible.length} / {cases.length} ca trong 50 ca gần nhất theo API.</p>
          <p>Mức ưu tiên là thứ tự xử lý theo quy tắc, không phải xác suất lừa đảo.</p>
        </div>
      )}
    </div>
  );
}
