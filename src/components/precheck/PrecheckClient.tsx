"use client";

import { useResultFocus } from "@/lib/client/use-result-focus";

import { z } from "zod";
import { fetchClient, readClientJson } from "@/lib/client/json";
import { PrecheckResponseSchema } from "@/lib/client/response-schemas";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AlertTriangle, CheckCircle2, Clock, ShieldAlert } from "lucide-react";
import { caseReference } from "@/lib/analyst/labels";
import { PRECHECK_SAMPLES } from "@/lib/precheck/samples";
import { URL_SIGNAL_REASONS } from "@/lib/precheck/score";
import type { PrecheckInput, PrecheckResult } from "@/lib/precheck/types";
import { primaryButton, secondaryButton } from "@/components/ui/button-styles";

type PrecheckApiResult = PrecheckResult & {
  explanation_vi?: string;
  degraded?: boolean;
};

function formatVnd(amount: number): string {
  return new Intl.NumberFormat("vi-VN").format(amount) + " VND";
}

const LEVEL_STYLES: Record<
  PrecheckResult["level"],
  { label: string; badgeClass: string; borderClass: string }
> = {
  low: {
    label: "Rủi ro thấp",
    badgeClass: "bg-emerald-100 text-emerald-900",
    borderClass: "border-emerald-200",
  },
  medium: {
    label: "Rủi ro trung bình",
    badgeClass: "bg-amber-100 text-amber-900",
    borderClass: "border-amber-200",
  },
  high: {
    label: "Rủi ro cao",
    badgeClass: "bg-rose-100 text-rose-900",
    borderClass: "border-rose-200",
  },
};

