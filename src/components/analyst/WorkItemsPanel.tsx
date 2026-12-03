"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { WorkItem, WorkQueue } from "@/lib/sim/mixed-drill-schema";

export function WorkItemsPanel({ queue }: { queue: WorkQueue }) {
  const [items, setItems] = useState<WorkItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const refresh = useCallback(async () => {
    const response = await fetch(`/api/analyst/work-items?queue=${queue}`, { cache: "no-store" });
    if (!response.ok) throw new Error("Không tải được công việc. Hãy thử lại.");
    const data: { items: WorkItem[] } = await response.json();
    setItems(data.items);
  }, [queue]);
  useEffect(() => {
    let active = true;
    void refresh().catch(() => { if (active) setMessage("Không tải được công việc. Hãy thử lại."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [refresh]);
  async function advance(id: string, action: "claim" | "resolve", decision?: "needs_review" | "cleared") {
    setBusyId(id); setMessage("");
    try {
      const response = await fetch("/api/analyst/work-items", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, action, ...(decision ? { decision } : {}) }) });
      if (!response.ok) throw new Error("Công việc đã thay đổi hoặc bạn không có quyền xử lý. Hãy tải lại.");
      await refresh();
    } catch (error) { setMessage(error instanceof Error ? error.message : "Không kết nối được. Hãy thử lại."); }
    finally { setBusyId(null); }
  }
  return <section className="space-y-3 rounded-2xl border border-line bg-surface p-4" aria-label="Công việc cần xử lý">
    <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-semibold text-plum-900">Công việc cần xử lý ({items.length})</h2>
      <button type="button" onClick={() => void refresh().then(() => setMessage("")).catch(error => setMessage(error instanceof Error ? error.message : "Không thể tải lại."))} className="rounded border border-line px-3 py-2 text-sm">Tải lại</button></div>
    {loading ? <p>Đang tải công việc…</p> : items.length === 0 ? <p className="text-sm text-ink-600">Chưa có công việc đang chờ.</p> : null}
    {message && <p role="alert" className="text-rose-700">{message}</p>}
    <ul className="space-y-3">{items.map(item => <li key={item.id} className="rounded-xl border border-line p-3">
      <p className="font-semibold">CV-{item.id.slice(-8).toUpperCase()} · {item.status === "queued" ? "Chờ tiếp nhận" : "Đang xử lý"}</p>
      <p className="text-sm text-ink-600">{item.priority ? `Ưu tiên: ${item.priority === "high" ? "Cao" : item.priority === "medium" ? "Trung bình" : "Thấp"} · ` : ""}Phụ trách: {item.assignee ? item.can_resolve ? "Bạn" : "Đã có người tiếp nhận" : "Chưa phân công"}{item.synthetic_label && <> · <span className="font-semibold text-amber-900">{item.synthetic_label}</span></>}</p>
      <p className="mt-1 whitespace-pre-wrap">{item.summary}</p>
      {item.evidence.length > 0 && <ul className="mt-2 list-inside list-disc text-sm text-ink-600">{item.evidence.map((line, index) => <li key={index}>{line}</li>)}</ul>}
      {item.assignment_id ? <Link href={`/practice?assignment=${encodeURIComponent(item.assignment_id)}`} className="mt-2 inline-block rounded border border-line px-3 py-2 text-sm">Mở yêu cầu</Link> : <div className="mt-3 flex flex-wrap gap-2">
        {item.status === "queued" && <button type="button" disabled={busyId !== null} onClick={() => void advance(item.id, "claim")} className="rounded border border-line px-3 py-2 disabled:opacity-50">Tiếp nhận</button>}
        {item.can_resolve && <><button type="button" disabled={busyId !== null} onClick={() => void advance(item.id, "resolve", "needs_review")} className="rounded border border-line px-3 py-2 disabled:opacity-50">Cần kiểm tra thêm</button>
          <button type="button" disabled={busyId !== null} onClick={() => void advance(item.id, "resolve", "cleared")} className="rounded border border-line px-3 py-2 disabled:opacity-50">Loại trừ nguy cơ</button></>}
      </div>}
    </li>)}</ul>
  </section>;
}
