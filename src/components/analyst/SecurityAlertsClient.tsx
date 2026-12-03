"use client";

import { displayLabel } from "@/lib/analyst/labels";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { primaryButton, secondaryButton } from "@/components/ui/button-styles";
import type { SecurityAlertRow } from "@/lib/db/queries/securityAlerts";
import { getPlaybookForRule, SUGGESTED_CHECK_LABELS } from "@/lib/security/playbooks";
import type { StoredSecurityAiNote } from "@/lib/security/explain";

const RULE_LABELS: Record<string, string> = {
  login_brute_force: "Nghi ngờ dò mật khẩu đăng nhập",
  rate_limit_abuse: "Vượt giới hạn tần suất gọi API",
  injection_attempts: "Nghi ngờ thử nghiệm prompt injection",
  upload_abuse: "Tải lên tệp bị từ chối liên tiếp",
  unauthorized_probe: "Truy cập trái phép API nội bộ",
  indicator_probe: "Nghi ngờ dò quét danh sách chỉ báo",
};

const SEVERITY_BADGES: Record<string, string> = {
  low: "bg-slate-100 text-slate-800",
  medium: "bg-amber-100 text-amber-900",
  high: "bg-rose-100 text-rose-900",
};

const STATUS_LABELS: Record<string, string> = {
  open: "Đang mở",
  acknowledged: "Đã tiếp nhận",
  closed: "Đã đóng",
};

