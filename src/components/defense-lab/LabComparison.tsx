import { useState } from "react";
import { compareRuns } from "@/lib/defense-lab/compare";
import type { DefenseRun } from "@/lib/defense-lab/model";
import { cardClass, fieldClass } from "./labels";

export function LabComparison({ runs }: { runs: DefenseRun[] }) {
  const [beforeId, setBefore] = useState("");
  const [afterId, setAfter] = useState("");
  const before = runs.find(run => run.id === beforeId), after = runs.find(run => run.id === afterId);
  const result = before && after ? compareRuns(before, after) : null;
  return <section className={cardClass}>
    <h2 className="text-xl font-bold text-plum-900">So sánh trước và sau</h2>
    <p className="text-sm text-ink-600">Chỉ so sánh các tình huống có cùng nội dung, cấu hình và chế độ. Không tự sửa luật hoặc quy kết nguyên nhân cải thiện.</p>
    <div className="grid gap-3 md:grid-cols-2">{[["Lần chạy gốc", beforeId, setBefore], ["Lần chạy mới", afterId, setAfter]].map(([label, value, change]) => <label key={String(label)} className="space-y-1">{String(label)}<select className={fieldClass} value={String(value)} onChange={event => (change as (value: string) => void)(event.target.value)}>
      <option value="">Chọn lần chạy</option>{runs.map(run => <option key={run.id} value={run.id}>{run.id.slice(0, 8)} · {run.mode === "rules" ? "Chỉ luật" : "Luật + AI"} · {run.results.length}/{run.fixture_ids.length}</option>)}
    </select></label>)}</div>
    {result && <div role="status" className="rounded-xl bg-bg p-4">{!result.compatible ? result.message : <>
      <p>Cải thiện: {result.improved} · Không đổi: {result.unchanged} · Kết quả kém hơn: {result.regressed} · Loại/chưa chạy: {result.excluded}</p>
      <p>So sánh trên {result.compared} cặp kết quả cùng tình huống đã thực thi hợp lệ ở cả hai lần.</p>
      <p>Chênh lệch FP: {result.false_positive_delta}; FN: {result.false_negative_delta}. Số âm là ít hơn.</p>
    </>}</div>}
  </section>;
}
