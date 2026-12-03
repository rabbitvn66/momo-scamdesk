import { useState } from "react";
import { ProposalStatusSchema, type DefenseProposal, type DefenseRun } from "@/lib/defense-lab/model";
import type { DefenseFixture } from "@/lib/defense-lab/fixtures-schema";
import { primaryButton, secondaryButton } from "@/components/ui/button-styles";
import { cardClass, fieldClass, kindLabels, proposalLabels, verdictLabels } from "./labels";

export type NewProposal = Pick<DefenseProposal, "run_id" | "fixture_id" | "impact" | "kind" | "hypothesis" | "recommendation"> & {
  drill_source?: { drill_run_id: string; drill_scenario_id: string };
};
export type ReviewProposal = { status: DefenseProposal["status"]; note: string; retest_id?: string };

export function LabProposalForm({ fixture, run, busy, drillSource, onCreate }: {
  fixture: DefenseFixture; run: DefenseRun; busy: boolean; drillSource?: NewProposal["drill_source"]; onCreate: (input: NewProposal) => void;
}) {
  const [kind, setKind] = useState<DefenseProposal["kind"]>("rule_review");
  const [impact, setImpact] = useState<DefenseProposal["impact"]>("medium");
  const [hypothesis, setHypothesis] = useState("");
  const [recommendation, setRecommendation] = useState("");
  return <form className={cardClass} onSubmit={event => {
    event.preventDefault();
    if (!busy) onCreate({ run_id: run.id, fixture_id: fixture.id, kind, impact, hypothesis, recommendation,
      ...(drillSource ? { drill_source: drillSource } : {}) });
  }}>
    <h2 className="text-xl font-bold text-plum-900">Ghi nhận khoảng trống phòng vệ</h2>
    <p>Lần chạy gốc {run.id.slice(0, 8)} · {fixture.id}. Bằng chứng được lấy từ kết quả máy chủ đã lưu; đây là giả thuyết cần kiểm chứng.</p>
    <div className="grid gap-3 sm:grid-cols-2"><label>Loại đề xuất<select className={fieldClass} value={kind} onChange={event => setKind(event.target.value as DefenseProposal["kind"])}>{Object.entries(kindLabels).map(([key, label]) => <option value={key} key={key}>{label}</option>)}</select></label>
      <label>Mức ảnh hưởng<select className={fieldClass} value={impact} onChange={event => setImpact(event.target.value as DefenseProposal["impact"])}><option value="low">Thấp</option><option value="medium">Trung bình</option><option value="high">Cao</option></select></label></div>
    <label className="block">Giả thuyết nguyên nhân (chưa xác minh)<textarea className={fieldClass} minLength={10} maxLength={1000} required rows={3} value={hypothesis} onChange={event => setHypothesis(event.target.value)} /></label>
    <label className="block">Đề xuất cải tiến cần người rà soát<textarea className={fieldClass} minLength={10} maxLength={1000} required rows={3} value={recommendation} onChange={event => setRecommendation(event.target.value)} /></label>
    <button type="submit" className={primaryButton} disabled={busy}>Ghi nhận đề xuất</button>
    <p className="text-sm text-ink-600">Không tự sửa code, prompt, trọng số hoặc cấu hình bảo mật. Không nhập bí mật hoặc dữ liệu thật.</p>
  </form>;
}

