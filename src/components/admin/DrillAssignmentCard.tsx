import Link from "next/link";
import { drillReference, drillStatusLabels, formatDrillTime, type AdminAssignment } from "@/lib/admin/drill-view";
import { secondaryButton } from "@/components/ui/button-styles";

export function DrillAssignmentCard({ item, resultView = false, onCancel, busy = false }: {
  item: AdminAssignment;
  resultView?: boolean;
  onCancel?: (id: string) => void;
  busy?: boolean;
}) {
  const href = `/admin/${resultView ? "results" : "drills"}/${item.id}`;
  return (
    <article className="space-y-3 rounded-2xl border border-line bg-surface p-4 md:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-primary">{drillReference(item.id)}</p>
          <h3 className="mt-1 text-base font-semibold text-plum-900"><Link href={href} className="hover:underline">Tình huống hỗ trợ CNTT</Link></h3>
          <p className="mt-1 break-all text-xs text-ink-600">{item.id}</p>
        </div>
        <span className="rounded-full bg-primary-50 px-3 py-1 text-xs font-semibold text-plum-900">{drillStatusLabels[item.status]}</span>
      </div>
      <div className="grid gap-2 text-sm text-ink-600 sm:grid-cols-3">
        <p>Tạo: {formatDrillTime(item.created_at)}</p>
        <p>Bắt đầu: {formatDrillTime(item.started_at)}</p>
        <p>Hoàn tất: {formatDrillTime(item.completed_at)}</p>
      </div>
      {resultView && <p className="font-semibold text-plum-900">{item.result ? `Điểm: ${item.result.score}/100` : item.result_locked ? "Kết quả chỉ hiện khi đợt kết thúc." : "Chưa đọc được kết quả."}</p>}
      <div className="flex flex-wrap gap-2">
        <Link href={href} className={secondaryButton} aria-label={`Xem chi tiết ${item.id}`}>Xem chi tiết</Link>
        {onCancel && item.status === "pending" && <button type="button" className={secondaryButton} disabled={busy} onClick={() => onCancel(item.id)}>Huỷ đợt đang chờ</button>}
      </div>
    </article>
  );
}
export function DrillResultContent({ item }: { item: AdminAssignment }) {
  if (item.status !== "completed") return <p className="rounded-xl border border-line bg-surface p-4 text-sm text-ink-600">Chỉ hiển thị kết quả khi đợt diễn tập đã hoàn tất.</p>;
  if (!item.result) return <p role="status" className="rounded-xl border border-line bg-surface p-4">{item.result_locked ? "Kết quả chỉ hiện khi toàn bộ đợt diễn tập kết thúc." : "Đợt đã hoàn tất nhưng chưa đọc được kết quả. Vui lòng thử lại."}</p>;
  return (
    <section className="space-y-4 rounded-2xl border border-line bg-surface p-5">
      <h2 className="text-xl font-bold text-primary">Điểm: {item.result.score}/100</h2>
      <ul className="space-y-3">{item.result.results.map(criterion => (
        <li key={criterion.criterion} className="rounded-xl border border-line p-3">
          <p className="font-semibold text-plum-900">{criterion.passed ? "Đạt" : "Chưa đạt"}: {criterion.criterion}</p>
          <p className="mt-1 text-sm text-ink-600">{criterion.explanation}</p>
        </li>
      ))}</ul>
      <p className="text-sm leading-6">{item.result.feedback}</p>
      <p className="text-xs text-ink-600">{item.result.feedback_source === "ai" ? "Diễn giải có AI hỗ trợ; điểm tính theo tiêu chí cố định." : "Phản hồi dựng sẵn; điểm tính theo tiêu chí cố định."}</p>
    </section>
  );
}
