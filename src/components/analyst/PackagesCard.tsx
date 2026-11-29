"use client";

import {
  PACKAGE_SECTIONS,
  PACKAGE_STATUS_LABELS,
  nextPackageStatus,
  type PackageView,
} from "./PackagesModel";

export function PackagesCard({
  pkg,
  busy,
  onAdvance,
  onCopy,
}: {
  pkg: PackageView;
  busy: boolean;
  onAdvance: () => void;
  onCopy: () => void;
}) {
  const next = nextPackageStatus(pkg.status);
  const lists = [
    ...PACKAGE_SECTIONS.map(([key, label]) => ({ label, items: pkg.content[key] })),
    { label: "Thông tin còn thiếu", items: pkg.missing_fields ?? pkg.content.missing_fields },
    { label: "Dữ liệu đã được che", items: pkg.redactions ?? pkg.content.redacted_fields },
  ];
  return (
    <article data-testid={`package-${pkg.id}`} className="space-y-4 rounded-lg border bg-white p-5">
      <p className="rounded border border-amber-300 bg-amber-50 p-3 font-semibold text-amber-900">
        ILLUSTRATIVE — mẫu minh họa chưa được tổ chức nào xác minh
      </p>
      <h3 className="text-lg font-bold">{pkg.content.title}</h3>
      <p>{pkg.content.recipient_label}</p>
      <section>
        <h4 className="font-semibold">Tóm tắt</h4>
        <p className="whitespace-pre-wrap break-words">{pkg.content.executive_summary}</p>
      </section>
      {lists.map(({ label, items }) => (
        <section key={label}>
          <h4 className="font-semibold">{label}</h4>
          {items.length ? (
            <ul className="list-disc space-y-1 pl-5">
              {items.map((item, index) => (
                <li className="whitespace-pre-wrap break-words" key={index}>
                  {item}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-slate-500">Không có mục được ghi nhận.</p>
          )}
        </section>
      ))}
      <p className="text-sm text-slate-600">{pkg.content.disclaimer}</p>
      <ol aria-label="Tiến trình bản nháp" className="flex flex-wrap gap-3 text-sm">
        {(["draft", "reviewed", "exported"] as const).map((status) => (
          <li
            key={status}
            aria-current={pkg.status === status ? "step" : undefined}
            className={pkg.status === status ? "font-bold text-blue-800" : "text-slate-500"}
          >
            {status} — {PACKAGE_STATUS_LABELS[status]}
          </li>
        ))}
      </ol>
      {next && (
        <button
          type="button"
          data-testid={`package-advance-${pkg.id}`}
          disabled={busy}
          onClick={onAdvance}
          className="rounded bg-blue-700 px-4 py-2 text-white disabled:opacity-50"
        >
          {next === "reviewed" ? "Đánh dấu đã duyệt" : "Đánh dấu đã xuất"}
        </button>
      )}
      {pkg.status === "exported" && (
        <button
          type="button"
          data-testid={`package-copy-${pkg.id}`}
          disabled={busy}
          onClick={onCopy}
          className="rounded border px-4 py-2"
        >
          Sao chép nội dung
        </button>
      )}
    </article>
  );
}
