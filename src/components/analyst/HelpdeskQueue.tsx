"use client";

import { useState } from "react";
import type { helpdeskRequests } from "@/lib/db/schema";

type Item = typeof helpdeskRequests.$inferSelect;
export function HelpdeskQueue({ initialItems, ready }: { initialItems: Item[]; ready: boolean }) {
  const [items, setItems] = useState(initialItems);
  const [summary, setSummary] = useState("");
  const [priority, setPriority] = useState<"low" | "medium" | "high">("medium");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function update(path: string, method: "POST" | "PATCH", body: object) {
    setBusy(true); setMessage("");
    try {
      const response = await fetch(path, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if (!response.ok) throw new Error("Thao tác chưa được lưu. Vui lòng thử lại.");
      const refreshed = await fetch("/api/analyst/helpdesk", { cache: "no-store" });
      if (!refreshed.ok) throw new Error("Đã lưu nhưng không tải lại được hàng đợi.");
      const data: { items: Item[] } = await refreshed.json();
      setItems(data.items); setSummary("");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Không thể kết nối."); }
    finally { setBusy(false); }
  }

  if (!ready) return <p role="alert">Bảng hỗ trợ CNTT chưa sẵn sàng.</p>;
  return <div className="space-y-5">
    <form className="space-y-3 rounded-xl border border-line bg-surface p-4" onSubmit={event => { event.preventDefault(); void update("/api/analyst/helpdesk", "POST", { summary, priority }); }}>
      <h2 className="font-semibold">Tạo yêu cầu nội bộ</h2>
      <label className="block">Nội dung<textarea required minLength={10} maxLength={1000} value={summary} onChange={event => setSummary(event.target.value)} className="mt-1 block w-full rounded border p-2" /></label>
      <label className="block">Mức độ ưu tiên<select value={priority} onChange={event => setPriority(event.target.value as typeof priority)} className="ml-2 rounded border p-2"><option value="low">Thấp</option><option value="medium">Trung bình</option><option value="high">Cao</option></select></label>
      <button disabled={busy} className="rounded bg-primary px-4 py-2 text-white">Tạo yêu cầu</button>
    </form>
    {message && <p role="alert" className="text-rose-700">{message}</p>}
    <h2 className="font-semibold">Hàng đợi ({items.length})</h2>
    {items.length === 0 && <p>Chưa có yêu cầu hỗ trợ CNTT.</p>}
    <ul className="space-y-3">{items.map(item => <li key={item.id} className="rounded-xl border border-line bg-surface p-4">
      <p className="font-semibold">{item.reference} · {item.status === "open" ? "Chờ tiếp nhận" : item.status === "in_progress" ? "Đang xử lý" : "Đã xử lý"}</p>
      <p className="whitespace-pre-wrap">{item.summary}</p>
      <p className="text-sm text-ink-600">Nguồn: {item.source} · Ưu tiên: {item.priority} · Tạo: {new Date(item.created_at).toLocaleString("vi-VN")} · Phụ trách: {item.assignee ?? "Chưa phân công"}</p>
      {item.security_alert_id && <p className="text-sm">Liên kết sự kiện: {item.security_alert_id}</p>}
      {item.case_id && <p className="text-sm">Liên kết hồ sơ: {item.case_id}</p>}
      {item.status !== "resolved" && <button disabled={busy} onClick={() => void update(`/api/analyst/helpdesk/${item.id}`, "PATCH", { action: item.status === "open" ? "claim" : "resolve" })} className="mt-2 rounded border px-3 py-2">{item.status === "open" ? "Tiếp nhận" : "Hoàn tất"}</button>}
    </li>)}</ul>
  </div>;
}
