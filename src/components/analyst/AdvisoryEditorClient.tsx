"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { AdvisoryRow } from "@/lib/db/queries/advisories";
import type { AdvisoryContent } from "@/lib/advisories/content";
import { displayLabel } from "@/lib/analyst/labels";
import { AdvisoryContentSchema, editableAdvisoryContent } from "@/lib/advisories/content";
import { APPROVED_ADVISORY_IMAGES, editorialIssue, isApprovedAdvisoryImage } from "@/lib/advisories/editorial";
import { AdvisoryCover } from "@/components/alerts/AdvisoryCover";
import { ADVISORY_LEVERS, ADVISORY_LEVER_SLUGS } from "@/lib/advisories/levers";
import { lintAdvisoryContent, lintAdvisoryTitle } from "@/lib/advisories/lint";
import { AdvisoryCard } from "@/components/alerts/AdvisoryCard";
import { primaryButton, secondaryButton } from "@/components/ui/button-styles";

export function AdvisoryEditorClient({ initialItem }: { initialItem: AdvisoryRow }) {
  const router = useRouter();
  const [item, setItem] = useState<AdvisoryRow>(initialItem);
  const [title, setTitle] = useState(initialItem.title);
  const [content, setContent] = useState<AdvisoryContent>(
    editableAdvisoryContent(initialItem.content, initialItem.origin)
  );
  const [reviewNote, setReviewNote] = useState(initialItem.review_note ?? "");
  const [confirmNoIds, setConfirmNoIds] = useState(false);
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const active = useRef(false);
  const contentValid = AdvisoryContentSchema.safeParse(content);
  const lintIssues = [...lintAdvisoryContent(content), ...lintAdvisoryTitle(title)];
  const issue = contentValid.success ? editorialIssue(item.origin, contentValid.data, item.sources) : "Nội dung chưa đúng giới hạn hoặc số mục yêu cầu.";
  const expectedVersion = () => new Date(item.updated_at).toISOString();
  const editable = item.status === "suggested" || item.status === "draft";
  const dirty = title !== item.title || JSON.stringify(content) !== JSON.stringify(editableAdvisoryContent(item.content, item.origin));
  const legacyContent = !AdvisoryContentSchema.safeParse(item.content).success;
  const aiMeta = item.ai_meta as { degraded?: boolean; edited_by_analyst?: boolean } | null;
  const canSave = editable && !issue && lintIssues.length === 0 && title.trim().length >= 5 && title.trim().length <= 160 && reviewNote.trim().length <= 500;
  const canPublish = canSave && item.status === "draft" && !dirty && confirmNoIds && reviewNote.trim().length >= 10;

  async function handleSave() {
    if (active.current || !canSave) return;
    active.current = true;
    setErr(null);
    setMsg(null);
    setLoading(true);
    try {
      const res = await fetch(`/api/advisories/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, content, review_note: reviewNote, expected_updated_at: expectedVersion() }),
      });
      const data = await res.json();
      if (!res.ok || data?.item?.id !== item.id || data.item.status !== "draft") {
        setErr(data?.error?.message ?? "Không thể xác nhận đã lưu bản nháp.");
        return;
      }
      setItem(data.item);
      setTitle(data.item.title);
      setContent(editableAdvisoryContent(data.item.content, data.item.origin));
      setConfirmNoIds(false);
      setMsg("Đã lưu bản nháp. Kiểm tra lại nội dung trước khi xuất bản.");
      router.refresh();
    } catch {
      setErr("Không thể kết nối hoặc xác nhận kết quả. Tải lại trang trước khi thử lại.");
    } finally {
      active.current = false;
      setLoading(false);
    }
  }

  async function handleAiDraft() {
    if (active.current || !editable || dirty || item.origin === "news") return;
    active.current = true;
    setErr(null);
    setMsg(null);
    setLoading(true);
    try {
      const res = await fetch(`/api/advisories/${item.id}/draft`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ expected_updated_at: expectedVersion() }) });
      const data = await res.json();
      if (!res.ok || data?.item?.id !== item.id || data.item.status !== "draft") {
        setErr(data?.error?.message ?? "Không thể xác nhận đã lưu bản nháp AI.");
        return;
      }
      setItem(data.item);
      setTitle(data.item.title);
      setContent(editableAdvisoryContent(data.item.content, data.item.origin));
      setConfirmNoIds(false);
      setMsg(data.item.ai_meta?.degraded ? "Đã lưu bản nháp từ khung mẫu dự phòng." : "Đã lưu bản nháp do AI hỗ trợ soạn.");
    } catch {
      setErr("Không thể kết nối hoặc xác nhận kết quả. Tải lại trang trước khi thử lại.");
    } finally {
      active.current = false;
      setLoading(false);
    }
  }

  async function handlePublish() {
    if (active.current || !canPublish) return;
    active.current = true;
    setErr(null);
    setMsg(null);
    setLoading(true);
    try {
      const res = await fetch(`/api/advisories/${item.id}/publish`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          confirm_no_identifiers: confirmNoIds,
          expected_updated_at: expectedVersion(),
          review_note: reviewNote,
        }),
      });
      const data = await res.json();
      if (!res.ok || data?.item?.id !== item.id || data.item.status !== "published") {
        setErr(data?.error?.message ?? "Không thể xác nhận đã xuất bản.");
        return;
      }
      setItem(data.item);
      setMsg("Đã xuất bản cảnh báo.");
      router.refresh();
    } catch {
      setErr("Không thể kết nối hoặc xác nhận kết quả. Tải lại trang trước khi thử lại.");
    } finally {
      active.current = false;
      setLoading(false);
    }
  }

  async function handleDisposition(action: "archive" | "reject") {
    if (active.current || dirty || (action === "archive" ? item.status !== "published" : !editable || reviewNote.trim().length < 10 || reviewNote.trim().length > 500)) return;
    active.current = true;
    setErr(null); setMsg(null); setLoading(true);
    try {
      const res = await fetch(`/api/advisories/${item.id}/${action}`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ expected_updated_at: expectedVersion(), ...(action === "reject" ? { reason: reviewNote } : {}) }),
      });
      const data = await res.json();
      if (!res.ok || data?.item?.id !== item.id || data.item.status !== (action === "archive" ? "archived" : "rejected")) {
        setErr(data?.error?.message ?? "Không thể xác nhận thay đổi trạng thái."); return;
      }
      setItem(data.item); setTitle(data.item.title); setContent(editableAdvisoryContent(data.item.content, data.item.origin));
      setConfirmNoIds(false);
      setMsg(action === "archive" ? "Đã thu hồi bản tin và lưu nhật ký." : "Đã từ chối bản tin và lưu nhật ký.");
      router.refresh();
    } catch { setErr("Không thể xác nhận kết quả. Tải lại trang trước khi thử lại."); }
    finally { active.current = false; setLoading(false); }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-4 rounded-2xl border border-line bg-surface p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold uppercase text-ink-600">
            Trạng thái: {displayLabel(item.status)}
          </span>
          <button
            type="button"
            disabled={loading || !editable || item.origin === "news" || dirty}
            onClick={handleAiDraft}
            className={`${secondaryButton} !min-h-8 !px-3 !py-1 !text-xs`}
          >
            Soạn bản nháp bằng AI
          </button>
        </div>

        {item.origin === "news" && <p className="text-xs text-ink-600">Tin tham khảo đã biên tập theo nguồn báo chí; không dùng AI tổng hợp để thay thế nội dung nguồn.</p>}
        {legacyContent && <p role="alert" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">Nội dung cũ chưa đúng định dạng. Hãy rà soát các trường và lưu lại bản nháp.</p>}
        {aiMeta && <p className="text-xs text-ink-600">{aiMeta.degraded ? "Nguồn soạn: khung mẫu dự phòng" : "Nguồn soạn: AI hỗ trợ"}{aiMeta.edited_by_analyst ? " · Đã biên tập lại bởi chuyên viên" : ""}</p>}
        <fieldset disabled={loading || !editable} className="space-y-4">
        <label className="block text-sm font-medium">
          Tiêu đề
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="mt-1 w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm"
          />
        </label>

        <div className="space-y-2 rounded-xl border border-line bg-bg p-3">
          <label htmlFor="advisory-image" className="block text-sm font-medium">Ảnh tư liệu đã kiểm tra giấy phép</label>
          <select id="advisory-image" value={content.image?.path ?? ""} onChange={event => {
            const selected = APPROVED_ADVISORY_IMAGES.find(image => image.path === event.target.value);
            setContent({ ...content, image: selected });
          }} className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm">
            <option value="">Không dùng ảnh</option>
            {APPROVED_ADVISORY_IMAGES.map(image => <option key={image.path} value={image.path}>{image.alt} · {image.license}</option>)}
          </select>
          {content.image && !isApprovedAdvisoryImage(content.image) && <p role="alert" className="text-xs text-rose-800">Ảnh cũ không còn trong danh mục được duyệt. Hãy đổi hoặc bỏ ảnh trước khi lưu.</p>}
          <AdvisoryCover image={content.image} />
          <p className="text-xs text-ink-600">Ảnh chỉ minh họa chủ đề, không phải bằng chứng của vụ việc.</p>
        </div>

        <label className="block text-sm font-medium">
          Câu mở
          <input
            type="text"
            value={content.hook}
            onChange={(e) => setContent({ ...content, hook: e.target.value })}
            className="mt-1 w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm"
          />
        </label>

        <label className="block text-sm font-medium">
          {item.origin === "news" ? "Tóm tắt nguồn báo chí" : "Câu chuyện tổng hợp"}
          <textarea
            rows={3}
            value={content.story}
            onChange={(e) => setContent({ ...content, story: e.target.value })}
            className="mt-1 w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm"
          />
        </label>

        <label className="block text-sm font-medium">
          Khoảnh khắc dừng lại
          <input
            type="text"
            value={content.stop_moment}
            onChange={(e) => setContent({ ...content, stop_moment: e.target.value })}
            className="mt-1 w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm"
          />
        </label>

        {(["how_they_manipulate", "if_happened", "reassurance"] as const).map((key) => <label key={key} className="block text-sm font-medium">{key === "how_they_manipulate" ? "Cách tác động tâm lý" : key === "if_happened" ? "Nếu đã gặp sự cố" : "Lời nhắn hỗ trợ"}<textarea rows={3} value={content[key]} onChange={e => setContent({...content, [key]:e.target.value})} className="mt-1 w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm" /></label>)}
        {(["warning_signs", "safe_script"] as const).map(key => <label key={key} className="block text-sm font-medium">{key === "warning_signs" ? "Dấu hiệu nhận biết (mỗi dòng một mục)" : "Câu trả lời an toàn (mỗi dòng một mục)"}<textarea rows={4} value={content[key].join("\n")} onChange={e=>setContent({...content,[key]:e.target.value.split("\n")})} className="mt-1 w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm" /></label>)}
        <fieldset className="space-y-2"><legend className="text-sm font-medium">Yếu tố tác động tâm lý (1–3)</legend>{ADVISORY_LEVER_SLUGS.map(slug => <label key={slug} className="flex items-center gap-2 text-xs"><input type="checkbox" checked={content.levers.includes(slug)} disabled={!content.levers.includes(slug) && content.levers.length >= 3} onChange={ev => setContent({...content, levers: ev.target.checked ? [...content.levers, slug] : content.levers.filter(x => x !== slug)})} />{ADVISORY_LEVERS[slug].label_vi}</label>)}</fieldset>
        {issue && <p role="alert" className="text-xs text-rose-800">{issue}</p>}
        {lintIssues.length > 0 && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
            <p className="font-semibold">Lỗi kiểm tra an toàn ({lintIssues.length}):</p>
            <ul className="mt-1 list-disc pl-4">
              {lintIssues.map((iss, i) => (
                <li key={i}>
                  {displayLabel(iss.field.replace(/\[\d+\]$/, ""))}: {iss.message_vi}
                </li>
              ))}
            </ul>
          </div>
        )}

        <label className="block text-sm font-medium">
          Ghi chú duyệt (tối thiểu 10 ký tự để xuất bản)
          <input
            type="text"
            value={reviewNote}
            onChange={(e) => setReviewNote(e.target.value)}
            className="mt-1 w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm"
          />
        </label>

        <label className="flex items-center gap-2 text-xs text-ink-900">
          <input
            type="checkbox"
            checked={confirmNoIds}
            onChange={(e) => setConfirmNoIds(e.target.checked)}
            className="size-4 accent-primary"
          />
          Tôi xác nhận đã đối chiếu nguồn, nội dung và không lộ danh tính/định danh
        </label>
        </fieldset>
        {dirty && <p role="status" className="text-xs text-ink-600">Có nội dung chưa lưu. Lưu bản nháp rồi kiểm tra lại trước khi xuất bản.</p>}

        {err && (
          <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-2 text-xs text-rose-800">
            {err}
          </p>
        )}
        {msg && (
          <p className="rounded-lg border border-emerald-200 bg-emerald-50 p-2 text-xs text-emerald-900">
            {msg}
          </p>
        )}

        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={loading || !canSave} onClick={handleSave} className={secondaryButton}>
            Lưu
          </button>
          <button
            type="button"
            disabled={loading || !canPublish}
            onClick={handlePublish}
            className={`${primaryButton} disabled:opacity-50`}
          >
            Xuất bản
          </button>
          {editable && <button type="button" disabled={loading || dirty || reviewNote.trim().length < 10 || reviewNote.trim().length > 500} onClick={()=>void handleDisposition("reject")} className={secondaryButton}>Từ chối (dùng ghi chú làm lý do)</button>}
          {item.status === "published" && <button type="button" disabled={loading || dirty} onClick={()=>void handleDisposition("archive")} className={secondaryButton}>Thu hồi bản tin</button>}
        </div>
      </div>

      <div>
        <h2 className="mb-3 text-sm font-bold text-plum-900">Xem như người dùng thấy</h2>
        {!contentValid.success ? <p className="text-sm text-ink-600">Hoàn thiện nội dung hợp lệ để xem trước.</p> : <AdvisoryCard
          expanded
          item={{
            title,
            category: item.category,
            origin: item.origin,
            content,
            sources: Array.isArray(item.sources)
              ? (item.sources as Array<{ name: string; url: string; published_at?: string }>)
              : null,
            evidence: item.evidence as { total?: number; window_days?: number } | null,
            published_at: item.published_at ? new Date(item.published_at).toISOString() : null,
          }}
        />}
      </div>
    </div>
  );
}
