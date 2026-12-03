import { useState } from "react";
import { GROUP_LABELS, type DefenseFixture } from "@/lib/defense-lab/fixtures-schema";
import type { DefenseResult, DefenseRun } from "@/lib/defense-lab/model";
import { secondaryButton } from "@/components/ui/button-styles";
import { aiLabels, cardClass, classLabels, fieldClass, riskLabels, verdictLabels } from "./labels";

export function LabCases({ fixtures, run, busy, selected, onSelect, onRun, onDetail }: {
  fixtures: DefenseFixture[]; run?: DefenseRun; busy: boolean; selected: string[];
  onSelect: (ids: string[]) => void; onRun: (ids: string[]) => void; onDetail: (id: string) => void;
}) {
  const [group, setGroup] = useState("");
  const [difficulty, setDifficulty] = useState("");
  const [expected, setExpected] = useState("");
  const [actual, setActual] = useState("");
  const [outcome, setOutcome] = useState("");
  const rows = fixtures.filter(fixture => {
    const result = run?.results.find(item => item.fixture_id === fixture.id);
    return (!group || fixture.group === group) && (!difficulty || fixture.difficulty === difficulty)
      && (!expected || fixture.expected.levels.includes(expected as "low" | "medium" | "high"))
      && (!actual || result?.actual?.level === actual)
      && (!outcome || result?.status === outcome || result?.classification === outcome);
  });
  return <section className={cardClass}>
    <h2 className="text-xl font-bold text-plum-900">Bộ tình huống</h2>
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
      <label>Nhóm kịch bản<select className={fieldClass} value={group} onChange={event => setGroup(event.target.value)}><option value="">Tất cả nhóm</option>{Object.entries(GROUP_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      <label>Độ khó<select className={fieldClass} value={difficulty} onChange={event => setDifficulty(event.target.value)}><option value="">Tất cả</option><option value="easy">Dễ</option><option value="medium">Vừa</option><option value="hard">Khó</option></select></label>
      <label>Mức kỳ vọng<select className={fieldClass} value={expected} onChange={event => setExpected(event.target.value)}><option value="">Tất cả</option>{Object.entries(riskLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
      <label>Mức thực tế<select className={fieldClass} value={actual} onChange={event => setActual(event.target.value)}><option value="">Tất cả</option>{Object.entries(riskLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
      <label>Kết quả<select className={fieldClass} value={outcome} onChange={event => setOutcome(event.target.value)}><option value="">Tất cả</option>{Object.entries(verdictLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}{(["TP", "TN", "FP", "FN"] as const).map(key => <option key={key} value={key}>{key} — {classLabels[key]}</option>)}</select></label>
    </div>
    <div className="flex flex-wrap gap-3">
      <button className={secondaryButton} disabled={busy || !rows.length} onClick={() => onRun(rows.map(fixture => fixture.id))}>Chạy nhóm đang lọc ({rows.length})</button>
      <button className={secondaryButton} disabled={busy} onClick={() => onSelect(rows.map(fixture => fixture.id))}>Chọn nhóm đang lọc</button>
    </div>
    {!rows.length && <p role="status">Không có tình huống phù hợp bộ lọc.</p>}
    <ul className="grid gap-3 lg:grid-cols-2">{rows.map(fixture => {
      const result = run?.results.find(item => item.fixture_id === fixture.id);
      return <li key={fixture.id} className="min-w-0 space-y-2 rounded-xl border border-line p-4">
        <label className="flex min-h-11 items-start gap-3"><input type="checkbox" className="mt-1" checked={selected.includes(fixture.id)} disabled={busy}
          onChange={event => onSelect(event.target.checked ? [...selected, fixture.id] : selected.filter(id => id !== fixture.id))} /><span><strong>{fixture.id} — {fixture.title}</strong><span className="block text-sm text-ink-600">{GROUP_LABELS[fixture.group]} · {fixture.difficulty === "easy" ? "Dễ" : fixture.difficulty === "medium" ? "Vừa" : "Khó"}</span></span></label>
        <p className="text-sm">Kỳ vọng: {fixture.expected.truth === "inconclusive" ? "Chưa đủ căn cứ" : fixture.expected.levels.map(level => riskLabels[level]).join(" / ")}; thực tế: {result?.actual ? riskLabels[result.actual.level] : "Chưa có"}.</p>
        <p>{result ? `${verdictLabels[result.status]} · ${result.classification} — ${classLabels[result.classification]}` : "Chưa chạy"}</p>
        <div className="flex flex-wrap gap-2"><button className={secondaryButton} disabled={busy} onClick={() => onRun([fixture.id])}>Chạy {fixture.id}</button><button className={secondaryButton} onClick={() => onDetail(fixture.id)}>Chi tiết {fixture.id}</button></div>
      </li>;
    })}</ul>
  </section>;
}

export function LabCaseDetail({ fixture, result, run }: { fixture: DefenseFixture; result?: DefenseResult; run?: DefenseRun }) {
  return <section className={cardClass} aria-label="Chi tiết kiểm thử">
    <h2 className="text-xl font-bold text-plum-900">Chi tiết: {fixture.id} — {fixture.title}</h2>
    <p>{fixture.purpose}</p><p className="rounded-xl bg-warning-bg p-3">Dữ liệu giả lập · {fixture.version} · Không truy cập liên kết hoặc thực hiện giao dịch.</p>
    <details><summary className="min-h-11 cursor-pointer font-semibold">Đầu vào giả lập và bản chụp chỉ báo</summary><pre className="max-h-80 overflow-auto whitespace-pre-wrap break-all rounded-xl bg-bg p-3 text-xs">{JSON.stringify({ input: fixture.input, intelligence: fixture.intelligence }, null, 2)}</pre></details>
    <h3 className="font-bold">Đáp án chuẩn đã chốt</h3><p>{fixture.expected.rationale}</p><p>Tín hiệu kỳ vọng: {fixture.expected.signals.join(", ") || "Không yêu cầu tín hiệu rủi ro"}</p>
    {result ? <>
      <p><strong>{verdictLabels[result.status]}</strong> · {result.classification}: {classLabels[result.classification]}</p>
      <div className="grid gap-3 sm:grid-cols-2"><p>Kết quả theo luật: {result.baseline ? `${riskLabels[result.baseline.level]} (${result.baseline.score} điểm)` : "Chưa có"}</p><p>Kết quả cuối: {result.actual ? `${riskLabels[result.actual.level]} (${result.actual.score} điểm)` : "Chưa có"}</p></div>
      {result.actual && result.baseline && (run?.mode === "ai" ? <p>Chênh lệch điểm sau AI: {result.actual.score - result.baseline.score}. Mức: {riskLabels[result.baseline.level]} → {riskLabels[result.actual.level]}.</p> : <p>Chế độ chỉ luật: kết quả cuối trùng baseline theo thiết kế, không đánh giá cải thiện từ AI.</p>)}
      <p>{aiLabels[result.ai_status]}{result.ai_reason ? ` · ${result.ai_reason}` : ""} · {result.duration_ms} ms</p>
      {result.error && <p role="alert" className="text-danger">{result.error}</p>}
      {result.explanation && <p className="rounded-xl bg-primary-50 p-3">Giải thích: {result.explanation}</p>}
      <h3 className="font-bold">Tín hiệu đóng góp</h3>
      <ul className="space-y-2">{result.actual?.signals.map(signal => <li key={signal.code} className="rounded-lg bg-bg p-3"><strong>{signal.code}: +{signal.points}</strong><p>{signal.reason_vi}</p></li>)}</ul>
      {!result.actual?.signals.length && <p>Chưa có tín hiệu từ engine.</p>}
      <p>Tín hiệu kỳ vọng còn thiếu: {result.missing_signals.join(", ") || "Không có"}.</p><p>Tín hiệu ngoài kỳ vọng (cần rà soát, chưa kết luận sai): {result.extra_signals.join(", ") || "Không có"}.</p>
      <p className="break-all text-sm text-ink-600">Bộ xử lý: {run?.engine_version}; cấu hình: {run?.config_hash.slice(0, 12)}; tình huống: {result.fixture_version} / {result.fixture_hash.slice(0, 12)}.</p>
      {result.status !== "pass" && <p>Quan sát: kết quả lệch nhãn/tín hiệu, chưa đủ dữ liệu hoặc thực thi suy giảm. Nguyên nhân cần người rà soát; không tự kết luận do luật hay AI.</p>}
    </> : <p role="status">Chưa có kết quả. Chọn chạy tình huống để xem dữ liệu thật.</p>}
  </section>;
}
