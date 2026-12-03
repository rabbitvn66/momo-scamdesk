"use client";
import { useState, type FormEvent } from "react";
import { DraftEditSchema, type DraftEdit } from "@/lib/packages/workflow";
import { primaryButton, secondaryButton } from "@/components/ui/button-styles";
import { PACKAGE_SECTIONS, type PackageView } from "./PackagesModel";

const sections = [...PACKAGE_SECTIONS, ["missing_fields", "Thông tin còn thiếu"]] as const;
export function PackagesDraftEditor({ pkg, busy, onSave, onCancel }: {
  pkg: PackageView; busy: boolean; onSave: (content: DraftEdit) => Promise<void>; onCancel: () => void;
}) {
  const [title, setTitle] = useState(pkg.content.title);
  const [summary, setSummary] = useState(pkg.content.executive_summary);
  const [lists, setLists] = useState(() => ({
    facts_established: pkg.content.facts_established.join("\n"),
    evidence_summary: pkg.content.evidence_summary.join("\n"),
    recommended_actions: pkg.content.recommended_actions.join("\n"),
    missing_fields: pkg.content.missing_fields.join("\n"),
  }));
  const [error, setError] = useState("");
  const lines = (value: string) => value.split("\n").map(x => x.trim()).filter(Boolean);
  const fieldClass = "mt-1 w-full min-w-0 rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink-900";
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const parsed = DraftEditSchema.safeParse({
      title, executive_summary: summary,
      facts_established: lines(lists.facts_established),
      evidence_summary: lines(lists.evidence_summary),
      recommended_actions: lines(lists.recommended_actions),
      missing_fields: lines(lists.missing_fields),
    });
    if (!parsed.success) {
      setError("Kiểm tra tiêu đề (240 ký tự), tóm tắt (4.000 ký tự) và các mục: mỗi phần tối đa 20 dòng, mỗi dòng tối đa 1.500 ký tự.");
      return;
    }
    setError("");
    await onSave(parsed.data);
  }
  return <form onSubmit={submit} className="space-y-3 rounded-xl border border-line bg-bg p-3" aria-label="Chỉnh sửa bản nháp">
    <h4 className="font-semibold text-plum-900">Chỉnh sửa trước khi duyệt</h4>
    <p className="text-xs text-ink-600">Chỉ nhập dữ liệu mô phỏng đã đối chiếu. Mỗi mục một dòng; bằng chứng chỉ được giữ hoặc bỏ các trích đoạn văn bản đã xác minh. Nếu chưa có căn cứ, ghi vào thông tin còn thiếu. Loại báo cáo, cảnh báo minh họa và thông tin che do hệ thống quản lý.</p>
    <fieldset disabled={busy} className="min-w-0 space-y-3">
      <label className="block text-sm font-medium">Tiêu đề<input className={fieldClass} value={title} maxLength={240} required onChange={e => setTitle(e.target.value)} /></label>
      <label className="block text-sm font-medium">Tóm tắt<textarea className={fieldClass} rows={4} maxLength={4000} value={summary} required onChange={e => setSummary(e.target.value)} /></label>
      {sections.map(([key, label]) => <label key={key} className="block text-sm font-medium">{label}<textarea className={fieldClass} rows={4} value={lists[key]} onChange={e => setLists(prev => ({ ...prev, [key]: e.target.value }))} /></label>)}
      {error && <p role="alert" className="text-danger">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="submit" className={primaryButton}>Lưu bản nháp</button>
        <button type="button" className={secondaryButton} onClick={onCancel}>Hủy chỉnh sửa</button>
      </div>
    </fieldset>
  </form>;
}
