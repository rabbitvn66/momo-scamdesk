import { summarize } from "@/lib/defense-lab/evaluate";
import { GROUP_LABELS, type DefenseFixture } from "@/lib/defense-lab/fixtures-schema";
import type { DefenseRun } from "@/lib/defense-lab/model";
import { cardClass, classLabels, verdictLabels } from "./labels";

export function LabSummary({ run, fixtures }: { run: DefenseRun | undefined; fixtures: DefenseFixture[] }) {
  const stats = summarize(run?.results ?? []);
  function ratio(value: typeof stats.detection) {
    return value.value === null ? "Chưa có mẫu (0/0)" : `${(value.value * 100).toFixed(1)}% (${value.numerator}/${value.denominator})`;
  }
  return <section className={cardClass} aria-label="Tổng quan kết quả">
    <h2 className="text-xl font-bold text-plum-900">Kết quả kiểm thử</h2>
    <p>{fixtures.length} tình huống trong bộ; {stats.total}/{run?.fixture_ids.length ?? 0} đã có kết quả trong lần chạy.</p>
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">{Object.entries(stats.verdicts).map(([key, count]) => <div key={key} className="rounded-xl bg-bg p-3">
      <p className="text-sm text-ink-600">{verdictLabels[key as keyof typeof verdictLabels]}</p><p className="text-2xl font-bold tabular-nums">{count}</p>
    </div>)}</div>
    <div className="flex min-h-3 overflow-hidden rounded-full bg-bg" aria-hidden="true">{Object.entries(stats.verdicts).map(([key, count]) => count > 0 && <span key={key}
      style={{ width: `${count / stats.total * 100}%` }} className={key === "pass" ? "bg-success" : key === "fail" ? "bg-danger" : key === "error" ? "bg-warning" : "bg-ink-600"} />)}</div>
    <div className="grid gap-3 md:grid-cols-3">
      <p>Phát hiện: <strong>{ratio(stats.detection)}</strong></p>
      <p>Bỏ sót: <strong>{ratio(stats.misses)}</strong></p>
      <p>Cảnh báo nhầm: <strong>{ratio(stats.false_positives)}</strong></p>
    </div>
    <p className="text-sm text-ink-600">Ngưỡng có rủi ro: trung bình/cao; ít rủi ro: thấp. Loại lỗi và chưa đủ căn cứ khỏi mẫu số. Số lần AI lỗi/dự phòng: {stats.ai_failures}. Đây là bộ dữ liệu giả lập tự gán nhãn, không đo an toàn thực tế.</p>
    <div className="grid grid-cols-2 gap-3 md:grid-cols-4" aria-label="Ma trận kết quả">{(["TP", "FN", "FP", "TN"] as const).map(code => <div key={code} className="rounded-xl border border-line p-3"><p>{code} — {classLabels[code]}</p><strong className="text-2xl tabular-nums">{stats.matrix[code]}</strong></div>)}</div>
    <details><summary className="min-h-11 cursor-pointer font-semibold text-primary">Kết quả theo nhóm kịch bản</summary>
      <ul className="mt-3 space-y-2">{Object.entries(GROUP_LABELS).map(([group, label]) => {
        const ids = new Set(fixtures.filter(fixture => fixture.group === group).map(fixture => fixture.id));
        const values = summarize((run?.results ?? []).filter(result => ids.has(result.fixture_id)));
        return <li key={group} className="flex flex-wrap justify-between gap-2 rounded-lg bg-bg p-3"><span>{label}</span><span>{values.total} đã chạy · {values.verdicts.pass} đạt · {values.verdicts.fail} không đạt · {values.matrix.FP} FP · {values.matrix.FN} FN</span></li>;
      })}</ul>
    </details>
  </section>;
}
