"use client";

import { useState } from "react";
import { displayLabel } from "@/lib/analyst/labels";
import { primaryButton, secondaryButton } from "@/components/ui/button-styles";

export interface IndicatorEntityItem {
  id: string;
  type: string;
  value_masked: string;
  lookup_eligible: boolean;
}

const REASON_LABELS: Record<string, string> = {
  case_not_confirmed_scam: "Ca chưa được xác nhận là lừa đảo.",
  entity_not_confirmed: "Định danh chưa được người báo cáo hoặc chuyên viên xác nhận.",
  insufficient_cases: "Chưa đủ số ca phân biệt (cần ít nhất 2 ca).",
  not_in_case: "Định danh không thuộc ca này.",
  case_not_eligible: "Hồ sơ mô phỏng hoặc chưa xác nhận không đủ điều kiện đưa vào tra cứu.",
};

export function IndicatorsPanel({
  caseId,
  caseOutcome,
  isSynthetic,
  entities,
  onChanged,
}: {
  caseId: string;
  caseOutcome: string | null;
  isSynthetic: boolean;
  entities: IndicatorEntityItem[];
  onChanged: () => Promise<void>;
}) {
  const [reason, setReason] = useState("");
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function handleAction(entityId: string, action: "promote" | "revoke") {
    setErrorMsg(null);
    setMessage(null);

    const trimmedReason = reason.trim();
    if (trimmedReason.length < 10) {
      setErrorMsg("Vui lòng nhập lý do tối thiểu 10 ký tự.");
      return;
    }

    setLoadingId(entityId);
    try {
      const res = await fetch(`/api/cases/${caseId}/indicators`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          entity_ids: [entityId],
          reason: trimmedReason,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data?.error?.message ?? "Không thể cập nhật trạng thái chỉ báo.");
        return;
      }

      if (action === "promote") {
        if (Array.isArray(data.promoted) && data.promoted.length > 0) {
          await onChanged();
          setMessage("Đã đưa định danh vào danh sách tra cứu.");
          setReason("");
        } else if (Array.isArray(data.skipped) && data.skipped.length > 0) {
          const code = data.skipped[0]?.reason_code as string;
          setErrorMsg(REASON_LABELS[code] ?? "Định danh chưa đủ điều kiện đưa vào danh sách.");
        }
      } else {
        await onChanged();
        setMessage("Đã rút định danh khỏi danh sách tra cứu.");
        setReason("");
      }
    } catch {
      setErrorMsg("Lỗi kết nối khi cập nhật chỉ báo.");
    } finally {
      setLoadingId(null);
    }
  }

  return (
    <section className="rounded-2xl border border-line bg-surface p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
        <h2 className="text-base font-bold text-plum-900">
          Chỉ báo tra cứu
        </h2>
        {isSynthetic && (
          <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-900">
            Dữ liệu giả lập
          </span>
        )}
      </div>

      <p className="mt-2.5 text-xs leading-5 text-ink-600">
        Hai ca trùng định danh chưa chứng minh được báo cáo độc lập; quyết định cuối thuộc về
        chuyên viên.
      </p>

      <div className="mt-3">
        <label htmlFor="indicator-reason" className="block text-xs font-medium text-plum-900">
          Lý do thao tác (bắt buộc, 10–500 ký tự)
        </label>
        <input
          id="indicator-reason"
          type="text"
          maxLength={500}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Ví dụ: Đã đối soát 2 ca độc lập cùng tài khoản nhận"
          className="mt-1 w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-ink-900 focus:border-primary focus:outline-none"
        />
      </div>

      {errorMsg && (
        <p role="alert" className="mt-2.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
          {errorMsg}
        </p>
      )}
      {message && (
        <p className="mt-2.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
          {message}
        </p>
      )}

      {entities.length === 0 ? (
        <p className="mt-3 text-sm text-ink-600">Ca này chưa có định danh nào.</p>
      ) : (
        <ul className="mt-3 divide-y divide-line">
          {entities.map((ent) => (
            <li
              key={ent.id}
              className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm"
            >
              <div>
                <span className="font-mono font-medium text-ink-900">{ent.value_masked}</span>{" "}
                <span className="text-xs text-ink-600">({displayLabel(ent.type)})</span>
                <div className="text-xs text-ink-600">
                  {ent.lookup_eligible
                    ? "Đã đưa vào danh sách tra cứu"
                    : "Chưa đưa vào danh sách tra cứu"}
                </div>
                {!ent.lookup_eligible && (
                  <p className="mt-1 max-w-md text-xs leading-5 text-ink-600">
                    {caseOutcome !== "confirmed_scam"
                      ? "Cần chuyên viên xác minh và kết luận ca là lừa đảo trước khi đưa định danh vào tra cứu."
                      : "Cần xác nhận định danh và có ít nhất hai hồ sơ khác nhau cùng định danh. Hệ thống sẽ kiểm tra lại khi thao tác."}
                  </p>
                )}
              </div>

              <div className="flex gap-2">
                {!ent.lookup_eligible ? (
                  <button
                    type="button"
                    disabled={caseOutcome !== "confirmed_scam" || loadingId === ent.id}
                    onClick={() => handleAction(ent.id, "promote")}
                    className={`${primaryButton} !min-h-11 !px-3 !py-1.5 !text-xs disabled:cursor-not-allowed disabled:opacity-50`}
                  >
                    {loadingId === ent.id ? "Đang xử lý..." : "Đưa vào danh sách tra cứu"}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={loadingId === ent.id}
                    onClick={() => handleAction(ent.id, "revoke")}
                    className={`${secondaryButton} !min-h-11 !px-3 !py-1.5 !text-xs`}
                  >
                    {loadingId === ent.id ? "Đang xử lý..." : "Rút khỏi danh sách"}
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