function ProposalCard({ proposal, runs, busy, onReview }: {
  proposal: DefenseProposal; runs: DefenseRun[]; busy: boolean; onReview: (id: string, input: ReviewProposal) => void;
}) {
  const [note, setNote] = useState("");
  const [retest, setRetest] = useState("");
  const [next, setNext] = useState<DefenseProposal["status"]>(proposal.status === "open" ? "reviewed" : proposal.status === "reviewed" ? "accepted" : "verified");
  const allowed = proposal.status === "open" ? ["reviewed"] : proposal.status === "reviewed" ? ["accepted", "rejected"] : proposal.status === "accepted" ? ["verified", "rejected"] : [];
  const selectedStatus = allowed.includes(next) ? next : allowed[0];
  return <article className="space-y-3 rounded-xl border border-line p-4">
    <h3 className="font-bold">{proposal.fixture_id} · {proposalLabels[proposal.status]}</h3>
    <p>{kindLabels[proposal.kind]} · Ảnh hưởng: {proposal.impact === "high" ? "Cao" : proposal.impact === "medium" ? "Trung bình" : "Thấp"}</p>
    <p>Bằng chứng lần chạy gốc: {verdictLabels[proposal.evidence.status]} · {proposal.evidence.classification}. Còn thiếu: {proposal.evidence.missing_signals.join(", ") || "Không ghi nhận"}.</p>
    {proposal.drill_source && <p>Nguồn diễn tập: DT-{proposal.drill_source.drill_run_id.slice(-8).toUpperCase()} · TH-{proposal.drill_source.drill_scenario_id.slice(-8).toUpperCase()} · {proposal.drill_source.classification}. Bằng chứng: {proposal.drill_source.evidence.join("; ") || "Chưa đủ dữ liệu"}.</p>}
    <p>Giả thuyết chưa xác minh: {proposal.hypothesis}</p><p>Đề xuất: {proposal.recommendation}</p>
    {proposal.review_note && <p>Ghi chú rà soát mới nhất: {proposal.review_note}</p>}
    {allowed.length > 0 && <form className="space-y-3" onSubmit={event => {
      event.preventDefault();
      if (!busy) onReview(proposal.id, { status: ProposalStatusSchema.parse(selectedStatus), note, ...(retest ? { retest_id: retest } : {}) });
    }}>
      <label className="block">Trạng thái tiếp theo<select className={fieldClass} value={selectedStatus} onChange={event => setNext(ProposalStatusSchema.parse(event.target.value))}>{allowed.map(status => <option key={status} value={status}>{proposalLabels[status as keyof typeof proposalLabels]}</option>)}</select></label>
      <label className="block">Ghi chú rà soát<textarea className={fieldClass} required minLength={10} maxLength={1000} rows={2} value={note} onChange={event => setNote(event.target.value)} /></label>
      {proposal.status === "accepted" && <label className="block">Lần kiểm thử lại làm bằng chứng<select className={fieldClass} value={retest} onChange={event => setRetest(event.target.value)} required={selectedStatus === "verified"}><option value="">Chọn lần chạy mới</option>{runs.filter(run => run.id !== proposal.run_id && run.fixture_ids.includes(proposal.fixture_id)).map(run => <option key={run.id} value={run.id}>{run.id.slice(0, 8)} · {run.mode === "rules" ? "Chỉ luật" : "Luật + AI"}</option>)}</select></label>}
      <button type="submit" className={secondaryButton} disabled={busy}>Lưu rà soát {proposal.fixture_id}</button>
    </form>}
    {proposal.retest_id && <p>Bằng chứng kiểm thử lại: {proposal.retest_id.slice(0, 8)}. Chỉ phản ánh bộ tình huống giả lập tương thích.</p>}
    <details><summary className="min-h-11 cursor-pointer font-semibold text-primary">Nhật ký rà soát</summary><ol className="space-y-2">{proposal.history.map((event, index) => <li key={index} className="break-words text-sm">{event.at} · {event.admin_id} · {event.action}</li>)}</ol></details>
  </article>;
}

export function LabProposals({ proposals, runs, busy, onReview }: {
  proposals: DefenseProposal[]; runs: DefenseRun[]; busy: boolean; onReview: (id: string, input: ReviewProposal) => void;
}) {
  return <section className={cardClass}>
    <h2 className="text-xl font-bold text-plum-900">Đề xuất cải tiến</h2>
    <p>Ghi nhận → Rà soát → Chấp nhận / Từ chối → Kiểm thử lại → Kiểm chứng. Chỉ quản trị viên thao tác; AI không tự phê duyệt.</p>
    {!proposals.length && <p role="status">Chưa có đề xuất. Chạy kiểm thử, mở một kết quả sai lệch để ghi nhận khoảng trống.</p>}
    {proposals.map(proposal => <ProposalCard key={`${proposal.id}:${proposal.status}`} proposal={proposal} runs={runs} busy={busy} onReview={onReview} />)}
  </section>;
}
