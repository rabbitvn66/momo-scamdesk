"use client";

import { useResultFocus } from "@/lib/client/use-result-focus";

import { z } from "zod";
import { fetchClient, readClientJson } from "@/lib/client/json";
import { useState } from "react";
import { primaryButton } from "@/components/ui/button-styles";

export function SecurityReportForm() {
  const [category, setCategory] = useState("vulnerability");
  const [area, setArea] = useState("report_page");
  const [severity, setSeverity] = useState("medium");
  const [description, setDescription] = useState("");
  const [website, setWebsite] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [reference, setReference] = useState<string | null>(null);
  const focusResult = useResultFocus(reference || errorMsg);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (loading) return;
    setErrorMsg(null);
    setReference(null);

    if (description.trim().length < 20) {
      setErrorMsg("Mô tả sự cố phải có ít nhất 20 ký tự.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetchClient("/api/security/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category,
          area,
          reporter_severity: severity,
          description,
          website,
        }),
      });
      const data = await readClientJson(res, z.object({ reference: z.string().min(1) }));
      setReference(data.reference);
      setDescription("");
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : "Lỗi kết nối khi gửi báo cáo sự cố.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-4 rounded-2xl border border-line bg-surface p-5 shadow-sm md:p-6"
    >
      <div className="grid gap-4 sm:grid-cols-3">
        <div>
          <label htmlFor="sec-category" className="block text-sm font-medium text-plum-900">
            Loại sự cố
          </label>
          <select
            id="sec-category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="mt-1 w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm"
          >
            <option value="vulnerability">Lỗ hổng kỹ thuật</option>
            <option value="suspicious_activity">Hoạt động đáng ngờ</option>
            <option value="data_exposure">Nguy cơ lộ dữ liệu</option>
            <option value="abuse">Lạm dụng hệ thống</option>
            <option value="other">Khác</option>
          </select>
        </div>

        <div>
          <label htmlFor="sec-area" className="block text-sm font-medium text-plum-900">
            Khu vực
          </label>
          <select
            id="sec-area"
            value={area}
            onChange={(e) => setArea(e.target.value)}
            className="mt-1 w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm"
          >
            <option value="report_page">Trang báo cáo (/report)</option>
            <option value="precheck">Mô phỏng chuyển tiền (/precheck)</option>
            <option value="alerts">Cảnh báo (/alerts)</option>
            <option value="analyst_area">Khu vực Analyst</option>
            <option value="api">API</option>
            <option value="other">Khác</option>
          </select>
        </div>

        <div>
          <label htmlFor="sec-severity" className="block text-sm font-medium text-plum-900">
            Mức tự đánh giá
          </label>
          <select
            id="sec-severity"
            value={severity}
            onChange={(e) => setSeverity(e.target.value)}
            className="mt-1 w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm"
          >
            <option value="low">Thấp</option>
            <option value="medium">Trung bình</option>
            <option value="high">Cao</option>
          </select>
        </div>
      </div>

      <div>
        <div className="flex items-center justify-between">
          <label htmlFor="sec-description" className="block text-sm font-medium text-plum-900">
            Mô tả sự cố (20–1000 ký tự) <span className="text-rose-600">*</span>
          </label>
          <span className="text-xs text-ink-600">{description.length}/1000</span>
        </div>
        <textarea
          id="sec-description"
          required
          minLength={20}
          maxLength={1000}
          rows={5}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Mô tả ngắn gọn vấn đề kỹ thuật hoặc hành vi đáng ngờ trên ScamDesk demo. Không dán mật khẩu, API key, token hay dữ liệu cá nhân."
          className="mt-1 w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm text-ink-900 focus:border-primary focus:outline-none"
        />
      </div>

      {/* Honeypot field */}
      <div className="pointer-events-none fixed -left-[9999px] h-0 w-0 overflow-hidden" aria-hidden="true">
        <label htmlFor="sec-website">Website</label>
        <input
          id="sec-website"
          name="website"
          type="text"
          tabIndex={-1}
          autoComplete="off"
          value={website}
          onChange={(e) => setWebsite(e.target.value)}
        />
      </div>

      {errorMsg && (
        <div ref={focusResult} tabIndex={-1} role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">
          {errorMsg}
        </div>
      )}

      {reference && (
        <div ref={focusResult} tabIndex={-1} aria-live="polite" role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
          Đã ghi nhận; không có phản hồi tự động hay cam kết xử lý. Mã tham chiếu:{" "}
          <strong className="font-mono">{reference}</strong>
        </div>
      )}

      <button type="submit" disabled={loading} className={primaryButton}>
        {loading ? "Đang gửi..." : "Gửi báo cáo sự cố"}
      </button>
    </form>
  );
}
