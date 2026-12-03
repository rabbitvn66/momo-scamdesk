"use client";

import { useEffect, useRef, useState } from "react";
import { z } from "zod";
import { fetchClient, readClientJson } from "@/lib/client/json";
import { FixtureSetSchema, type DefenseFixture } from "@/lib/defense-lab/fixtures-schema";
import { LabSnapshotSchema, RunSchema, ProposalSchema, type DefenseRun, type LabSnapshot } from "@/lib/defense-lab/model";
import { primaryButton, secondaryButton } from "@/components/ui/button-styles";
import { LabSummary } from "./LabSummary";
import { LabCases, LabCaseDetail } from "./LabCases";
import { LabComparison } from "./LabComparison";
import { LabProposalForm, LabProposals, type NewProposal, type ReviewProposal } from "./LabProposals";
import { cardClass, fieldClass } from "./labels";

const SnapshotSchema = LabSnapshotSchema.extend({ fixtures: FixtureSetSchema });
const endpoint = "/api/admin/defense-lab";

export function DefenseLab() {
  const [data, setData] = useState<LabSnapshot & { fixtures: DefenseFixture[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [mode, setMode] = useState<DefenseRun["mode"]>("rules");
  const [viewMode, setViewMode] = useState("");
  const [runId, setRunId] = useState("");
  const [detailId, setDetailId] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [drillSource, setDrillSource] = useState<{ drill_run_id: string; drill_scenario_id: string } | null>(null);
  const lock = useRef(false), stop = useRef(false);
  const errorRef = useRef<HTMLParagraphElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);
  useEffect(() => { if (error) errorRef.current?.focus(); }, [error]);

  async function load() {
    setLoading(true);
    try {
      const snapshot = await readClientJson(await fetchClient(endpoint, { cache: "no-store" }), SnapshotSchema);
      setData(snapshot); setError("");
      setRunId(current => current || snapshot.runs[0]?.id || "");
    } catch (failure) { setError(failure instanceof Error ? failure.message : "Không thể tải phòng kiểm thử."); }
    finally { setLoading(false); }
  }
  useEffect(() => {
    const query = new URLSearchParams(window.location.search);
    const fixtureId = query.get("fixture");
    const drillRunId = query.get("drillRun");
    const drillScenarioId = query.get("drillScenario");
    if (fixtureId && drillRunId && drillScenarioId) {
      setSelected([fixtureId]); setDetailId(fixtureId);
      setDrillSource({ drill_run_id: drillRunId, drill_scenario_id: drillScenarioId });
    }
    void load();
  }, []);

  function updateRun(run: DefenseRun) {
    setData(current => current && { ...current, runs: [run, ...current.runs.filter(item => item.id !== run.id)] });
    setRunId(run.id);
  }
  async function execute(run: DefenseRun) {
    for (const fixtureId of run.fixture_ids.filter(id => !run.results.some(result => result.fixture_id === id))) {
      if (stop.current) break;
      setNotice(`Đang kiểm thử ${fixtureId} — ${run.results.length}/${run.fixture_ids.length} đã có kết quả.`);
      const body = await readClientJson(await fetchClient(`${endpoint}/runs/${run.id}`, {
        method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ fixture_id: fixtureId }),
      }), z.object({ run: RunSchema }));
      run = body.run; updateRun(run);
    }
    setNotice(`${run.results.length}/${run.fixture_ids.length} tình huống đã có kết quả.${stop.current ? " Đã dừng lượt kế tiếp." : ""}`);
    setTimeout(() => resultRef.current?.focus(), 0);
  }
  async function start(ids: string[]) {
    if (lock.current) return;
    if (!ids.length || mode === "ai" && ids.length > 5) { setError("Chọn 1–5 tình huống cho AI hoặc tối đa toàn bộ tình huống khi chỉ chạy luật."); return; }
    lock.current = true; stop.current = false; setBusy(true); setError(""); setNotice("Đang tạo lần chạy mới...");
    try {
      const { run } = await readClientJson(await fetchClient(endpoint, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ mode, fixture_ids: ids }) }), z.object({ run: RunSchema }));
      updateRun(run); await execute(run);
    } catch (failure) { setError(failure instanceof Error ? failure.message : "Không thể chạy kiểm thử."); }
    finally { lock.current = false; setBusy(false); }
  }
  async function resume(run: DefenseRun) {
    if (lock.current) return;
    lock.current = true; stop.current = false; setBusy(true); setError(""); setNotice("Đang tiếp tục lần chạy...");
    try { await execute(run); }
    catch (failure) { setError(failure instanceof Error ? failure.message : "Không thể tiếp tục kiểm thử."); }
    finally { lock.current = false; setBusy(false); }
  }
  async function mutateProposal(path: string, method: "POST" | "PATCH", body: NewProposal | ReviewProposal) {
    if (lock.current) return;
    lock.current = true; setBusy(true); setError("");
    try {
      const response = await readClientJson(await fetchClient(path, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) }), z.object({ proposal: ProposalSchema }));
      setData(current => current && { ...current, proposals: [response.proposal, ...current.proposals.filter(item => item.id !== response.proposal.id)] });
      setNotice("Đã lưu đề xuất và nhật ký quản trị.");
    } catch (failure) { setError(failure instanceof Error ? failure.message : "Không thể lưu đề xuất."); }
    finally { lock.current = false; setBusy(false); }
  }
  const currentRun = data?.runs.find(run => run.id === runId);
  const displayFixtures = [...new Map([...(data?.fixtures ?? []), ...(currentRun?.fixture_snapshots ?? [])].map(fixture => [fixture.id, fixture])).values()];
  const fixture = displayFixtures.find(item => item.id === detailId);
  const result = currentRun?.results.find(item => item.fixture_id === detailId);
  const visibleRuns = data?.runs.filter(run => !viewMode || run.mode === viewMode) ?? [];
  return <div className="space-y-6" data-testid="defense-lab" aria-busy={busy || loading}>
    <header className="space-y-3"><h1 className="text-2xl font-bold text-plum-900 md:text-3xl">Phòng kiểm thử phòng vệ</h1>
      <p>Đánh giá Mori bằng bộ tình huống giả lập, ghi nhận khoảng trống và kiểm chứng cải tiến có người rà soát.</p>
      <p className="rounded-xl border border-warning bg-warning-bg p-4">Chỉ dành cho Admin. Kết quả không phải chứng nhận bảo mật thực tế; không tạo hồ sơ nghiệp vụ hoặc tự thay đổi quy tắc.</p>
    </header>
    {error && <p ref={errorRef} tabIndex={-1} role="alert" className="rounded-xl border border-danger bg-danger-bg p-4 text-danger">{error}</p>}
    {loading && <p role="status">Đang tải bộ tình huống và lịch sử thật...</p>}
    <button className={secondaryButton} disabled={busy || loading} onClick={() => void load()}>Tải lại dữ liệu</button>
    {!data && !loading && <p>Chưa tải được dữ liệu. Nếu thiếu hai bảng Lab, cần owner chuẩn bị migration ở môi trường được duyệt.</p>}
    {data && <>
      {drillSource && <p className="rounded-xl border border-line p-3 text-sm">Nguồn: đợt diễn tập {drillSource.drill_run_id.slice(0, 8)}, tình huống {drillSource.drill_scenario_id.slice(0, 8)}. Chạy fixture đã chọn và đối chiếu kết quả thật trước khi ghi đề xuất. Nếu Defense Lab không ghi nhận khoảng trống, không thể tạo đề xuất từ kết quả này.</p>}
      <section className={cardClass}>
        <h2 className="text-xl font-bold text-plum-900">Chạy kiểm thử</h2>
        <label className="block">Chế độ đánh giá<select className={fieldClass} value={mode} disabled={busy} onChange={event => setMode(event.target.value as DefenseRun["mode"])}><option value="rules">Chỉ luật — làm mốc so sánh</option><option value="ai">Luật + AI — chỉ chạy khi chủ động chọn</option></select></label>
        <p className="text-sm text-ink-600">Tối đa 10 lần chạy/giờ/quản trị viên; AI tối đa 4 lần chạy/giờ, 5 tình huống/lần, thêm giới hạn của bộ điều phối AI. Chế độ AI có thể lỗi hoặc dùng dự phòng, không tính là thành công AI.</p>
        <div className="flex flex-wrap gap-3"><button className={primaryButton} disabled={busy || !selected.length} onClick={() => void start(selected)}>Chạy đã chọn ({selected.length})</button><button className={secondaryButton} disabled={busy || mode === "ai"} onClick={() => void start(data.fixtures.map(item => item.id))}>Chạy toàn bộ bằng luật</button>{busy && <button className={secondaryButton} onClick={() => { stop.current = true; }}>Dừng sau tình huống hiện tại</button>}</div>
        <div role="status" aria-live="polite" aria-atomic="true" ref={resultRef} tabIndex={-1}>{notice || "Chưa có lần chạy được khởi động trong phiên này."}</div>
      </section>
      <section className={cardClass}>
        <h2 className="text-xl font-bold text-plum-900">Lịch sử lần chạy</h2>
        <label className="block">Lọc chế độ lần chạy<select className={fieldClass} value={viewMode} disabled={busy} onChange={event => setViewMode(event.target.value)}><option value="">Tất cả</option><option value="rules">Chỉ luật</option><option value="ai">Luật + AI</option></select></label>
        <label className="block">Lần chạy đang xem<select className={fieldClass} value={visibleRuns.some(run => run.id === runId) ? runId : ""} disabled={busy} onChange={event => setRunId(event.target.value)}><option value="">Chọn lần chạy</option>{visibleRuns.map(run => <option key={run.id} value={run.id}>{run.id.slice(0, 8)} · {run.mode === "rules" ? "Chỉ luật" : "Luật + AI"} · {run.results.length}/{run.fixture_ids.length} · {new Date(run.created_at).toLocaleString("vi-VN")}</option>)}</select></label>
        {!visibleRuns.length && <p>Chưa có lần chạy phù hợp.</p>}
        {currentRun && <><p className="break-all text-sm">Engine {currentRun.engine_version} · cấu hình {currentRun.config_hash.slice(0, 12)} · manifest {currentRun.fixture_set_hash.slice(0, 12)}</p>{currentRun.results.length < currentRun.fixture_ids.length && <button className={secondaryButton} disabled={busy} onClick={() => void resume(currentRun)}>Tiếp tục lần chạy đang xem</button>}
          <details><summary className="min-h-11 cursor-pointer font-semibold text-primary">Nhật ký lần chạy</summary><ol>{currentRun.history.map((entry, index) => <li key={index} className="break-words text-sm">{entry.at} · {entry.admin_id} · {entry.action}{entry.fixture_id ? ` · ${entry.fixture_id}` : ""}</li>)}</ol></details></>}
      </section>
      <LabSummary run={currentRun} fixtures={displayFixtures} />
      <LabCases fixtures={displayFixtures} run={currentRun} busy={busy} selected={selected} onSelect={setSelected} onRun={ids => void start(ids)} onDetail={setDetailId} />
      {fixture && <LabCaseDetail fixture={fixture} result={result} run={currentRun} />}
      {fixture && currentRun && result && ["fail", "error", "degraded"].includes(result.status) && <LabProposalForm key={`${currentRun.id}:${fixture.id}`} fixture={fixture} run={currentRun} busy={busy} drillSource={drillSource ?? undefined} onCreate={input => void mutateProposal(`${endpoint}/proposals`, "POST", input)} />}
      <LabProposals proposals={data.proposals} runs={data.runs} busy={busy} onReview={(id, input) => void mutateProposal(`${endpoint}/proposals/${id}`, "PATCH", input)} />
      <LabComparison runs={data.runs} />
    </>}
  </div>;
}
