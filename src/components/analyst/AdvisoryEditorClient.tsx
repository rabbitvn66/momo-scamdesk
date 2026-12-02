"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { AdvisoryRow } from "@/lib/db/queries/advisories";
import type { AdvisoryContent } from "@/lib/advisories/content";
import { displayLabel } from "@/lib/analyst/labels";
import { lintAdvisoryContent } from "@/lib/advisories/lint";
import { AdvisoryCard } from "@/components/alerts/AdvisoryCard";
import { primaryButton, secondaryButton } from "@/components/ui/button-styles";

export function AdvisoryEditorClient({ initialItem }: { initialItem: AdvisoryRow }) {
  const router = useRouter();
  const [item, setItem] = useState<AdvisoryRow>(initialItem);
  const [title, setTitle] = useState(initialItem.title);
  const [content, setContent] = useState<AdvisoryContent>(
    initialItem.content as unknown as AdvisoryContent
  );
  const [reviewNote, setReviewNote] = useState(initialItem.review_note ?? "");
  const [confirmNoIds, setConfirmNoIds] = useState(false);
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const lintIssues = lintAdvisoryContent(content);

  async function handleSave() {
    setErr(null);
    setMsg(null);
    setLoading(true);
    try {
      const res = await fetch(`/api/advisories/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, content, review_note: reviewNote }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErr(data?.error?.message ?? "Không thể lưu.");
        return;
      }
      setItem(data.item);
      setMsg("Đã lưu bản nháp.");
      router.refresh();
    } finally {
      setLoading(false);
    }
  }

  async function handleAiDraft() {
    setErr(null);
    setMsg(null);
    setLoading(true);
    try {
      const res = await fetch(`/api/advisories/${item.id}/draft`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) {
        setErr(data?.error?.message ?? "Không thể soạn bản nháp AI.");
        return;
      }
      setItem(data.item);
      setContent(data.item.content as AdvisoryContent);
      setMsg("Đã soạn bản nháp bằng AI (hoặc mẫu dự phòng).");
    } finally {
      setLoading(false);
    }
  }

  async function handlePublish() {
    setErr(null);
    setMsg(null);
    setLoading(true);
    try {
      const res = await fetch(`/api/advisories/${item.id}/publish`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          confirm_no_identifiers: confirmNoIds,
          review_note: reviewNote,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErr(data?.error?.message ?? "Không thể xuất bản.");
        return;
      }
      setItem(data.item);
      setMsg("Đã xuất bản cảnh báo.");
      router.refresh();
    } finally {
      setLoading(false);
    }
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
            disabled={loading}
            onClick={handleAiDraft}
            className={`${secondaryButton} !min-h-8 !px-3 !py-1 !text-xs`}
          >
            Soạn bản nháp bằng AI
          </button>
        </div>

        <label className="block text-sm font-medium">
          Tiêu đề
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="mt-1 w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm"
          />
        </label>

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
          Câu chuyện tổng hợp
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
          Tôi xác nhận đã kiểm tra không lộ danh tính/định danh
        </label>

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
          <button type="button" disabled={loading} onClick={handleSave} className={secondaryButton}>
            Lưu
          </button>
          <button
            type="button"
            disabled={loading || item.status !== "draft"}
            onClick={handlePublish}
            className={`${primaryButton} disabled:opacity-50`}
          >
            Xuất bản
          </button>
        </div>
      </div>

      <div>
        <h2 className="mb-3 text-sm font-bold text-plum-900">Xem như người dùng thấy</h2>
        <AdvisoryCard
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
        />
      </div>
    </div>
  );
}
