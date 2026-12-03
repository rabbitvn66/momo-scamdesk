"use client";

import Link from "next/link";
import { use, useCallback, useEffect, useState } from "react";
import { z } from "zod";

const ViewSchema = z.object({
  case_id: z.string().uuid(), reference: z.string(), submitted_at: z.string(),
  status: z.string(), planned_amount_vnd: z.number().nullable(), level: z.string(),
  sent_feedback: z.object({ content: z.string(), sent_at: z.string(), author: z.string() }).nullable(),
  guidance: z.string(), is_synthetic: z.literal(true),
});
type View = z.infer<typeof ViewSchema>;

const statusLabels: Record<string, string> = {
  needs_confirmation: "Chờ chuyên viên xác nhận", ready: "Đã xác nhận thông tin",
  in_progress: "Chuyên viên đang xử lý", closed: "Đã hoàn tất", degraded: "Cần kiểm tra thủ công",
};

export default function PrecheckCasePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [view, setView] = useState<View | null>(null);
  const [missingToken, setMissingToken] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    const token = sessionStorage.getItem(`case:${id}`);
    if (!token) { setMissingToken(true); setLoading(false); return; }
    setLoading(true); setError("");
    try {
      const response = await fetch(`/api/precheck/referrals/${id}`, { headers: { "x-case-token": token }, cache: "no-store" });
      if (!response.ok) throw new Error(response.status === 404 ? "Không tìm thấy hồ sơ hoặc phiên truy cập đã mất." : "Không tải được tiến độ. Vui lòng thử lại.");
      setView(ViewSchema.parse(await response.json()));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Không tải được tiến độ.");
    } finally { setLoading(false); }
  }, [id]);
  useEffect(() => { void load(); }, [load]);

  return <main className="mx-auto max-w-2xl space-y-5 px-4 py-10 sm:px-6">
    <Link href="/precheck" className="text-sm font-semibold text-primary underline">Về kiểm tra chuyển tiền</Link>
    <h1 className="text-2xl font-bold text-plum-900">Tiến độ hồ sơ kiểm tra chuyển tiền</h1>
    <p className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm">MÔ PHỎNG — không có giao dịch thật hoặc kết nối ngân hàng.</p>
    {missingToken && <p role="alert">Phiên truy cập hồ sơ đã mất. Mã HS chỉ là mã tham chiếu, không thể dùng để lấy lại quyền xem.</p>}
    {loading && <p role="status">Đang tải tiến độ...</p>}
    {error && <div role="alert" className="rounded-xl border border-danger bg-danger-bg p-4"><p>{error}</p><button type="button" onClick={() => void load()} className="mt-2 font-semibold underline">Thử lại</button></div>}
    {view && <section className="space-y-3 rounded-2xl border border-line bg-surface p-5">
      <p>Mã hồ sơ: <strong>{view.reference}</strong></p>
      <p>Gửi lúc: {new Date(view.submitted_at).toLocaleString("vi-VN")}</p>
      <p>Trạng thái: <strong>{statusLabels[view.status] ?? "Đang xử lý"}</strong></p>
      <p>Số tiền dự kiến: {view.planned_amount_vnd == null ? "Chưa có" : new Intl.NumberFormat("vi-VN").format(view.planned_amount_vnd) + " VND"}</p>
      <p className="rounded-xl bg-amber-50 p-3 text-amber-950">{view.guidance}</p>
      <button type="button" onClick={() => void load()} className="font-semibold text-primary underline">Tải lại tiến độ</button>
      <div className="border-t border-line pt-4">
        <h2 className="text-lg font-bold text-plum-900">Phản hồi của chuyên viên</h2>
        {view.sent_feedback ? <div className="mt-2 space-y-2"><p className="whitespace-pre-wrap">{view.sent_feedback.content}</p><p className="text-sm text-ink-600">{view.sent_feedback.author} · {new Date(view.sent_feedback.sent_at).toLocaleString("vi-VN")}</p></div> : <p className="mt-2 text-sm text-ink-600">Chưa có phản hồi được gửi. Bản nháp của chuyên viên không hiển thị tại đây.</p>}
      </div>
    </section>}
  </main>;
}
