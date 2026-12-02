"use client";

import Link from "next/link";
import { useResultFocus } from "@/lib/client/use-result-focus";

import { useRef, useState } from "react";
import { fetchClient, readClientJson } from "@/lib/client/json";
import { LOOKUP_NOTICE, LookupResponseSchema, type LookupResponse } from "@/lib/lookup/model";
import { primaryButton, controlFocus } from "@/components/ui/button-styles";

const RESULT_LABELS = {
  known_confirmed_indicator: "Có chỉ báo trùng khớp trong danh sách đã xác nhận.",
  no_confirmed_match: "Không tìm thấy chỉ báo trùng khớp đã xác nhận.",
  temporarily_unavailable: "Tra cứu tạm thời không khả dụng.",
};

export function LookupPanel() {
  const [identifier, setIdentifier] = useState("");
  const [type, setType] = useState("account");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<LookupResponse | null>(null);
  const [error, setError] = useState("");
  const locked = useRef(false);
  const requestIdRef = useRef(0);
  const focusResult = useResultFocus(result || error);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (locked.current) return;
    locked.current = true;
    const requestId = ++requestIdRef.current;
    setBusy(true);
    setResult(null);
    setError("");
    try {
      const response = await fetchClient("/api/lookup", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ identifier, type }),
        cache: "no-store",
      });
      const data = await readClientJson(response, LookupResponseSchema);
      if (requestId === requestIdRef.current) {
        setResult(data);
      }
    } catch (err) {
      if (requestId === requestIdRef.current) {
        setError(
          err instanceof TypeError
            ? "Không thể kết nối máy chủ. Vui lòng thử lại."
            : err instanceof Error
              ? err.message
              : "Không thể hoàn tất tra cứu."
        );
      }
    } finally {
      if (requestId === requestIdRef.current) {
        setBusy(false);
        locked.current = false;
      }
    }
  }

  const inputClass = `mt-1 block min-h-12 w-full rounded-xl border border-line bg-surface px-3 ${controlFocus}`;
  return (
    <section
      data-testid="lookup-panel"
      aria-busy={busy}
      className="mx-auto max-w-2xl space-y-5 px-4 py-8"
    >
      <h1 className="text-2xl font-bold text-plum-900">Tra cứu dấu hiệu lừa đảo</h1>
      <p className="rounded-xl border border-warning bg-warning-bg p-4">{LOOKUP_NOTICE}</p>
      <p className="text-sm leading-6 text-ink-900">
        Công cụ chỉ đối chiếu định danh với danh sách chỉ báo đã được chuyên viên xác nhận.
        Đây không phải đánh giá toàn bộ giao dịch: số tiền, nội dung chuyển khoản và hoàn cảnh
        giao dịch cần được kiểm tra riêng tại mục Kiểm tra chuyển tiền.
      </p>
      <p className="text-sm text-ink-600">
        Bản demo chỉ dùng định danh DEMO và tên miền .example. Tra cứu không gọi AI và không hiển
        thị thông tin ca.
      </p>
      <div className="rounded-xl border border-line bg-bg p-4 text-sm">
        <p className="font-semibold text-plum-900">Thử nhanh bằng dữ liệu mẫu</p>
        <p className="mt-1 text-xs text-ink-600">
          Các ví dụ chỉ phản ánh dữ liệu mẫu đã được nạp; nếu môi trường chưa nạp dữ liệu mẫu thì kết quả có thể khác.
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" disabled={busy} onClick={() => { setType("account"); setIdentifier("DEMO-ACC-0701"); setResult(null); setError(""); }} className="rounded-lg border border-line bg-surface px-3 py-2 text-xs font-semibold text-primary">
            Mẫu có chỉ báo: DEMO-ACC-0701
          </button>
          <button type="button" disabled={busy} onClick={() => { setType("account"); setIdentifier("DEMO-ACC-UNLISTED"); setResult(null); setError(""); }} className="rounded-lg border border-line bg-surface px-3 py-2 text-xs font-semibold text-primary">
            Mẫu chưa có chỉ báo: DEMO-ACC-UNLISTED
          </button>
        </div>
      </div>
      <form onSubmit={submit} className="space-y-4 rounded-2xl border border-line bg-surface p-5">
        <label className="block">
          Loại định danh
          <select
            value={type}
            disabled={busy}
            onChange={(event) => {
              setType(event.target.value);
              setResult(null);
              setError("");
            }}
            className={inputClass}
          >
            <option value="account">Tài khoản</option>
            <option value="phone">Số điện thoại</option>
            <option value="domain">Tên miền</option>
            <option value="url">Đường dẫn</option>
          </select>
        </label>
        <label className="block">
          Định danh
          <input
            value={identifier}
            required
            maxLength={512}
            disabled={busy}
            onChange={(event) => {
              setIdentifier(event.target.value);
              setResult(null);
              setError("");
            }}
            placeholder="Ví dụ: DEMO-ACC-0012"
            className={inputClass}
          />
        </label>
        <button
          type="submit"
          data-testid="lookup-submit"
          className={primaryButton}
          disabled={busy || !identifier.trim()}
        >
          {busy ? "Đang tra cứu..." : "Tra cứu"}
        </button>
      </form>
      {result && (
        <div
          ref={focusResult}
          tabIndex={-1}
          aria-live="polite"
          aria-atomic="true"
          role="status"
          data-testid="lookup-result"
          className="space-y-2 rounded-xl border border-line bg-surface p-4"
        >
          <p className="font-semibold">{RESULT_LABELS[result.result]}</p>
          {result.defanged_host && <p className="break-all">Tên miền: {result.defanged_host}</p>}
          {result.result === "known_confirmed_indicator" && (
            <p className="text-sm text-ink-900">
              Hãy tạm dừng giao dịch và tự xác minh với tổ chức liên quan qua kênh chính thức.
              Kết quả khớp chỉ báo không tự động xác định một người hoặc giao dịch là lừa đảo.
            </p>
          )}
          {result.result === "no_confirmed_match" && (
            <p className="text-sm text-ink-900">
              Chưa tìm thấy trong danh sách không có nghĩa là định danh hoặc giao dịch an toàn.
              Hãy kiểm tra các dấu hiệu khác trước khi tiếp tục.
            </p>
          )}
          {result.error && <p>{result.error.message}</p>}
        </div>
      )}
      <div className="flex flex-wrap gap-4 text-sm">
        <Link href="/precheck" className="font-semibold text-primary underline underline-offset-2">
          Kiểm tra chuyển tiền
        </Link>
        <Link href="/report" className="font-semibold text-primary underline underline-offset-2">
          Gửi báo cáo nghi ngờ lừa đảo
        </Link>
      </div>
      {error && (
        <p ref={focusResult} tabIndex={-1} role="alert" data-testid="lookup-error" className="text-danger">
          {error}
        </p>
      )}
    </section>
  );
}
