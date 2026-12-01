"use client";

import { useResultFocus } from "@/lib/client/use-result-focus";

import { useRef, useState } from "react";
import Link from "next/link";
import { fetchClient, readClientJson } from "@/lib/client/json";
import {
  TrainingResponseSchema,
  type TrainingChoice,
  type TrainingResponse,
} from "@/lib/sim/training-schema";
import { primaryButton, secondaryButton } from "@/components/ui/button-styles";

export function PracticePanel() {
  const [acknowledged, setAcknowledged] = useState(false);
  const [session, setSession] = useState<TrainingResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const locked = useRef(false);
  const focusResult = useResultFocus(session || error);

  async function send(
    body:
      | { action: "start"; program_notice_acknowledged: true }
      | { action: "choose"; token: string; choice: TrainingChoice; message?: string }
      | { action: "finish"; token: string }
  ) {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setError("");
    try {
      const response = await fetchClient("/api/practice", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
        cache: "no-store",
      });
      const data = await readClientJson(response, TrainingResponseSchema);
      setSession(data);
      setMessage("");
    } catch (err) {
      setError(
        err instanceof TypeError
          ? "Không thể kết nối máy chủ. Vui lòng thử lại."
          : err instanceof Error
            ? err.message
            : "Không thể hoàn tất thao tác."
      );
    } finally {
      setBusy(false);
      locked.current = false;
    }
  }

  return (
    <div
      className="mx-auto max-w-2xl space-y-5 px-4 py-8"
      data-testid="practice-panel"
      aria-busy={busy}
    >
      <h1 className="text-2xl font-bold text-plum-900">Hộp thư công việc</h1>
      {!session && (
        <section className="space-y-4 rounded-2xl border border-line bg-surface p-5">
          <p>
            Chương trình đào tạo an toàn của đơn vị chỉ ghi nhận lựa chọn trong phiên này để phản
            hồi cho bạn, không dùng để xếp hạng hoặc kỷ luật. Liên hệ người phụ trách đào tạo nếu
            cần giải thích.
          </p>
          <p>
            Không nhập dữ liệu cá nhân; các lựa chọn chỉ có hiệu lực trong ứng dụng. Không có thao
            tác gửi ra ngoài.
          </p>
          <label className="flex items-start gap-3">
            <input
              type="checkbox"
              checked={acknowledged}
              onChange={(event) => setAcknowledged(event.target.checked)}
              className="mt-1"
            />
            Tôi đã được đơn vị thông báo về chương trình đào tạo an toàn và đồng ý bắt đầu.
          </label>
          <button
            type="button"
            className={primaryButton}
            disabled={!acknowledged || busy}
            onClick={() => void send({ action: "start", program_notice_acknowledged: true })}
          >
            Mở phiên
          </button>
        </section>
      )}
      {session && !session.finished && (
        <section
          className="space-y-4 rounded-2xl border border-line bg-surface p-5"
          ref={focusResult}
          tabIndex={-1}
          aria-live="polite"
          aria-atomic="true"
          role="status"
          data-testid="practice-turn"
        >
          <p className="text-sm text-ink-600">
            Lượt {session.turn}/{session.max_turns}
          </p>
          <h2 className="font-semibold">{session.sender}</h2>
          <p>{session.message}</p>
          <label className="block">Ghi chú lựa chọn (không nhập thông tin cá nhân)
            <textarea maxLength={500} value={message} disabled={busy} onChange={event => setMessage(event.target.value)} className={`mt-1 min-h-24 w-full rounded-xl border border-line p-3 ${"focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"}`} />
          </label>
          <div className="flex flex-col gap-3">
            {session.choices.map((choice) => (
              <button
                type="button"
                key={choice.id}
                data-testid={`practice-choice-${choice.id}`}
                className={secondaryButton}
                disabled={busy}
                onClick={() =>
                  void send({ action: "choose", token: session.token, choice: choice.id, message })
                }
              >
                {choice.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="text-sm text-primary underline"
            disabled={busy}
            onClick={() => void send({ action: "finish", token: session.token })}
          >
            Kết thúc phiên
          </button>
        </section>
      )}
      {session?.finished && (
        <section
          className="space-y-4 rounded-2xl border border-line bg-surface p-5"
          ref={focusResult}
          tabIndex={-1}
          aria-live="polite"
          role="status"
          data-testid="practice-reveal"
        >
          <h2 className="rounded-xl bg-warning-bg p-3 font-bold text-warning">
            Mô phỏng phục vụ huấn luyện
          </h2>
          <p>
            Toàn bộ tình huống và persona là synthetic. Không có thao tác nào được gửi ra ngoài.
          </p>
          <p className="text-xl font-bold" data-testid="practice-score">
            Điểm theo rubric: {session.score}/100
          </p>
          <ul className="space-y-3">
            {session.results.map((result) => (
              <li key={result.criterion}>
                <strong>
                  {result.passed ? "Đạt" : "Chưa đạt"}: {result.criterion}
                </strong>
                <p>{result.explanation}</p>
              </li>
            ))}
          </ul>
          <p>{session.feedback}</p>
          <p className="text-sm text-ink-600">
            {session.feedback_source === "ai"
              ? "Phản hồi diễn giải có AI hỗ trợ; điểm do code tính."
              : "Đang dùng phản hồi dựng sẵn vì AI không khả dụng hoặc phản hồi không phù hợp."}
          </p>
          <p className="break-words text-xs text-ink-600">
            Kịch bản: {session.scenario_version} · Rubric: {session.rubric_version} · Prompt:{" "}
            {session.prompt_version}
          </p>
          <p className="text-sm">
            Kết quả chỉ phản ánh tình huống này, không phải chứng nhận năng lực an ninh thực tế.
          </p>
          <button type="button" className={secondaryButton} onClick={() => setSession(null)}>
            Mở phiên mới
          </button>
        </section>
      )}
      {busy && <p role="status">Đang xử lý lựa chọn...</p>}
      {error && (
        <p ref={focusResult} tabIndex={-1} role="alert" className="text-danger" data-testid="practice-error">
          {error}
        </p>
      )}
      <Link href="/" className="inline-block text-primary underline">
        Về trang chủ
      </Link>
    </div>
  );
}
