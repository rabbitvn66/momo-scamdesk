"use client";

import { useState } from "react";

type Run = { id: string; status: "draft" | "active" | "completed" | "ended"; created_at: Date };
type Detail = { progress: { total: number; pending: number; in_progress: number; completed: number; not_activated: number; unprocessed: number; missed: number; error: number }; results: { completed: number; unprocessed: number; not_activated: number; missed: number; error: number; red_ai: { success: number; cached: number; fallback: number }; scores: { id: string; score: number | null; response_ms: number | null }[] } | null };
export function SecurityDrillRunsClient({ initialItems, ready }: { initialItems: Run[]; ready: boolean }) {
  const [items, setItems] = useState(initialItems);
  const [quantity, setQuantity] = useState(2);
  const [details, setDetails] = useState<Record<string, Detail>>({});
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function refresh() {
    const response = await fetch("/api/admin/security-drills", { cache: "no-store" });
    if (!response.ok) throw new Error("Không tải được lịch sử diễn tập.");
    const data: { items: Run[] } = await response.json(); setItems(data.items);
  }
  async function act(id: string | null, action: "create" | "activate" | "end") {
    setBusy(true); setMessage("");
    try {
      const response = await fetch(id ? `/api/admin/security-drills/${id}` : "/api/admin/security-drills", {
        method: id ? "PATCH" : "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(id ? { action } : { quantity }),
      });
      if (!response.ok) throw new Error("Thao tác không được lưu. Hãy tải lại trạng thái.");
      await refresh(); setDetails({});
    } catch (error) { setMessage(error instanceof Error ? error.message : "Không kết nối được."); }
    finally { setBusy(false); }
  }
  async function inspect(id: string) {
    setMessage("");
    try {
      const response = await fetch(`/api/admin/security-drills/${id}`, { cache: "no-store" });
      if (!response.ok) throw new Error("Không tải được chi tiết đợt.");
      const detail: Detail = await response.json(); setDetails(previous => ({ ...previous, [id]: detail }));
    } catch (error) { setMessage(error instanceof Error ? error.message : "Không thể kết nối."); }
  }
  if (!ready) return <p role="alert">Chưa kết nối được dữ liệu diễn tập.</p>;
  return <div className="space-y-4">
    <div className="rounded-xl border p-4"><label>Số lượt (1–5) <input type="number" min={1} max={5} value={quantity} onChange={event => setQuantity(Number(event.target.value))} className="ml-2 w-16 rounded border p-1" /></label>
      <button disabled={busy || quantity < 1 || quantity > 5} onClick={() => void act(null, "create")} className="ml-3 rounded border px-3 py-2">Tạo đợt mới</button></div>
    {message && <p role="alert">{message}</p>}
    <ul className="space-y-3">{items.map(item => {
      const detail = details[item.id];
      return <li key={item.id} className="rounded-xl border p-4">
        <p className="font-semibold">DT-{item.id.slice(-8).toUpperCase()} · {item.status === "draft" ? "Bản nháp" : item.status === "active" ? "Đang diễn tập" : "Đã kết thúc"}</p>
        <p className="text-sm">Tạo: {new Date(item.created_at).toLocaleString("vi-VN")}</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {item.status === "draft" && <button disabled={busy} onClick={() => void act(item.id, "activate")} className="rounded border px-3 py-2">Kích hoạt</button>}
          {(item.status === "draft" || item.status === "active") && <button disabled={busy} onClick={() => void act(item.id, "end")} className="rounded border px-3 py-2">Kết thúc</button>}
          <button onClick={() => void inspect(item.id)} className="rounded border px-3 py-2">Xem tiến độ/kết quả</button>
        </div>
        {detail && <div className="mt-3 text-sm">Tổng: {detail.progress.total} · Chưa kích hoạt: {detail.progress.not_activated} · Chờ: {detail.progress.pending} · Đang xử lý: {detail.progress.in_progress} · Hoàn thành: {detail.progress.completed} · Chưa xử lý: {detail.progress.unprocessed} · Bỏ sót: {detail.progress.missed} · Lỗi: {detail.progress.error}
          {detail.results ? <p>Kết quả đã hoàn thành: {detail.results.completed}; chưa xử lý: {detail.results.unprocessed}. Red AI thành công: {detail.results.red_ai.success}; cache: {detail.results.red_ai.cached}; dự phòng: {detail.results.red_ai.fallback}. Điểm có dữ liệu: {detail.results.scores.map(score => score.score ?? "Chưa đủ dữ liệu").join(", ") || "Chưa đủ dữ liệu"}.</p> : <p>Điểm và đáp án chỉ hiển thị sau khi kết thúc toàn bộ đợt.</p>}
        </div>}
      </li>;
    })}</ul>
  </div>;
}
