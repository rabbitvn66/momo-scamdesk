"use client";

import { useCallback, useEffect, useState } from "react";
import { z } from "zod";
import { primaryButton, secondaryButton } from "@/components/ui/button-styles";

const FeedbackSchema = z.object({ version: z.string().uuid(), content: z.string(), author: z.string(), saved_at: z.string() });
const DataSchema = z.object({
  referral: z.object({ submitted_at: z.string(), level: z.string(), score: z.number(),
    signal_codes: z.array(z.string()), config_version: z.string(), intel_available: z.boolean(), amount_is_planned: z.literal(true) }).nullable(),
  feedback: z.object({ draft: FeedbackSchema.nullable(), sent: FeedbackSchema.nullable() }).nullable(),
});
type Data = z.infer<typeof DataSchema>;

export function ReferralFeedbackPanel({ caseId }: { caseId: string }) {
  const [data, setData] = useState<Data | null>(null);
  const [content, setContent] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch(`/api/cases/${caseId}/referral`, { cache: "no-store" });
      if (!response.ok) throw new Error("Không tải được yêu cầu kiểm tra chuyển tiền.");
      const next = DataSchema.parse(await response.json());
      setData(next);
      setContent(next.feedback?.draft?.content ?? "");
      setError("");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Không tải được yêu cầu."); }
    finally { setLoading(false); }
  }, [caseId]);
  useEffect(() => { void load(); }, [load]);

  async function submit(action: "draft" | "send") {
    setBusy(true); setError(""); setNotice("");
    try {
      const response = await fetch(`/api/cases/${caseId}/feedback`, {
        method: "POST", cache: "no-store", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, expected_version: data?.feedback?.draft?.version ?? null,
          content: action === "draft" ? content : null }),
      });
      const body: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const parsed = z.object({ error: z.object({ message: z.string() }) }).safeParse(body);
        throw new Error(parsed.success ? parsed.data.error.message : "Không lưu được phản hồi.");
      }
      setConfirmOpen(false);
      await load();
      setNotice(action === "send" ? "Đã gửi khuyến nghị cho người dùng và ghi nhật ký." : "Đã lưu bản nháp; người dùng chưa thấy nội dung này.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Không lưu được phản hồi."); }
    finally { setBusy(false); }
  }

  if (loading && !data) return <p role="status">Đang tải yêu cầu xem xét...</p>;
  if (!data?.referral) return error ? <p role="alert">{error}</p> : null;
  const draft = data.feedback?.draft;
  const sent = data.feedback?.sent;
  return <section className="space-y-4 rounded-2xl border border-primary-100 bg-surface p-5" data-testid="referral-feedback-panel">
    <h2 className="text-lg font-bold text-plum-900">Yêu cầu kiểm tra chuyển tiền · phản hồi người gửi</h2>
    <p className="text-sm">Gửi lúc {new Date(data.referral.submitted_at).toLocaleString("vi-VN")}. Số tiền trong hồ sơ là dự kiến; chưa xác nhận giao dịch đã xảy ra.</p>
    <p className="text-sm">Mức rủi ro lúc kiểm tra: <strong>{data.referral.level === "high" ? "Cao" : "Trung bình"} ({data.referral.score} điểm)</strong></p>
    <p className="text-sm">Tín hiệu: {data.referral.signal_codes.join(", ") || "Không có"}. Các định danh đang chờ xác nhận ở phần hồ sơ bên dưới.</p>
    {sent ? <div className="rounded-xl border border-success p-4"><h3 className="font-semibold">Đã gửi cho người dùng</h3><p className="whitespace-pre-wrap">{sent.content}</p><p className="text-xs">{sent.author} · {new Date(sent.saved_at).toLocaleString("vi-VN")}</p></div> : <>
      <label className="block text-sm font-semibold" htmlFor="referral-feedback">Khuyến nghị cho người gửi</label>
      <textarea id="referral-feedback" rows={5} maxLength={3000} value={content} onChange={event => { setContent(event.target.value); setConfirmOpen(false); }}
        className="w-full rounded-xl border border-line p-3 text-sm" placeholder="Nêu điều đã kiểm tra, điều chưa chắc chắn và bước xác minh an toàn." />
      <p className="text-xs text-ink-600">Không cam kết giao dịch an toàn, thu hồi tiền hay tự động chặn giao dịch.</p>
      {draft && <p className="text-xs text-ink-600">Bản nháp lưu lúc {new Date(draft.saved_at).toLocaleString("vi-VN")} bởi {draft.author}. Chỉ chuyên viên xem được.</p>}
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={busy || content.trim().length < 20} onClick={() => void submit("draft")} className={secondaryButton}>Lưu bản nháp</button>
        <button type="button" disabled={busy || !draft || content !== draft.content} onClick={() => setConfirmOpen(true)} className={primaryButton}>Kiểm tra trước khi gửi</button>
        <button type="button" disabled={busy} onClick={() => void load()} className={secondaryButton}>Tải lại phản hồi</button>
      </div>
      {confirmOpen && draft && <div className="space-y-2 rounded-xl border border-warning bg-warning-bg p-4" role="group" aria-label="Xác nhận gửi phản hồi">
        <h3 className="font-bold">Xác nhận gửi cho người dùng?</h3>
        <p className="whitespace-pre-wrap text-sm">{draft.content}</p>
        <p className="text-xs">Sau khi gửi, bản phản hồi này không thể bị ghi đè âm thầm.</p>
        <button type="button" disabled={busy} onClick={() => void submit("send")} className={primaryButton}>Xác nhận gửi phản hồi</button>
      </div>}
    </>}
    {error && <p role="alert" className="text-danger">{error}</p>}
    {notice && <p role="status" className="text-success">{notice}</p>}
  </section>;
}
