"use client";

import { useState } from "react";
import { PackagesDraftEditor } from "./PackagesDraftEditor";
import type { DraftEdit } from "@/lib/packages/workflow";
import {
  generationLabel,
  reportTypeLabel,
  PACKAGE_SECTIONS,
  PACKAGE_STATUS_LABELS,
  nextPackageStatus,
  type PackageView,
} from "./PackagesModel";
import { displayLabel } from "@/lib/analyst/labels";
import { primaryButton, secondaryButton } from "@/components/ui/button-styles";

export function PackagesCard({
  pkg,
  busy,
  onAdvance,
  onCopy,
  onSave,
}: {
  pkg: PackageView;
  busy: boolean;
  onAdvance: () => void;
  onCopy: () => void;
  onSave: (content: DraftEdit) => Promise<boolean>;
}) {
  const [editing, setEditing] = useState(false);
  const next = nextPackageStatus(pkg.status);
  const lists = [
    ...PACKAGE_SECTIONS.map(([key, label]) => ({ label, items: pkg.content[key], chips: false })),
    { label: "Thông tin còn thiếu", items: pkg.missing_fields ?? pkg.content.missing_fields, chips: true },
    { label: "Dữ liệu đã được che", items: pkg.redactions ?? pkg.content.redacted_fields, chips: true },
  ];
  return (
    <article data-testid={`package-${pkg.id}`} className="min-w-0 space-y-4 rounded-xl border border-line bg-surface p-3 text-sm sm:p-4">
      <p className="rounded-xl border border-primary bg-primary-50 p-3 text-sm font-semibold text-plum-900">
        <strong className="block text-lg font-bold tracking-wide">Mẫu minh họa</strong>
        <span> — chưa được tổ chức nào xác minh</span>
      </p>
      <h3 className="break-words text-lg font-bold text-plum-900">{pkg.content.title}</h3>
      <p className="break-words text-ink-600">{reportTypeLabel(pkg.recipient)}</p>
      <p className="text-xs text-ink-600">{generationLabel(pkg.content)}{pkg.content.edited_by_analyst ? " · Đã được chuyên viên chỉnh sửa" : ""}</p>
      {pkg.status === "draft" && <p className="text-xs text-ink-600">Kết luận tại lúc lưu bản nháp: {pkg.content.case_outcome_at_draft === undefined ? "Chưa ghi nhận (cần lưu lại)" : displayLabel(pkg.content.case_outcome_at_draft)}</p>}
      {pkg.status !== "draft" && <p className="text-xs text-ink-600">Kết luận hồ sơ tại lúc duyệt: {pkg.content.case_outcome_at_review === undefined ? "Chưa ghi nhận" : displayLabel(pkg.content.case_outcome_at_review)}</p>}
      {pkg.outcome_review_required && <p role="alert" className="rounded-xl bg-warning-bg p-3 text-sm">Kết luận hiện tại khác lúc soạn/duyệt hoặc bản cũ chưa ghi nhận kết luận. {pkg.status === "draft" ? "Đối chiếu hồ sơ và lưu lại bản nháp trước khi duyệt." : "Nội dung lịch sử chỉ để tham khảo; cần báo cáo mới."}</p>}
      {pkg.privacy_review_required && <p role="alert" className="rounded-xl bg-warning-bg p-3 text-sm">Nội dung cũ cần che bổ sung. {pkg.status === "draft" ? "Chỉnh sửa và lưu trước khi duyệt." : "Chỉ hiển thị bản đã che để tham khảo; cần báo cáo mới để xuất hoặc sao chép."}</p>}
      <section>
        <h4 className="font-semibold">Tóm tắt</h4>
        <p className="whitespace-pre-wrap break-words">{pkg.content.executive_summary}</p>
      </section>
      {lists.map(({ label, items, chips }) => (
        <section key={label}>
          <h4 className="font-semibold">{label}</h4>
          {items.length ? (
            <ul className={chips ? "mt-1 flex flex-wrap gap-1.5" : "list-disc space-y-1 pl-5"}>
              {items.map((item, index) => (
                <li className={`max-w-full whitespace-pre-wrap break-words ${chips ? "rounded-lg border border-line bg-bg px-2 py-1 text-xs text-ink-900" : ""}`} key={index}>
                  {chips ? displayLabel(item) : item}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-ink-600">Không có mục được ghi nhận.</p>
          )}
        </section>
      ))}
      <p className="break-words text-sm text-ink-600">{pkg.content.disclaimer}</p>
      <ol aria-label="Tiến trình bản nháp" className="flex flex-wrap gap-2 text-xs">
        {(["draft", "reviewed", "exported"] as const).map((status) => (
          <li
            key={status}
            aria-current={pkg.status === status ? "step" : undefined}
            className={`rounded-full px-2 py-1.5 ${pkg.status === status ? "bg-primary text-white font-semibold" : "bg-bg text-ink-600"}`}
          >
            {PACKAGE_STATUS_LABELS[status]}
          </li>
        ))}
      </ol>
      {pkg.status === "draft" && (editing ? (
        <PackagesDraftEditor key={pkg.revision} pkg={pkg} busy={busy} onCancel={() => setEditing(false)} onSave={async content => { if (await onSave(content)) setEditing(false); }} />
      ) : (
        <button type="button" data-testid={`package-edit-${pkg.id}`} className={`w-full ${secondaryButton}`} disabled={busy} onClick={() => setEditing(true)}>Chỉnh sửa bản nháp</button>
      ))}
      {pkg.status === "draft" && !editing && <p className="text-xs text-ink-600">Đối chiếu dữ kiện, bằng chứng, kết luận và nội dung đã che trước khi duyệt. Bản đã duyệt không thể sửa.</p>}
      {next && !editing && !pkg.privacy_review_required && !pkg.outcome_review_required && (
        <button
          type="button"
          data-testid={`package-advance-${pkg.id}`}
          disabled={busy}
          onClick={onAdvance}
          className={`w-full ${primaryButton}`}
        >
          {next === "reviewed" ? "Xác nhận nội dung" : "Xuất báo cáo"}
        </button>
      )}
      {pkg.status === "exported" && <p className="text-xs text-ink-600">Đã xuất báo cáo; không đồng nghĩa với việc đã xử lý vụ việc.</p>}
      {pkg.status === "exported" && !pkg.privacy_review_required && !pkg.outcome_review_required && (
        <button
          type="button"
          data-testid={`package-copy-${pkg.id}`}
          disabled={busy}
          onClick={onCopy}
          className={`w-full ${secondaryButton} disabled:cursor-not-allowed disabled:bg-line disabled:text-ink-600`}
        >
          Sao chép nội dung
        </button>
      )}
    </article>
  );
}
