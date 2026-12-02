"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { z } from "zod";
import { fetchClient, readClientJson } from "@/lib/client/json";
import { AdminAssignmentsSchema, TRAINING_SCENARIO_VERSION, type AdminAssignments } from "@/lib/sim/training-schema";
import { primaryButton, secondaryButton } from "@/components/ui/button-styles";

const labels = { pending: "Chờ bắt đầu", in_progress: "Đang thực hiện", completed: "Đã hoàn tất", cancelled: "Đã huỷ" };
const auditLabels: Record<string, string> = {
  drill_created: "Kích hoạt đợt", drill_cancelled: "Huỷ đợt", drill_started: "Bắt đầu tình huống",
  drill_choice_recorded: "Ghi nhận lựa chọn", drill_completed: "Lưu kết quả", drill_input_flagged: "Ghi chú có dấu hiệu chỉ dẫn ngoài phạm vi",
  drill_rate_limited: "Giới hạn số lượt yêu cầu", drill_feedback_generated: "Tạo phản hồi cuối bài",
};
const time = (value: string) => new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Ho_Chi_Minh" }).format(new Date(value));

export function DrillAdminPanel() {
  const [data, setData] = useState<AdminAssignments | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const locked = useRef(false);
  const refresh = useCallback(async () => {
    try {
      const response = await fetchClient("/api/admin/drills", { cache: "no-store" });
      setData(await readClientJson(response, AdminAssignmentsSchema));
      setError("");
    } catch (err) { setError(err instanceof Error ? err.message : "Không tải được danh sách."); }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);

  async function mutate(id?: string) {
    if (locked.current) return;
    locked.current = true;
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetchClient(id ? `/api/admin/drills/${id}/cancel` : "/api/admin/drills", {
        method: "POST", headers: { "content-type": "application/json" },
        ...(id ? {} : { body: JSON.stringify({ scenario_version: TRAINING_SCENARIO_VERSION }) }),
      });
      if (id) await readClientJson(response, z.object({ cancelled: z.literal(true) }));
      else await readClientJson(response, z.object({ id: z.string().uuid() }));
      setNotice(id ? "Đã huỷ đợt đang chờ." : "Đã kích hoạt. Thông báo xuất hiện khi nhân viên mở trang hoặc trong khoảng 15 giây.");
      await refresh();
    } catch (err) { setError(err instanceof Error ? err.message : "Không hoàn tất được thao tác."); }
    finally { locked.current = false; setBusy(false); }
  }

  return <section className="space-y-6" aria-busy={busy}>
    <div className="grid gap-3 sm:grid-cols-3">
      {[["Đã tạo",data?.assignments.length],["Đang chờ",data?.assignments.filter(item=>item.status==="pending").length],["Hoàn tất",data?.assignments.filter(item=>item.status==="completed").length]].map(([title,count])=><div className="mori-card rounded-2xl border border-line bg-surface p-5" key={title}><p className="text-sm text-ink-600">{title}</p><p className="mt-2 text-3xl font-bold tabular-nums text-plum-900">{count ?? "—"}</p></div>)}
    </div>
    <div id="kich-hoat" className="mori-card scroll-mt-20 grid gap-5 rounded-2xl border border-line bg-surface p-5 sm:p-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div><h2 className="text-xl font-bold text-plum-900">Kích hoạt diễn tập</h2><p className="mt-3 max-w-md text-sm leading-6 text-ink-600">Tạo tình huống hỗ trợ CNTT khi đã thông báo chương trình cho nhân viên.</p>
        <div className="mt-5 flex flex-wrap items-center gap-3"><button className={primaryButton} disabled={busy} onClick={() => void mutate()}>{busy ? "Đang xử lý…" : "Kích hoạt diễn tập"}</button><button className={secondaryButton} disabled={busy} onClick={() => void refresh()}>Làm mới kết quả</button></div>
      </div>
      <ol className="mori-timeline space-y-3">{[["Kích hoạt","Quản trị viên giao tình huống."],["Gặp tình huống","Nhân viên xử lý yêu cầu trong hộp thư công việc."],["Giải thích và học","Hiện kết quả, tiêu chí và phản hồi sau khi kết thúc."]].map(([title,text])=><li className="mori-step pt-3" key={title}><h3 className="font-semibold text-plum-900">{title}</h3><p className="mt-1 text-sm text-ink-600">{text}</p></li>)}</ol>
    </div>
    <h2 id="ket-qua" className="scroll-mt-20 text-xl font-bold text-plum-900">Các đợt đã tạo</h2>
    {error && <p role="alert" className="rounded-xl bg-danger-bg p-4 text-danger">{error}</p>}
    {notice && <p role="status" className="rounded-xl bg-primary-50 p-4 text-plum-900">{notice}</p>}
    {!data && !error && <p role="status">Đang tải các đợt đã tạo...</p>}
    {data?.assignments.length === 0 && <p className="rounded-2xl border border-line bg-surface p-6 text-ink-600">Chưa có đợt diễn tập. Kích hoạt khi đã thông báo chương trình cho nhân viên.</p>}
    {data?.assignments.map((item) => <article key={item.id} className="space-y-4 rounded-2xl border border-line bg-surface p-5 md:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-plum-900">Tình huống hỗ trợ CNTT</h2>
          <p className="mt-1 text-sm text-ink-600">Tạo lúc {time(item.created_at)} · {labels[item.status]}</p>
          {item.started_at && <p className="mt-1 text-sm text-ink-600">Bắt đầu: {time(item.started_at)}</p>}
          {item.completed_at && <p className="mt-1 text-sm text-ink-600">Hoàn tất: {time(item.completed_at)}</p>}
        </div>
        {item.status === "pending" && <button className={secondaryButton} disabled={busy} onClick={() => void mutate(item.id)}>Huỷ đợt đang chờ</button>}
      </div>
      {item.result && <div className="space-y-3 border-t border-line pt-4">
        <p className="text-xl font-bold text-primary">Điểm: {item.result.score}/100</p>
        <ul className="space-y-3">{item.result.results.map((criterion) => <li key={criterion.criterion}>
          <p className="font-semibold">{criterion.passed ? "Đạt" : "Chưa đạt"}: {criterion.criterion}</p>
          <p className="text-sm text-ink-600">{criterion.explanation}</p>
        </li>)}</ul>
        <p>{item.result.feedback}</p>
        <p className="text-sm text-ink-600">{item.result.feedback_source === "ai" ? "Diễn giải có AI hỗ trợ; điểm tính theo tiêu chí cố định." : "Phản hồi dựng sẵn; điểm tính theo tiêu chí cố định."}</p>
      </div>}
    </article>)}
    {data && <details className="rounded-2xl border border-line bg-surface p-5">
      <summary className="min-h-11 cursor-pointer font-semibold text-plum-900">Nhật ký diễn tập · chỉ quản trị viên</summary>
      {data.events.length ? <ul className="mt-3 space-y-2 text-sm text-ink-600">{data.events.map((event, index) => <li key={`${event.created_at}-${index}`}>{time(event.created_at)} · {auditLabels[event.action] ?? "Cập nhật chương trình"}</li>)}</ul> : <p className="mt-3 text-sm text-ink-600">Chưa có sự kiện.</p>}
    </details>}
  </section>;
}
