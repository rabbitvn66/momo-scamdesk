"use client";

import { useRef, useState } from "react";
import { z } from "zod";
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

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setResult(null);
    setError("");
    try {
      const response = await fetch("/api/lookup", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ identifier, type }),
        cache: "no-store",
      });
      const raw: unknown = await response.json().catch(() => null);
      const parsed = LookupResponseSchema.safeParse(raw);
      if (!parsed.success) {
        const failure = z.object({ error: z.object({ message: z.string() }) }).safeParse(raw);
        throw new Error(
          failure.success
            ? failure.data.error.message
            : "Phản hồi tra cứu không hợp lệ. Vui lòng thử lại."
        );
      }
      setResult(parsed.data);
    } catch (err) {
      setError(
        err instanceof TypeError
          ? "Không thể kết nối máy chủ. Vui lòng thử lại."
          : err instanceof Error
            ? err.message
            : "Không thể hoàn tất tra cứu."
      );
    } finally {
      setBusy(false);
      locked.current = false;
    }
  }

  const inputClass = `mt-1 block min-h-12 w-full rounded-xl border border-line bg-surface px-3 ${controlFocus}`;
  return (
    <section
      data-testid="lookup-panel"
      aria-busy={busy}
      className="mx-auto max-w-2xl space-y-5 px-4 py-8"
    >
      <h1 className="text-2xl font-bold text-plum-900">Tra cứu chỉ báo đã xác nhận</h1>
      <p className="rounded-xl border border-warning bg-warning-bg p-4">{LOOKUP_NOTICE}</p>
      <p className="text-sm text-ink-600">
        Bản demo chỉ dùng định danh DEMO và tên miền .example. Tra cứu không gọi AI và không hiển
        thị thông tin ca.
      </p>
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
          role="status"
          data-testid="lookup-result"
          className="space-y-2 rounded-xl border border-line bg-surface p-4"
        >
          <p className="font-semibold">{RESULT_LABELS[result.result]}</p>
          {result.defanged_host && <p className="break-all">Tên miền: {result.defanged_host}</p>}
          {result.error && <p>{result.error.message}</p>}
        </div>
      )}
      {error && (
        <p role="alert" data-testid="lookup-error" className="text-danger">
          {error}
        </p>
      )}
    </section>
  );
}
