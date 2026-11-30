"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { mapApiErrorToMessage } from "@/lib/client/api";

type QueueCase = {
  id: string; is_synthetic: boolean; status: string; summary: string | null;
  scenario_family: string | null; urgency_score: number | null; owner: string | null;
  due_at: string | null; linked_count: number; created_at: string;
};
const statusLabels: Record<string, string> = {
  processing: "Đang xử lý", needs_confirmation: "Chờ xác nhận", ready: "Sẵn sàng",
  in_progress: "Đang điều tra", closed: "Đã đóng", degraded: "Cần nhập tay",
};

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
  return <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
    <header className="flex flex-wrap justify-between gap-4 items-start">
      <div><p className="text-xs font-semibold uppercase tracking-widest text-violet-700">Analyst workspace</p><h1 className="text-3xl font-bold mt-1">Hàng đợi ca</h1><p className="text-sm text-slate-600 mt-2">Ưu tiên điều tra và theo dõi các báo cáo mô phỏng.</p></div>
      <Link href="/analyst/audit" className="text-sm text-violet-700 underline">Nhật ký kiểm toán</Link>
    </header>
    <section aria-label="Bộ lọc hàng đợi" className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-white border rounded-xl p-4">
      <label className="text-xs font-medium text-slate-600">Trạng thái<select value={status} onChange={(event) => setStatus(event.target.value)} className="mt-1 block w-full border rounded-md p-2 text-sm text-slate-900"><option value="all">Tất cả</option>{Object.entries(statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      <label className="text-xs font-medium text-slate-600">Họ kịch bản<select value={family} onChange={(event) => setFamily(event.target.value)} className="mt-1 block w-full border rounded-md p-2 text-sm text-slate-900"><option value="all">Tất cả</option>{families.map((value) => <option key={value} value={value}>{value.replaceAll("_", " ")}</option>)}</select></label>
      <label className="text-xs font-medium text-slate-600">Dữ liệu<select value={synthetic} onChange={(event) => setSynthetic(event.target.value)} className="mt-1 block w-full border rounded-md p-2 text-sm text-slate-900"><option value="all">Tất cả</option><option value="true">Mô phỏng</option><option value="false">Khác</option></select></label>
      <label className="text-xs font-medium text-slate-600">Sắp xếp<select value={sort} onChange={(event) => setSort(event.target.value)} className="mt-1 block w-full border rounded-md p-2 text-sm text-slate-900"><option value="priority">Ưu tiên cao nhất</option><option value="newest">Mới nhất</option></select></label>
    </section>
    <div className="bg-white border rounded-xl overflow-x-auto">
      {loading ? <p role="status" className="p-8 text-slate-600">Đang tải hàng đợi…</p> : error ? <p role="alert" className="p-8 text-rose-700">{error}</p> : visible.length === 0 ? <p className="p-8 text-slate-600">Không có ca phù hợp bộ lọc.</p> : <table className="w-full min-w-[900px] text-sm text-left"><thead className="bg-slate-100 text-slate-600"><tr><th className="p-4">Ca / Tóm tắt</th><th className="p-4">Ưu tiên</th><th className="p-4">Trạng thái</th><th className="p-4">Liên kết</th><th className="p-4">Người phụ trách / Hạn</th><th className="p-4">Thời gian</th></tr></thead><tbody className="divide-y">{visible.map((item) => <tr key={item.id} className="hover:bg-slate-50"><td className="p-4 max-w-xs"><Link href={`/analyst/cases/${item.id}`} className="font-semibold text-violet-700 underline">#{item.id.slice(0, 8)}</Link><p className="text-slate-700 line-clamp-2 mt-1">{item.summary || "Chưa có tóm tắt"}</p><p className="text-xs text-slate-500 mt-1">{item.scenario_family?.replaceAll("_", " ") || "Chưa phân loại"} · {item.is_synthetic ? "Mô phỏng" : "Chưa xác định"}</p></td><td className="p-4 font-semibold">{item.urgency_score == null ? "—" : item.urgency_score.toFixed(1)}</td><td className="p-4">{statusLabels[item.status] || item.status}</td><td className="p-4">{item.linked_count}</td><td className="p-4">{item.owner || "Chưa phân công"}<br/><span className="text-xs text-slate-500">{item.due_at ? new Date(item.due_at).toLocaleDateString("vi-VN") : "Chưa có hạn"}</span></td><td className="p-4 text-slate-600">{new Date(item.created_at).toLocaleString("vi-VN")}</td></tr>)}</tbody></table>}
    </div>
    {!loading && !error && <p className="text-xs text-slate-500">Hiển thị {visible.length} / {cases.length} ca trong 50 ca gần nhất theo API.</p>}
  </div>;
}
