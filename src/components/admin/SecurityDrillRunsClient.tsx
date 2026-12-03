"use client";

import { useState } from "react";
import Link from "next/link";

type Run = { id: string; status: "draft" | "active" | "completed" | "ended"; created_at: Date };
type Rate = { numerator: number; denominator: number; value: number | null };
type Detail = { status: Run["status"]; analysis: { id: string; busy: boolean }[]; progress: { total: number; awaiting_analysis: number; pending: number; in_progress: number; completed: number; not_activated: number; unprocessed: number; missed: number; error: number }; results: { matrix: { TP: number; TN: number; FP: number; FN: number; inconclusive: number; error: number }; distribution: Record<string, number>; blue_ai: Record<string, number>; red_ai: Record<string, number>; assessments: { id: string; type: string; fixture_id: string | null; detected: boolean; classification: string; ai_status: string; ai_reason: string | null; duration_ms: number; summary: string; evidence: string[]; ai_steps?: { extraction: string; comparison: string }; tactic_similarity?: string; counter_evidence?: string[] }[]; reviews: { id: string; type: string; decision: string; response_ms: number; wait_ms: number | null }[]; rates: { precision: Rate; recall: Rate; false_positive: Rate; miss: Rate }; scores: { id: string; score: number | null; response_ms: number | null }[] } | null };
const rateLabel = (rate: Rate) => rate.value === null ? "Không áp dụng" : `${(rate.value * 100).toFixed(1)}% (${rate.numerator}/${rate.denominator})`;
const typeLabel: Record<string, string> = { helpdesk: "Hỗ trợ CNTT", transfer_precheck: "Kiểm tra chuyển tiền", security_event: "An ninh hệ thống", scam_report: "Báo cáo lừa đảo" };
const aiLabel: Record<string, string> = { success: "AI thành công", cached: "Dùng cache", fallback: "Dự phòng", timeout: "Hết thời gian", error: "Lỗi", not_requested: "Không cần gọi AI" };
const aiStepLabel: Record<string, string> = { ...aiLabel, quota: "Hết hạn mức", invalid_output: "Đầu ra không hợp lệ", provider_error: "Lỗi nhà cung cấp" };
const classificationLabel: Record<string, string> = { TP: "Phát hiện đúng", TN: "Không cảnh báo nhầm", FP: "Cảnh báo sai", FN: "Bỏ sót", inconclusive: "Chưa đủ kết luận", error: "Lỗi thực thi" };
export function SecurityDrillRunsClient({ initialItems, ready }: { initialItems: Run[]; ready: boolean }) {
  const [items, setItems] = useState(initialItems);
  const [mode, setMode] = useState<"mixed" | "helpdesk">("mixed");
  const [quantity, setQuantity] = useState(4);
  const [groups, setGroups] = useState(["helpdesk", "transfer_precheck", "security_event", "scam_report"]);
  const [details, setDetails] = useState<Record<string, Detail>>({});
  const [busy, setBusy] = useState(false);
  const [runningId, setRunningId] = useState<string | null>(null);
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
        body: JSON.stringify(id ? { action } : { quantity, mode, ...(mode === "mixed" ? { groups } : {}) }),
      });
      if (!response.ok) throw new Error("Thao tác không được lưu. Hãy tải lại trạng thái.");
      await refresh(); if (id) await inspect(id);
    } catch (error) { setMessage(error instanceof Error ? error.message : "Không kết nối được."); }
    finally { setBusy(false); }
  }
  async function inspect(id: string) {
    setMessage("");
    try {
      const response = await fetch(`/api/admin/security-drills/${id}`, { cache: "no-store" });
      if (!response.ok) throw new Error("Không tải được chi tiết đợt.");
      const detail: Detail = await response.json();
      setDetails(previous => ({ ...previous, [id]: detail }));
      setItems(previous => previous.map(item => item.id === id ? { ...item, status: detail.status } : item));
      return detail;
    } catch (error) { setMessage(error instanceof Error ? error.message : "Không thể kết nối."); }
  }
  async function evaluate(id: string) {
    setRunningId(id); setMessage("");
    try {
      let detail = await inspect(id);
      if (!detail) return;
      // Each result is committed separately. A refresh or retry resumes from server state.
      for (let step = 0; step < 5 && detail.status === "active" && detail.analysis.length > 0; step++) {
        const next = detail.analysis.find(item => !item.busy);
        if (!next) { setMessage("Phân tích đang chạy ở phiên khác. Hãy tải lại sau ít phút."); break; }
        const response = await fetch(`/api/admin/security-drills/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "evaluate", scenario_id: next.id }) });
        const updated = await inspect(id);
        if (!updated) break;
        detail = updated;
        if (!response.ok) { setMessage("Một tình huống chưa phân tích xong. Tiến độ đã lưu; bấm Tiếp tục phân tích để thử lại."); break; }
      }
      await refresh();
    } catch { setMessage("Mất kết nối. Tiến độ đã lưu trên máy chủ; hãy tải lại."); }
    finally { setRunningId(null); }
  }
  if (!ready) return <p role="alert">Chưa kết nối được dữ liệu diễn tập.</p>;
  return <div className="space-y-4">
    <div className="rounded-xl border p-4"><label>Chế độ <select value={mode} disabled={busy || runningId !== null} onChange={event => { const next = event.target.value as typeof mode; setMode(next); setQuantity(next === "mixed" ? Math.max(3, groups.length) : 2); }} className="ml-2 rounded border p-2"><option value="mixed">Đa loại</option><option value="helpdesk">Chỉ hỗ trợ CNTT</option></select></label>
      {mode === "mixed" && <fieldset className="my-3 flex flex-wrap gap-3"><legend className="mb-1">Nhóm cần đánh giá (ít nhất hai nhóm)</legend>{Object.entries(typeLabel).map(([key, label]) => <label key={key} className="flex items-center gap-1 text-sm"><input type="checkbox" checked={groups.includes(key)} disabled={busy || runningId !== null || (groups.includes(key) && groups.length === 2)} onChange={event => setGroups(previous => event.target.checked ? [...previous, key] : previous.filter(value => value !== key))} />{label}</label>)}</fieldset>}
      <label className="ml-3">Số lượt ({mode === "mixed" ? "3–5" : "1–5"}) <input type="number" min={mode === "mixed" ? 3 : 1} max={5} disabled={busy || runningId !== null} value={quantity} onChange={event => setQuantity(Number(event.target.value))} className="ml-2 w-16 rounded border p-1" /></label>
      <button disabled={busy || runningId !== null || !Number.isInteger(quantity) || quantity < (mode === "mixed" ? Math.max(3, groups.length) : 1) || quantity > 5 || (mode === "mixed" && Array.from({ length: quantity }, (_, index) => groups[index % groups.length]).filter(group => group === "scam_report").length > 4)} onClick={() => void act(null, "create")} className="ml-3 rounded border px-3 py-2">Tạo đợt mới</button></div>
    {message && <p role="alert">{message}</p>}
    <ul className="space-y-3">{items.map(item => {
      const detail = details[item.id];
      return <li key={item.id} className="rounded-xl border p-4">
        <p className="font-semibold">DT-{item.id.slice(-8).toUpperCase()} · {item.status === "draft" ? "Bản nháp" : item.status === "active" ? "Đang diễn tập" : "Đã kết thúc"}</p>
        <p className="text-sm">Tạo: {new Date(item.created_at).toLocaleString("vi-VN")}</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {item.status === "draft" && <button disabled={busy} onClick={() => void act(item.id, "activate")} className="rounded border px-3 py-2">Kích hoạt</button>}
          {item.status === "active" && <button disabled={busy || runningId !== null} onClick={() => void evaluate(item.id)} className="rounded border px-3 py-2">{runningId === item.id ? "Đang phân tích…" : "Tiếp tục phân tích"}</button>}
          {(item.status === "draft" || item.status === "active") && <button disabled={busy} onClick={() => void act(item.id, "end")} className="rounded border px-3 py-2">Kết thúc</button>}
          <button onClick={() => void inspect(item.id)} className="rounded border px-3 py-2">Xem tiến độ/kết quả</button>
        </div>
        {detail && <div className="mt-3 space-y-2 text-sm">Tổng: {detail.progress.total} · Chưa kích hoạt: {detail.progress.not_activated} · Chờ phân tích: {detail.progress.awaiting_analysis} · Chờ xử lý: {detail.progress.pending} · Đang xử lý: {detail.progress.in_progress} · Hoàn thành: {detail.progress.completed} · Chưa xử lý: {detail.progress.unprocessed} · Lỗi: {detail.progress.error}
          {detail.results ? <div className="space-y-2 border-t pt-2"><p>Phân bố: {Object.entries(detail.results.distribution).map(([type, count]) => `${typeLabel[type] ?? type}: ${count}`).join(" · ")}</p>
            <p>Phát hiện đúng: {detail.results.matrix.TP} · Không cảnh báo nhầm: {detail.results.matrix.TN} · Cảnh báo sai: {detail.results.matrix.FP} · Bỏ sót: {detail.results.matrix.FN} · Chưa đủ kết luận: {detail.results.matrix.inconclusive} · Lỗi thực thi: {detail.results.matrix.error}</p>
            <p>Độ chính xác cảnh báo: {rateLabel(detail.results.rates.precision)} · Tỷ lệ phát hiện: {rateLabel(detail.results.rates.recall)} · Tỷ lệ cảnh báo sai: {rateLabel(detail.results.rates.false_positive)} · Tỷ lệ bỏ sót: {rateLabel(detail.results.rates.miss)}</p>
            <p>Red AI lựa chọn biến thể: {Object.entries(detail.results.red_ai).map(([status, count]) => `${aiLabel[status] ?? status}: ${count}`).join(" · ")}</p>
            <p>Blue AI: {Object.entries(detail.results.blue_ai).map(([status, count]) => `${aiLabel[status] ?? status}: ${count}`).join(" · ")}</p>
            <ul>{detail.results.assessments.map(result => <li key={result.id} className="my-2 rounded border p-2">
              <strong>{typeLabel[result.type] ?? result.type} · TH-{result.id.slice(-8).toUpperCase()}</strong> · {result.detected ? "Có cảnh báo" : "Không cảnh báo"} · {classificationLabel[result.classification] ?? "Chưa đủ kết luận"} · {aiLabel[result.ai_status] ?? result.ai_status} · {result.duration_ms} ms
              <p>{result.summary}</p>
              {result.ai_steps && <p>Trích xuất: {aiStepLabel[result.ai_steps.extraction] ?? result.ai_steps.extraction} · So sánh: {aiStepLabel[result.ai_steps.comparison] ?? result.ai_steps.comparison}</p>}
              {result.tactic_similarity && <p>Đối chiếu thủ đoạn: {result.tactic_similarity === "suspected" ? "Có dấu hiệu tương tự; chưa xác nhận cùng đối tượng" : result.tactic_similarity === "different" ? "Có khác biệt" : "Chưa đủ bằng chứng"}</p>}
              {result.evidence.length > 0 && <p>Bằng chứng quan sát: {result.evidence.join("; ")}</p>}
              {result.counter_evidence && result.counter_evidence.length > 0 && <p>Bằng chứng phản bác: {result.counter_evidence.join("; ")}</p>}
              {result.ai_reason && <p>Trạng thái AI: {aiStepLabel[result.ai_reason] ?? "Cần kiểm tra nguyên nhân dự phòng trong nhật ký Admin"}</p>}
              {(result.classification === "FP" || result.classification === "FN" || result.classification === "inconclusive") && <p>Giả thuyết: tín hiệu hoặc ngưỡng hiện có chưa phù hợp với tình huống này. Cần chuyên viên đối chiếu bằng chứng, ghi nhận đề xuất có người duyệt và chạy đợt mới để kiểm chứng. {result.type === "transfer_precheck" && result.fixture_id && <Link href={`/admin/defense-lab?fixture=${encodeURIComponent(result.fixture_id)}&drillRun=${encodeURIComponent(item.id)}&drillScenario=${encodeURIComponent(result.id)}`} className="font-semibold text-primary underline">Đối chiếu trong Phòng kiểm thử phòng vệ</Link>}</p>}
            </li>)}</ul>
            <p>Quyết định chuyên viên: {detail.results.reviews.map(review => `${typeLabel[review.type] ?? review.type}: ${review.decision === "needs_review" ? "Cần kiểm tra thêm" : "Đã loại trừ nguy cơ"}, chờ ${review.wait_ms === null ? "không có dữ liệu" : `${Math.round(review.wait_ms / 1000)} giây`}, xử lý ${Math.round(review.response_ms / 1000)} giây`).join(" · ") || "Chưa có"}</p>
            <p>Điểm bài hỗ trợ CNTT: {detail.results.scores.map(score => score.score ?? "Chưa đủ dữ liệu").join(", ") || "Không áp dụng"}.</p></div> : <p>Điểm và đáp án chỉ hiển thị sau khi kết thúc toàn bộ đợt.</p>}
        </div>}
      </li>;
    })}</ul>
  </div>;
}
