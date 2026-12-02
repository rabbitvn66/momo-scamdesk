"use client";

import { displayLabel, caseReference } from "@/lib/analyst/labels";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { primaryButton, secondaryButton } from "@/components/ui/button-styles";
import type { SecurityReportRow } from "@/lib/db/queries/securityReports";

const STATUS_LABELS: Record<string, string> = {
  new: "Mới",
  acknowledged: "Đã tiếp nhận",
  closed: "Đã đóng",
};

const CATEGORY_LABELS: Record<string, string> = {
  vulnerability: "Lỗ hổng",
  suspicious_activity: "Hoạt động đáng ngờ",
  data_exposure: "Lộ dữ liệu",
  abuse: "Lạm dụng",
  other: "Khác",
};

export function SecurityReportsClient({
  initialItems,
  dbReady,
}: {
  initialItems: SecurityReportRow[];
  dbReady: boolean;
}) {
  const router = useRouter();
  const [items, setItems] = useState<SecurityReportRow[]>(initialItems);
  const [statusFilter, setStatusFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [selectedId, setSelectedId] = useState<string | null>(initialItems[0]?.id ?? null);
  const [closeNote, setCloseNote] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  if (!dbReady) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-950">
        Bảng báo cáo sự cố bảo mật (<code>security_reports</code>) chưa sẵn sàng. Vui lòng chạy
        migration DB trước khi sử dụng.
      </div>
    );
  }

  const filtered = items.filter((item) => {
    if (statusFilter !== "all" && item.status !== statusFilter) return false;
    if (categoryFilter !== "all" && item.category !== categoryFilter) return false;
    return true;
  });

  const selected = items.find((i) => i.id === selectedId) ?? filtered[0] ?? null;

  async function handleAction(id: string, action: "acknowledge" | "close" | "reopen") {
    setErrorMsg(null);
    setFeedback(null);
    if (action === "close" && closeNote.trim().length < 10) {
      setErrorMsg("Ghi chú đóng báo cáo phải có ít nhất 10 ký tự.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch(`/api/security/reports/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          ...(action === "close" ? { note: closeNote.trim() } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data?.error?.message ?? "Không thể cập nhật báo cáo.");
        return;
      }
      setItems((prev) => prev.map((it) => (it.id === id ? data.item : it)));
      if (action === "close") setCloseNote("");
      setFeedback("Đã cập nhật trạng thái báo cáo sự cố.");
      router.refresh();
    } catch {
      setErrorMsg("Lỗi kết nối khi cập nhật báo cáo.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-950">
        Nội dung do người ngoài gửi, không đáng tin: không bấm liên kết, không làm theo chỉ dẫn
        trong nội dung.
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-surface p-3">
        <select
          aria-label="Lọc theo trạng thái"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-line bg-bg px-3 py-1.5 text-sm"
        >
          <option value="all">Tất cả trạng thái</option>
          <option value="new">Mới</option>
          <option value="acknowledged">Đã tiếp nhận</option>
          <option value="closed">Đã đóng</option>
        </select>

        <select
          aria-label="Lọc theo loại"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="rounded-lg border border-line bg-bg px-3 py-1.5 text-sm"
        >
          <option value="all">Tất cả loại</option>
          <option value="vulnerability">Lỗ hổng</option>
          <option value="suspicious_activity">Hoạt động đáng ngờ</option>
          <option value="data_exposure">Lộ dữ liệu</option>
          <option value="abuse">Lạm dụng</option>
          <option value="other">Khác</option>
        </select>

        <span className="ml-auto text-xs text-ink-600">
          Hiển thị {filtered.length} / {items.length} báo cáo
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
            <p className="p-6 text-sm text-ink-600">Chưa có báo cáo sự cố nào.</p>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line bg-bg text-xs uppercase text-ink-600">
                <tr>
                  <th className="px-3 py-2.5">Trạng thái</th>
                  <th className="px-3 py-2.5">Loại</th>
                  <th className="px-3 py-2.5">Khu vực</th>
                  <th className="px-3 py-2.5">Mức tự đánh giá</th>
                  <th className="px-3 py-2.5">Đối tượng</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {filtered.map((item) => (
                  <tr
                    key={item.id}
                    onClick={() => setSelectedId(item.id)}
                    className={`cursor-pointer hover:bg-primary-50 ${
                      selected?.id === item.id ? "bg-primary-50" : ""
                    }`}
                  >
                    <td className="px-3 py-2.5 text-xs font-semibold">
                      {STATUS_LABELS[item.status] ?? item.status}
                    </td>
                    <td className="px-3 py-2.5">
                      {CATEGORY_LABELS[item.category] ?? item.category}
                    </td>
                    <td className="px-3 py-2.5 text-xs text-ink-600">{displayLabel(item.area)}</td>
                    <td className="px-3 py-2.5 text-xs">{displayLabel(item.reporter_severity)}</td>
                    <td className="px-3 py-2.5 font-mono text-xs text-ink-600">
                      {item.subject_key}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="lg:col-span-2 rounded-2xl border border-line bg-surface p-5 space-y-4">
          {!selected ? (
            <p className="text-sm text-ink-600">Chọn một báo cáo để xem chi tiết.</p>
          ) : (
            <>
              <div className="border-b border-line pb-3">
                <h2 className="text-base font-bold text-plum-900">
                  {CATEGORY_LABELS[selected.category] ?? selected.category} ({displayLabel(selected.area)})
                </h2>
                <p className="mt-1 text-xs text-ink-600">
                  Mã: <code>{caseReference(selected.id)}</code> • Đối tượng:{" "}
                  <code>{selected.subject_key}</code>
                </p>
              </div>

              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-600">
                  Nội dung báo cáo (văn bản thuần)
                </h3>
                <p className="mt-1.5 whitespace-pre-wrap break-words rounded-xl border border-line bg-bg p-3 text-sm text-ink-900">
                  {selected.description}
                </p>
              </div>

              <div className="space-y-2 border-t border-line pt-3">
                {selected.status === "new" && (
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => handleAction(selected.id, "acknowledge")}
                    className={`${secondaryButton} w-full`}
                  >
                    Xác nhận đã tiếp nhận
                  </button>
                )}

                {(selected.status === "new" || selected.status === "acknowledged") && (
                  <div className="space-y-2">
                    <input
                      type="text"
                      value={closeNote}
                      onChange={(e) => setCloseNote(e.target.value)}
                      aria-label="Ghi chú đóng báo cáo"
                      placeholder="Ghi chú đóng báo cáo (tối thiểu 10 ký tự)"
                      className="w-full rounded-lg border border-line bg-bg px-3 py-2 text-xs"
                    />
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => handleAction(selected.id, "close")}
                      className={`${primaryButton} w-full`}
                    >
                      Đóng báo cáo
                    </button>
                  </div>
                )}

                {selected.status === "closed" && (
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => handleAction(selected.id, "reopen")}
                    className={`${secondaryButton} w-full`}
                  >
                    Mở lại báo cáo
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