export function PrecheckClient() {
  const [recipient, setRecipient] = useState("");
  const [recipientBank, setRecipientBank] = useState("");
  const [amountStr, setAmountStr] = useState("");
  const [memo, setMemo] = useState("");
  const [link, setLink] = useState("");
  const [firstTime, setFirstTime] = useState(true);
  const [typicalAmountStr, setTypicalAmountStr] = useState("");
  const [guidedByThirdParty, setGuidedByThirdParty] = useState(false);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<PrecheckApiResult | null>(null);

  const [countdown, setCountdown] = useState<number>(0);
  const [secondConfirmOpen, setSecondConfirmOpen] = useState(false);
  const [simActionNote, setSimActionNote] = useState<string | null>(null);
  const [referLoading, setReferLoading] = useState(false);
  const referLock = useRef(false);
  const checkGeneration = useRef(0);
  const [checkedSnapshot, setCheckedSnapshot] = useState<{ payload: string; key: string; secret: string; assessment: string | null } | null>(null);
  const [referredCaseId, setReferredCaseId] = useState<string | null>(null);
  const [referredAt, setReferredAt] = useState<string | null>(null);
  const focusResult = useResultFocus(result || errorMsg || simActionNote);

  useEffect(() => {
    if (countdown <= 0) return;
    const timer = setTimeout(() => setCountdown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(timer);
  }, [countdown]);

  function applySample(input: PrecheckInput) {
    if (referLock.current) return;
    invalidateCheck();
    setRecipient(input.recipient);
    setRecipientBank(input.recipient_bank ?? "");
    setAmountStr(String(input.amount_vnd));
    setMemo(input.memo);
    setLink(input.link ?? "");
    setFirstTime(input.context.first_time_recipient);
    setTypicalAmountStr(
      input.context.typical_amount_vnd !== null ? String(input.context.typical_amount_vnd) : ""
    );
    setGuidedByThirdParty(input.context.guided_by_third_party);
    setErrorMsg(null);
    setReferredCaseId(null);
    setReferredAt(null);
  }

  function invalidateCheck() {
    checkGeneration.current += 1;
    setResult(null);
    setCheckedSnapshot(null);
    setSecondConfirmOpen(false);
    setCountdown(0);
    setSimActionNote(null);
  }

  function currentInput(): PrecheckInput {
    const amount = Number(amountStr.replace(/[^\d]/g, ""));
    const typical = typicalAmountStr.trim()
      ? Number(typicalAmountStr.replace(/[^\d]/g, ""))
      : null;
    return {
      recipient: recipient.trim(), recipient_bank: recipientBank.trim() || undefined,
      amount_vnd: amount, memo, link: link.trim() || undefined,
      context: { first_time_recipient: firstTime, typical_amount_vnd: typical, guided_by_third_party: guidedByThirdParty },
    };
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (loading || referLock.current) return;
    invalidateCheck();
    const generation = checkGeneration.current;
    setErrorMsg(null);
    setReferredCaseId(null);
    setReferredAt(null);

    const input = currentInput();

    setLoading(true);
    try {
      const res = await fetchClient("/api/precheck", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });

      const precheckResult = await readClientJson(res, PrecheckResponseSchema);
      if (generation !== checkGeneration.current) return;
      setResult(precheckResult);
      const randomHex = () => Array.from(crypto.getRandomValues(new Uint8Array(32)), byte => byte.toString(16).padStart(2, "0")).join("");
      setCheckedSnapshot({ payload: JSON.stringify(input), key: randomHex(), secret: randomHex(), assessment: precheckResult.assessment_token ?? null });
      if (precheckResult.level === "medium") {
        setCountdown(30);
      } else {
        setCountdown(0);
      }
    } catch (error) {
      if (generation === checkGeneration.current) setErrorMsg(error instanceof Error ? error.message : "Lỗi kết nối khi kiểm tra giao dịch mô phỏng.");
    } finally {
      setLoading(false);
    }
  }

  async function handleRefer() {
    if (referLock.current || loading || referredCaseId || !result || result.level === "low" || !checkedSnapshot?.assessment) return;
    referLock.current = true;
    if (JSON.stringify(currentInput()) !== checkedSnapshot.payload) {
      referLock.current = false;
      setSimActionNote("Thông tin đã thay đổi. Vui lòng kiểm tra rủi ro lại trước khi gửi chuyên viên.");
      return;
    }
    setReferLoading(true);
    try {
      const res = await fetchClient("/api/precheck/refer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...JSON.parse(checkedSnapshot.payload), idempotency_key: checkedSnapshot.key,
          requester_secret: checkedSnapshot.secret, assessment_token: checkedSnapshot.assessment }),
      });
      const data = await readClientJson(res, z.object({ message: z.string(), case_id: z.string().uuid(), access_token: z.string().min(1), submitted_at: z.string(), status: z.string() }));
      sessionStorage.setItem(`case:${data.case_id}`, data.access_token);
      setReferredCaseId(data.case_id);
      setReferredAt(data.submitted_at);
      setSimActionNote(
        `${data.message} Mã hồ sơ: ${caseReference(data.case_id)}. Trạng thái hiện tại: ${data.status === "needs_confirmation" ? "chờ chuyên viên xác nhận" : data.status === "ready" ? "sẵn sàng xử lý" : "đang xử lý"}. Chưa có giao dịch thật nào được thực hiện.`
      );
    } catch (error) {
      setSimActionNote(error instanceof Error ? error.message : "Lỗi kết nối khi gửi chuyên viên xem xét.");
    } finally {
      setReferLoading(false);
      referLock.current = false;
    }
  }

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-950">
        MÔ PHỎNG — không kết nối MoMo, không chuyển tiền thật. Dữ liệu chỉ dùng để minh họa kiểm
        tra rủi ro trước giao dịch.
      </div>

      <section className="rounded-2xl border border-line bg-surface p-4 md:p-5">
        <h2 className="text-sm font-semibold text-plum-900">Điền nhanh ca mẫu (synthetic)</h2>
        <div className="mt-2.5 flex flex-wrap gap-2">
          {PRECHECK_SAMPLES.map((sample) => (
            <button
              key={sample.id}
              type="button"
              disabled={referLoading}
              onClick={() => applySample(sample.input)}
              className="rounded-lg border border-line bg-bg px-3 py-2 text-left text-xs font-medium text-ink-900 hover:border-primary hover:bg-primary-50"
            >
              {sample.label}
            </button>
          ))}
        </div>
      </section>

      <form
        onSubmit={handleSubmit}
        className="space-y-4 rounded-2xl border border-line bg-surface p-5 shadow-sm md:p-6"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="recipient" className="block text-sm font-medium text-plum-900">
              Số tài khoản / SĐT người nhận <span className="text-rose-600">*</span>
            </label>
            <input
              id="recipient"
              type="text"
              required
              minLength={6}
              maxLength={20}
              value={recipient}
              disabled={referLoading}
              onChange={(e) => { invalidateCheck(); setRecipient(e.target.value); }}
              placeholder="Ví dụ: DEMO-ACC-9001"
              className="mt-1 w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-ink-900 focus:border-primary focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="recipient_bank" className="block text-sm font-medium text-plum-900">
              Ngân hàng / Ví (tùy chọn)
            </label>
            <input
              id="recipient_bank"
              type="text"
              maxLength={80}
              value={recipientBank}
              disabled={referLoading}
              onChange={(e) => { invalidateCheck(); setRecipientBank(e.target.value); }}
              placeholder="Ví dụ: Ngân hàng Mẫu A"
              className="mt-1 w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-ink-900 focus:border-primary focus:outline-none"
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="amount_vnd" className="block text-sm font-medium text-plum-900">
              Số tiền mô phỏng (VND) <span className="text-rose-600">*</span>
            </label>
            <input
              id="amount_vnd"
              type="number"
              required
              min={1}
              max={10000000000}
              value={amountStr}
              disabled={referLoading}
              onChange={(e) => { invalidateCheck(); setAmountStr(e.target.value); }}
              placeholder="Ví dụ: 5000000"
              className="mt-1 w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-ink-900 focus:border-primary focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="typical_amount_vnd" className="block text-sm font-medium text-plum-900">
              Mức chuyển tiền thông thường của bạn (tùy chọn)
            </label>
            <input
              id="typical_amount_vnd"
              type="number"
              min={1}
              max={10000000000}
              value={typicalAmountStr}
              disabled={referLoading}
              onChange={(e) => { invalidateCheck(); setTypicalAmountStr(e.target.value); }}
              placeholder="Ví dụ: 2000000"
              className="mt-1 w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-ink-900 focus:border-primary focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label htmlFor="memo" className="block text-sm font-medium text-plum-900">
            Lời nhắn chuyển tiền (tối đa 300 ký tự)
          </label>
          <textarea
            id="memo"
            rows={2}
            maxLength={300}
            value={memo}
            disabled={referLoading}
            onChange={(e) => { invalidateCheck(); setMemo(e.target.value); }}
            placeholder="Ví dụ: Tien an trua"
            className="mt-1 w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-ink-900 focus:border-primary focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="link" className="block text-sm font-medium text-plum-900">
            Liên kết trong tin nhắn (nếu có)
          </label>
          <input
            id="link"
            type="text"
            maxLength={500}
            value={link}
            disabled={referLoading}
            onChange={(e) => { invalidateCheck(); setLink(e.target.value); }}
            placeholder="Ví dụ: https://kiemtra-hoso.example"
            className="mt-1 w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-ink-900 focus:border-primary focus:outline-none"
          />
          <p className="mt-1 text-xs text-ink-600">
            Hệ thống KHÔNG mở liên kết; chỉ phân tích chuỗi ký tự. Không thấy dấu hiệu bất
            thường không có nghĩa là an toàn.
          </p>
        </div>

        <fieldset className="space-y-2 rounded-xl border border-line bg-bg p-3.5">
          <legend className="px-1 text-xs font-semibold uppercase tracking-wide text-ink-600">
            Ngữ cảnh giao dịch (tự khai)
          </legend>
          <label className="flex items-center gap-2 text-sm text-ink-900">
            <input
              type="checkbox"
              checked={firstTime}
              disabled={referLoading}
              onChange={(e) => { invalidateCheck(); setFirstTime(e.target.checked); }}
              className="size-4 accent-primary"
            />
            Đây là lần đầu chuyển tiền cho người nhận này
          </label>
          <label className="flex items-center gap-2 text-sm text-ink-900">
            <input
              type="checkbox"
              checked={guidedByThirdParty}
              disabled={referLoading}
              onChange={(e) => { invalidateCheck(); setGuidedByThirdParty(e.target.checked); }}
              className="size-4 accent-primary"
            />
            Đang có người hướng dẫn hoặc nhờ chuyển tiền qua điện thoại / tin nhắn
          </label>
        </fieldset>

        {errorMsg && (
          <div ref={focusResult} tabIndex={-1} role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">
            {errorMsg}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" disabled={loading || referLoading} className={primaryButton}>
            {loading ? "Đang kiểm tra..." : "Kiểm tra rủi ro (mô phỏng)"}
          </button>
        </div>
      </form>

      {referredCaseId && (
        <section className="rounded-2xl border border-primary-100 bg-primary-50 p-4 text-sm" role="status">
          <h2 className="text-lg font-bold text-plum-900">Đã gửi yêu cầu xem xét</h2>
          <p>Mã hồ sơ: <strong>{caseReference(referredCaseId)}</strong></p>
          <p>Thời điểm gửi: {referredAt ? new Date(referredAt).toLocaleString("vi-VN") : "Đang cập nhật"}</p>
          <p>Trạng thái: Cần chuyên viên xác nhận.</p>
          <p>Hãy tạm dừng giao dịch và xác minh qua kênh chính thức trong khi chờ phản hồi.</p>
          <Link className="mt-3 inline-block font-semibold text-primary underline" href={`/precheck/cases/${referredCaseId}`}>
            Xem tiến độ và phản hồi
          </Link>
        </section>
      )}

      {result && (
        <section
          ref={focusResult}
          tabIndex={-1}
          aria-live="polite"
          role="status"
          className={`space-y-4 rounded-2xl border bg-surface p-5 shadow-sm md:p-6 ${LEVEL_STYLES[result.level].borderClass}`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
            <div className="flex items-center gap-2">
              <ShieldAlert aria-hidden="true" className="size-5 text-primary" />
              <h2 className="text-lg font-bold text-plum-900">Kết quả kiểm tra mô phỏng</h2>
            </div>
            <span
              className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold ${LEVEL_STYLES[result.level].badgeClass}`}
            >
              {LEVEL_STYLES[result.level].label} ({result.score} điểm)
            </span>
          </div>

          <p className="text-xs text-ink-600">
            Minh họa — Ngưỡng và trọng số mang tính
            minh họa, không phải cam kết độ chính xác hay ngăn chặn lừa đảo.
          </p>

          {result.explanation_vi && (
            <div className="rounded-xl border border-primary-100 bg-primary-50 p-3.5 text-sm leading-6 text-plum-900">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wide text-primary">
                  Giải thích rủi ro
                </span>
                {result.degraded && (
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-900">
                    Chế độ dự phòng (mẫu)
                  </span>
                )}
              </div>
              <p className="mt-1">{result.explanation_vi}</p>
            </div>
          )}

          {!result.intel_available && (
            <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              Lưu ý: Cơ sở dữ liệu đối chiếu tạm thời không khả dụng; kết quả chỉ dựa trên các quy
              tắc ngữ cảnh.
            </p>
          )}

          <div>
            <h3 className="text-sm font-semibold text-plum-900">Các tín hiệu đã kích hoạt</h3>
            {result.signals.length === 0 ? (
              <p className="mt-1 flex items-center gap-1.5 text-sm text-emerald-800">
                <CheckCircle2 aria-hidden="true" className="size-4" />
                Không ghi nhận tín hiệu rủi ro nổi bật từ thông tin đã nhập.
              </p>
            ) : (
              <ul className="mt-2 space-y-1.5 text-sm text-ink-900">
                {result.signals.map((sig) => (
                  <li key={sig.code} className="flex items-start gap-2">
                    <AlertTriangle aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-amber-600" />
                    <span>
                      {sig.reason_vi}{" "}
                      <span className="text-xs font-semibold text-ink-600">(+{sig.points})</span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {result.url_findings && result.url_findings.length > 0 && (
            <div className="rounded-xl border border-line bg-bg p-3.5">
              <h3 className="text-sm font-semibold text-plum-900">
                Dấu hiệu kỹ thuật của liên kết
              </h3>
              <ul className="mt-2 space-y-1.5 text-xs text-ink-900">
                {result.url_findings.map((uf) => (
                  <li key={uf.host_defanged}>
                    <span className="font-mono font-semibold">{uf.host_defanged}</span>:{" "}
                    {uf.signals.length > 0
                      ? uf.signals.map((signal) => URL_SIGNAL_REASONS[signal] ?? "Liên kết có dấu hiệu kỹ thuật cần lưu ý.").join(" ")
                      : "Không ghi nhận dấu hiệu kỹ thuật nổi bật"}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="space-y-3 rounded-xl border border-line bg-bg p-4">
            <h3 className="text-sm font-semibold text-plum-900">Hành động gợi ý</h3>
            <ul className="space-y-1.5 text-sm text-ink-600">
              {result.friction.map((f) => (
                <li key={f.type}>
                  <strong className="text-ink-900">{f.label_vi}:</strong> {f.description_vi}
                </li>
              ))}
            </ul>

            <div className="flex flex-wrap gap-2 pt-2">
              {result.level === "low" && (
                <button
                  type="button"
                  onClick={() =>
                    setSimActionNote(
                      `Đã ghi nhận bước tiếp tục mô phỏng cho ${formatVnd(
                        Number(amountStr) || 0
                      )}. Không có giao dịch thật nào được thực hiện.`
                    )
                  }
                  className={primaryButton}
                >
                  Tiếp tục (mô phỏng)
                </button>
              )}

              {result.level === "medium" && (
                <button
                  type="button"
                  disabled={countdown > 0}
                  onClick={() =>
                    setSimActionNote(
                      "Đã ghi nhận bước tiếp tục mô phỏng sau thời gian tạm dừng. Không có giao dịch thật nào được thực hiện."
                    )
                  }
                  className={`${primaryButton} disabled:cursor-not-allowed disabled:opacity-50`}
                >
                  {countdown > 0 ? (
                    <span className="inline-flex items-center gap-1.5">
                      <Clock aria-hidden="true" className="size-4" />
                      Tiếp tục (mô phỏng) sau {countdown}s
                    </span>
                  ) : (
                    "Tiếp tục (mô phỏng)"
                  )}
                </button>
              )}

              {(result.level === "high" || result.level === "medium") && (
                <>
                  {result.level === "high" && <button
                    type="button"
                    onClick={() =>
                      setSimActionNote(
                        "Bạn đã chọn tạm dừng giao dịch mô phỏng. Hãy thoát cuộc gọi/tin nhắn và hỏi ý kiến người thân."
                      )
                    }
                    className={primaryButton}
                  >
                    Tạm dừng
                  </button>}
                  <button
                    type="button"
                    disabled={referLoading || referredCaseId !== null || !checkedSnapshot?.assessment}
                    onClick={handleRefer}
                    className={secondaryButton}
                  >
                    {referLoading ? "Đang gửi..." : referredCaseId ? "Đã gửi yêu cầu" : "Gửi chuyên viên xem xét"}
                  </button>
                  {result.level === "high" && <button
                    type="button"
                    onClick={() => setSecondConfirmOpen(true)}
                    className={secondaryButton}
                  >
                    Tôi hiểu rủi ro, vẫn tiếp tục (mô phỏng)
                  </button>}
                </>
              )}
            </div>

            {secondConfirmOpen && result.level === "high" && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-900">
                <p className="font-medium">
                  Xác nhận lần hai: Giao dịch này có mức rủi ro cao. Bạn chắc chắn muốn tiếp tục mô
                  phỏng?
                </p>
                <div className="mt-2 flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSecondConfirmOpen(false);
                      setSimActionNote(
                        "Đã ghi nhận xác nhận lần hai (mô phỏng). Không có giao dịch thật nào được thực hiện."
                      );
                    }}
                    className="rounded-lg bg-rose-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-800"
                  >
                    Xác nhận tiếp tục (mô phỏng)
                  </button>
                  <button
                    type="button"
                    onClick={() => setSecondConfirmOpen(false)}
                    className="rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-medium text-ink-900"
                  >
                    Hủy
                  </button>
                </div>
              </div>
            )}

            {simActionNote && (
              <p className="rounded-lg border border-primary-100 bg-primary-50 px-3 py-2 text-xs text-plum-900">
                {simActionNote}
              </p>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