export function SecurityAlertsClient({
  initialItems,
  dbReady,
  selectedAlertId,
}: {
  initialItems: SecurityAlertRow[];
  dbReady: boolean;
  selectedAlertId?: string;
}) {
  const router = useRouter();
  const [items, setItems] = useState<SecurityAlertRow[]>(initialItems);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [severityFilter, setSeverityFilter] = useState<string>("all");
  const [selectedId, setSelectedId] = useState<string | null>(selectedAlertId ?? initialItems[0]?.id ?? null);
  useEffect(() => {
    if (selectedAlertId) {
      setItems(previous => previous.some(item => item.id === selectedAlertId) ? previous : initialItems);
      setSelectedId(selectedAlertId);
    }
  }, [initialItems, selectedAlertId]);
  const [closeNote, setCloseNote] = useState("");
  const [actionLoading, setActionLoading] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!dbReady) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-950">
        Bảng cảnh báo bảo mật (<code>security_alerts</code>) chưa sẵn sàng. Vui lòng áp dụng
        migration DB trước khi sử dụng tính năng này.
      </div>
    );
  }

  const filtered = items.filter((item) => {
    if (statusFilter !== "all" && item.status !== statusFilter) return false;
    if (severityFilter !== "all" && item.severity !== severityFilter) return false;
    return true;
  });

  const selected = items.find((i) => i.id === selectedId) ?? filtered[0] ?? null;

  async function handleStatusAction(id: string, action: "acknowledge" | "close" | "reopen") {
    setErrorMsg(null);
    setFeedback(null);
    if (action === "close" && closeNote.trim().length < 10) {
      setErrorMsg("Vui lòng nhập ghi chú ít nhất 10 ký tự khi đóng cảnh báo.");
      return;
    }

    setActionLoading(true);
    try {
      const res = await fetch(`/api/security/alerts/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          ...(action === "close" ? { note: closeNote.trim() } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data?.error?.message ?? "Không thể cập nhật cảnh báo.");
        return;
      }
      setItems((prev) => prev.map((it) => (it.id === id ? data.item : it)));
      if (action === "close") setCloseNote("");
      setFeedback("Đã cập nhật trạng thái cảnh báo.");
      router.refresh();
    } catch {
      setErrorMsg("Lỗi kết nối khi cập nhật cảnh báo.");
    } finally {
      setActionLoading(false);
    }
  }

  async function handleGenerateAiNote(id: string) {
    setErrorMsg(null);
    setFeedback(null);
    setAiLoading(true);
    try {
      const res = await fetch(`/api/security/alerts/${id}/note`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data?.error?.message ?? "Không thể tạo ghi chú AI.");
        return;
      }
      setItems((prev) =>
        prev.map((it) => (it.id === id ? { ...it, ai_note: data.ai_note } : it))
      );
      setFeedback(data.cached ? "Đã tải ghi chú AI đã lưu." : "Đã tạo ghi chú AI mới.");
    } catch {
      setErrorMsg("Lỗi kết nối khi tạo ghi chú AI.");
    } finally {
      setAiLoading(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-surface p-3">
        <select
          aria-label="Lọc theo trạng thái"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-line bg-bg px-3 py-1.5 text-sm"
        >
          <option value="all">Tất cả trạng thái</option>
          <option value="open">Đang mở</option>
          <option value="acknowledged">Đã tiếp nhận</option>
          <option value="closed">Đã đóng</option>
        </select>

        <select
          aria-label="Lọc theo mức độ"
          value={severityFilter}
          onChange={(e) => setSeverityFilter(e.target.value)}
          className="rounded-lg border border-line bg-bg px-3 py-1.5 text-sm"
        >
          <option value="all">Tất cả mức độ</option>
          <option value="high">Cao </option>
          <option value="medium">Trung bình </option>
          <option value="low">Thấp </option>
        </select>

        <span className="ml-auto text-xs text-ink-600">
          Hiển thị {filtered.length} / {items.length} cảnh báo
        </span>
      </div>

      {errorMsg && (
        <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">
          {errorMsg}
        </div>
      )}
      {feedback && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
          {feedback}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-5">
        <div className="lg:col-span-3 rounded-2xl border border-line bg-surface overflow-x-auto">
          {filtered.length === 0 ? (
            <p className="p-6 text-sm text-ink-600">Chưa có cảnh báo bảo mật nào.</p>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line bg-bg text-xs uppercase text-ink-600">
                <tr>
                  <th className="px-3 py-2.5">Mức độ</th>
                  <th className="px-3 py-2.5">Luật</th>
                  <th className="px-3 py-2.5">Đối tượng</th>
                  <th className="px-3 py-2.5">Sự kiện</th>
                  <th className="px-3 py-2.5">Trạng thái</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {filtered.map((item) => (
                  <tr
                    key={item.id}
                    id={`alert-${item.id}`}
                    onClick={() => setSelectedId(item.id)}
                    className={`cursor-pointer hover:bg-primary-50 ${
                      selected?.id === item.id ? "bg-primary-50" : ""
                    }`}
                  >
                    <td className="px-3 py-2.5">
                      <span
                        className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${
                          SEVERITY_BADGES[item.severity] ?? "bg-slate-100"
                        }`}
                      >
                        {displayLabel(item.severity)}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 font-medium text-ink-900">
                      {RULE_LABELS[item.rule_code] ?? item.rule_code}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-xs text-ink-600">
                      {item.subject_key}
                    </td>
                    <td className="px-3 py-2.5 text-ink-900">{item.event_count}</td>
                    <td className="px-3 py-2.5 text-xs text-ink-600">
                      {STATUS_LABELS[item.status] ?? item.status}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="lg:col-span-2 rounded-2xl border border-line bg-surface p-5 space-y-4">
          {!selected ? (
            <p className="text-sm text-ink-600">Chọn một cảnh báo để xem chi tiết.</p>
          ) : (
            <>
              <div className="border-b border-line pb-3">
                <h2 className="text-base font-bold text-plum-900">
                  {RULE_LABELS[selected.rule_code] ?? selected.rule_code}
                </h2>
                <p className="mt-1 text-xs text-ink-600">
                  Đối tượng (IP băm rút gọn): <code>{selected.subject_key}</code> •{" "}
                  {selected.event_count} sự kiện
                </p>
              </div>

              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-600">
                  Các bước xử lý
                </h3>
                <ul className="mt-2 space-y-1.5 text-sm text-ink-900">
                  {getPlaybookForRule(selected.rule_code).checklist_vi.map((step) => (
                    <li key={step} className="flex gap-2">
                      <span className="text-primary">•</span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-xl border border-primary-100 bg-primary-50 p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase text-plum-900">
                    Ghi chú AI (theo yêu cầu)
                  </span>
                  <button
                    type="button"
                    disabled={aiLoading}
                    onClick={() => handleGenerateAiNote(selected.id)}
                    className={`${secondaryButton} !min-h-11 !px-2.5 !py-1 !text-xs`}
                  >
                    {aiLoading ? "Đang tạo..." : "Tạo ghi chú AI"}
                  </button>
                </div>
                {selected.ai_note ? (
                  (() => {
                    const note = selected.ai_note as unknown as StoredSecurityAiNote;
                    return (
                      <div className="space-y-1.5 text-xs text-ink-900">
                        <p>{note.summary_vi}</p>
                        {note.degraded && (
                          <span className="inline-block rounded bg-amber-100 px-1.5 py-0.5 text-[11px] text-amber-900">
                            Chế độ dự phòng (mẫu)
                          </span>
                        )}
                        {Array.isArray(note.suggested_checks) && note.suggested_checks.length > 0 && (
                          <ul className="list-disc pl-4 text-ink-600">
                            {note.suggested_checks.map((slug) => (
                              <li key={slug}>{SUGGESTED_CHECK_LABELS[slug] ?? slug}</li>
                            ))}
                          </ul>
                        )}
                      </div>
                    );
                  })()
                ) : (
                  <p className="text-xs text-ink-600">
                    Chưa có ghi chú AI. Bấm nút để tạo từ số liệu tổng hợp.
                  </p>
                )}
              </div>

              <div className="space-y-2 border-t border-line pt-3">
                {selected.status === "open" && (
                  <button
                    type="button"
                    disabled={actionLoading}
                    onClick={() => handleStatusAction(selected.id, "acknowledge")}
                    className={`${secondaryButton} w-full`}
                  >
                    Xác nhận đã xem
                  </button>
                )}

                {(selected.status === "open" || selected.status === "acknowledged") && (
                  <div className="space-y-2">
                    <input
                      type="text"
                      value={closeNote}
                      onChange={(e) => setCloseNote(e.target.value)}
                      placeholder="Ghi chú đóng cảnh báo (tối thiểu 10 ký tự)"
                      className="w-full rounded-lg border border-line bg-bg px-3 py-2 text-xs"
                    />
                    <button
                      type="button"
                      disabled={actionLoading}
                      onClick={() => handleStatusAction(selected.id, "close")}
                      className={`${primaryButton} w-full`}
                    >
                      Đóng cảnh báo
                    </button>
                  </div>
                )}

                {selected.status === "closed" && (
                  <button
                    type="button"
                    disabled={actionLoading}
                    onClick={() => handleStatusAction(selected.id, "reopen")}
                    className={`${secondaryButton} w-full`}
                  >
                    Mở lại cảnh báo
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
