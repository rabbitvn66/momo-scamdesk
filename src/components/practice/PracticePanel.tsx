"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useResultFocus } from "@/lib/client/use-result-focus";
import { fetchClient, readClientJson } from "@/lib/client/json";
import { TrainingResponseSchema, WorkNoticeSchema, type TrainingChoice, type TrainingResponse } from "@/lib/sim/training-schema";
import { secondaryButton } from "@/components/ui/button-styles";

type RequestBody =
  | { action: "start"; assignmentId: string }
  | { action: "choose"; token: string; choice: TrainingChoice; message?: string }
  | { action: "finish"; token: string };

export function PracticePanel({ assignmentId }: { assignmentId?: string }) {
  const [session, setSession] = useState<TrainingResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const currentId = useRef(assignmentId);
  const locked = useRef(false);
  const focusResult = useResultFocus(session || error);

  const send = useCallback(async (body?: RequestBody) => {
    if (locked.current) return;
    locked.current = true; setBusy(true); setError("");
    try {
      if (!body) {
        if (!currentId.current) {
          const response = await fetchClient("/api/practice", { cache: "no-store" });
          currentId.current = (await readClientJson(response, WorkNoticeSchema)).assignment?.id;
        }
        if (!currentId.current) { setLoaded(true); return; }
        body = { action: "start", assignmentId: currentId.current };
      }
      const response = await fetchClient("/api/practice", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify(body), cache: "no-store",
      });
      setSession(await readClientJson(response, TrainingResponseSchema));
      setMessage(""); setLoaded(true);
    } catch (err) {
      setError(err instanceof TypeError ? "Không thể kết nối máy chủ. Vui lòng thử lại." : err instanceof Error ? err.message : "Không thể hoàn tất thao tác.");
    } finally { setBusy(false); locked.current = false; }
  }, []);
  useEffect(() => { void send(); }, [send]);

  return <div className="mx-auto max-w-2xl space-y-5 px-4 py-8" data-testid="work-inbox" aria-busy={busy}>
    <div className="border-b border-line pb-2">
      <Link href="/analyst" className="inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm font-semibold text-ink-600 hover:bg-bg hover:text-primary">
        <span aria-hidden="true">←</span> Về công việc
      </Link>
    </div>
    <h1 className="text-2xl font-bold text-plum-900">Hộp thư công việc</h1>
    {loaded && !session && !error && <section className="rounded-2xl border border-line bg-surface p-5"><p>Không có yêu cầu cần xử lý lúc này.</p></section>}
    {session && !session.finished && <section
      className="space-y-4 rounded-2xl border border-line bg-surface p-5"
      ref={focusResult} tabIndex={-1} aria-live="polite" aria-atomic="true" role="status" data-testid="work-message">
      <p className="text-sm text-ink-600">Trao đổi {session.turn}/{session.max_turns}</p>
      <h2 className="font-semibold">{session.sender}</h2>
      <p>{session.message}</p>
      <label className="block">Ghi chú lựa chọn (không nhập thông tin cá nhân)
        <textarea maxLength={500} value={message} disabled={busy}
          onChange={(event) => setMessage(event.target.value)}
          className="mt-1 min-h-24 w-full rounded-xl border border-line p-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary" />
      </label>
      <div className="flex flex-col gap-3">{session.choices.map((choice) => <button
        type="button" key={choice.id} className={secondaryButton} disabled={busy}
        onClick={() => void send({ action: "choose", token: session.token, choice: choice.id, message })}>
        {choice.label}
      </button>)}</div>
      <button type="button" className="min-h-11 text-sm text-primary underline" disabled={busy}
        onClick={() => void send({ action: "finish", token: session.token })}>Kết thúc trao đổi</button>
    </section>}
    {session?.finished && "result_pending" in session && <section className="space-y-4 rounded-2xl border border-line bg-surface p-5"
      ref={focusResult} tabIndex={-1} aria-live="polite" role="status" data-testid="work-result-pending">
      <h2 className="font-bold">Đã hoàn tất yêu cầu</h2><p>{session.message}</p>
      <div className="flex flex-wrap gap-2">
        <Link href="/analyst" className={secondaryButton}>Về hàng đợi công việc</Link>
        <button type="button" className={secondaryButton} disabled={busy} onClick={() => void send()}>Cập nhật trạng thái</button>
      </div>
    </section>}
    {session?.finished && !("result_pending" in session) && <section className="space-y-4 rounded-2xl border border-line bg-surface p-5"
      ref={focusResult} tabIndex={-1} aria-live="polite" role="status" data-testid="work-result">
      <h2 className="rounded-xl bg-warning-bg p-3 font-bold text-warning">Đây là bài diễn tập an toàn nội bộ</h2>
      <p>Toàn bộ tình huống là dữ liệu mô phỏng (synthetic). Không có thao tác nào được gửi ra ngoài.</p>
      <p className="text-xl font-bold">Điểm theo tiêu chí: {session.score}/100</p>
      <ul className="space-y-3">{session.results.map((result) => <li key={result.criterion}>
        <strong>{result.passed ? "Đạt" : "Chưa đạt"}: {result.criterion}</strong>
        <p>{result.explanation}</p>
      </li>)}</ul>
      <p>{session.feedback}</p>
      <p className="text-sm text-ink-600">{session.feedback_source === "ai"
        ? "Phản hồi diễn giải có AI hỗ trợ; điểm tính theo tiêu chí cố định."
        : "Đang dùng phản hồi dựng sẵn vì AI không khả dụng hoặc phản hồi không phù hợp."}</p>
      <p className="text-sm text-ink-600">Kết quả đã được lưu cho người phụ trách chương trình, chỉ phục vụ đào tạo; không dùng kỷ luật hay xếp hạng.</p>
      <p className="text-sm">Kết quả chỉ phản ánh tình huống này, không phải chứng nhận năng lực an ninh thực tế.</p>
    </section>}
    {busy && <p role="status">Đang xử lý...</p>}
    {error && <div className="space-y-3">
      <p ref={focusResult} tabIndex={-1} role="alert" className="text-danger">{error}</p>
      <button type="button" className={secondaryButton} disabled={busy} onClick={() => void send()}>Tải lại yêu cầu</button>
    </div>}
  </div>;
}
