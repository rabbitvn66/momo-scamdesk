"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { mapApiErrorToMessage } from "@/lib/client/api";
import { TacticProfileSchema, type TacticProfile } from "@/lib/ai/schemas/tactic-profile";
import { PackagesPanel } from "@/components/analyst/PackagesPanel";

type Evidence = { id: string; field_path: string; excerpt: string | null; provenance: string; level: string; source: string; verified_verbatim: boolean | null };
type Entity = { id: string; type: string; value_masked: string; confirmed_by: string | null; needs_confirmation: boolean | null };
type Case = {
  id: string; status: string; summary: string | null; raw_text: string | null;
  tactic_profile: unknown; scenario_family: string | null; amount_vnd: number | null;
  urgency_score: number | null; transaction_time: string | null; field_state: Record<string, string> | null;
  owner: string | null; due_at: string | null; outcome: string | null;
  created_at: string; is_synthetic: boolean; entities: Entity[]; evidence_refs: Evidence[];
};
type FieldResult = { field: string; status: string; reason: string; evidence_a: string | null; evidence_b: string | null };
type CaseLink = {
  id: string; other_case_id: string; status: string; score: number;
  shared_indicators: Array<{ type: string; masked: string }>;
  field_results: FieldResult[]; counter_evidence: string[];
  config_version: string; prompt_version: string | null; decision_reason: string | null;
};
const statusLabels: Record<string, string> = { processing: "Đang xử lý", needs_confirmation: "Chờ xác nhận", ready: "Sẵn sàng", in_progress: "Đang điều tra", closed: "Đã đóng", degraded: "Cần nhập tay" };
const provenanceLabels: Record<string, string> = { in_material: "Trong tài liệu", reporter_statement: "Lời người báo cáo", inferred: "AI suy luận" };
const fieldLabels: Record<string, string> = { attack_vector: "Kênh tiếp cận", impersonated_role: "Vai giả mạo", impersonated_organization: "Tổ chức giả mạo", requested_action: "Hành động yêu cầu", requested_tool: "Công cụ yêu cầu", payment_channel: "Kênh thanh toán", scenario_steps: "Các bước thủ đoạn", url_pattern: "Mẫu URL", distinctive_markers: "Dấu hiệu riêng" };
const linkLabels: Record<string, string> = { suspected_link: "Nghi liên quan", confirmed_link: "Đã xác nhận", rejected_link: "Đã từ chối" };
const resultLabels: Record<string, string> = { match: "Khớp", partial_match: "Khớp một phần", different: "Khác biệt", unknown: "Chưa rõ" };
function show(value: string | string[] | null) { return Array.isArray(value) ? value.join(" · ") || "Chưa rõ" : value?.replaceAll("_", " ") || "Chưa rõ"; }
async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, { cache: "no-store", ...init });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(mapApiErrorToMessage(response.status, data));
  return data as T;
}

export default function CaseDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const [item, setItem] = useState<Case | null>(null);
  const [links, setLinks] = useState<CaseLink[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [owner, setOwner] = useState("");
  const [dueAt, setDueAt] = useState("");
  const [outcome, setOutcome] = useState("");
  const [reason, setReason] = useState<Record<string, string>>({});
  const load = useCallback(async () => {
    const [caseData, linkData] = await Promise.all([
      api<{ case: Case }>(`/api/cases/${id}`), api<{ links: CaseLink[] }>(`/api/cases/${id}/links`)
    ]);
    setItem(caseData.case);
    setLinks(linkData.links);
    setOwner(caseData.case.owner || "");
    setDueAt(caseData.case.due_at ? caseData.case.due_at.slice(0, 10) : "");
    setOutcome(caseData.case.outcome || "");
  }, [id]);
  useEffect(() => {
    let active = true;
    load().catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : "Không tải được hồ sơ."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [load]);
  async function updateCase(status?: string) {
    if (!item) return;
    setBusy(true); setError(null); setNotice(null);
    try {
      await api(`/api/cases/${id}`, { method: "PATCH", headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "analyst_update", owner: owner.trim(), due_at: dueAt || null, ...(status ? { status } : {}), ...(outcome ? { outcome } : {}) }) });
      await load(); setNotice("Đã lưu thay đổi và ghi nhật ký kiểm toán.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Không lưu được thay đổi."); }
    finally { setBusy(false); }
  }
  async function decide(link: CaseLink, decision: "confirm" | "reject" | "remove") {
    const why = reason[link.id]?.trim() || "";
    if (why.length < 5) { setError("Lý do quyết định cần ít nhất 5 ký tự."); return; }
    setBusy(true); setError(null); setNotice(null);
    try {
      await api(`/api/cases/${id}/links`, { method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ linkId: link.id, decision, reason: why }) });
      await load(); setNotice("Đã ghi quyết định liên kết và audit event.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Không lưu được quyết định."); }
    finally { setBusy(false); }
  }
  const parsedProfile = item ? TacticProfileSchema.safeParse(item.tactic_profile) : null;
  const profile: TacticProfile | null = parsedProfile?.success ? parsedProfile.data : null;
  return <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
    <Link href="/analyst" className="text-sm text-violet-700 underline">← Hàng đợi ca</Link>
    {loading ? <p role="status">Đang tải hồ sơ…</p> : error && !item ? <p role="alert" className="text-rose-700">{error}</p> : !item ? <p>Không tìm thấy ca.</p> : <>
      <header className="bg-white border rounded-xl p-6">
        <div className="flex flex-wrap justify-between gap-4"><div><p className="text-xs uppercase tracking-widest text-violet-700 font-semibold">Hồ sơ ca {item.is_synthetic && "· Dữ liệu mô phỏng"}</p><h1 className="text-3xl font-bold mt-2">#{id.slice(0, 8)}</h1><p className="text-xs text-slate-500 font-mono mt-1 break-all">{id}</p></div><div className="text-sm text-right"><p className="font-semibold">{statusLabels[item.status] || item.status}</p><p>Ưu tiên: {item.urgency_score?.toFixed(1) ?? "Chưa có"}</p><p>{new Date(item.created_at).toLocaleString("vi-VN")}</p></div></div>
        <p className="mt-5 text-slate-800">{item.summary || "Chưa có tóm tắt. Kiểm tra dữ liệu gốc và bằng chứng."}</p>
        <p className="mt-2 text-sm text-slate-600">Họ kịch bản: {show(item.scenario_family)} · Số tiền: {item.amount_vnd == null ? "Chưa rõ" : `${item.amount_vnd.toLocaleString("vi-VN")} ₫`} · Thời điểm: {item.transaction_time ? new Date(item.transaction_time).toLocaleString("vi-VN") : "Chưa rõ"}</p>
      </header>
      {error && <p role="alert" className="bg-rose-50 text-rose-700 p-3 rounded">{error}</p>}{notice && <p role="status" className="bg-emerald-50 text-emerald-800 p-3 rounded">{notice}</p>}
      <div className="grid lg:grid-cols-2 gap-6">
        <section className="bg-white border rounded-xl p-6"><h2 className="text-xl font-bold">Tactic Profile</h2><p className="text-sm text-slate-600 mb-4">Thông tin do AI trích xuất; kiểm tra nguồn trước khi kết luận.</p>
          {!profile ? <p className="text-sm text-slate-600">Chưa có hồ sơ thủ đoạn hợp lệ.</p> : <dl className="space-y-3">{Object.entries(fieldLabels).map(([key, label]) => {
            const field = profile[key as keyof Omit<TacticProfile, "scenario_family">];
            return <div key={key} className="border-t pt-3"><dt className="text-xs font-semibold text-slate-500">{label}</dt><dd className="font-medium mt-1">{show(field.value)}</dd><dd className="text-xs text-slate-500 mt-1">{provenanceLabels[field.provenance] || field.provenance} · Mức tin cậy: {field.level}</dd>{field.evidence.map((ev, index) => <blockquote key={index} className="text-sm text-slate-600 border-l-2 pl-3 mt-2">“{ev.excerpt}”</blockquote>)}</div>;
          })}</dl>}
        </section>
        <div className="space-y-6">
          <section className="bg-white border rounded-xl p-6"><h2 className="text-xl font-bold mb-3">Bằng chứng & định danh</h2>
            <h3 className="font-semibold text-sm">Định danh</h3>{item.entities.length ? <ul className="text-sm space-y-2 mt-2">{item.entities.map((entity) => <li key={entity.id} className="border rounded p-2">{entity.type}: <span className="font-mono">{entity.value_masked}</span> · {entity.confirmed_by ? `Đã xác nhận bởi ${entity.confirmed_by}` : entity.needs_confirmation ? "Cần xác nhận" : "Chưa xác nhận"}</li>)}</ul> : <p className="text-sm text-slate-600">Chưa có định danh.</p>}
            <h3 className="font-semibold text-sm mt-5">Tham chiếu bằng chứng</h3>{item.evidence_refs.length ? <ul className="space-y-3 mt-2">{item.evidence_refs.map((ev) => <li key={ev.id} className="border-l-2 pl-3 text-sm"><p className="font-medium">{fieldLabels[ev.field_path] || ev.field_path}</p><p>“{ev.excerpt || "Không có đoạn trích"}”</p><p className="text-xs text-slate-500">{provenanceLabels[ev.provenance] || ev.provenance} · {ev.source} · {ev.level} · {ev.verified_verbatim ? "Đã kiểm tra nguyên văn" : "Chưa kiểm tra nguyên văn"}</p></li>)}</ul> : <p className="text-sm text-slate-600">Chưa có tham chiếu bằng chứng.</p>}</section>
          <section className="bg-white border rounded-xl p-6"><h2 className="text-xl font-bold mb-3">Quản lý ca</h2><div className="grid sm:grid-cols-2 gap-3"><label className="text-sm">Người phụ trách<input value={owner} onChange={(event) => setOwner(event.target.value)} maxLength={100} className="block w-full border rounded p-2 mt-1" placeholder="Tên người phụ trách"/></label><label className="text-sm">Hạn xử lý<input type="date" value={dueAt} onChange={(event) => setDueAt(event.target.value)} className="block w-full border rounded p-2 mt-1"/></label></div>
            {item.status === "in_progress" && <label className="block text-sm mt-3">Kết luận khi đóng ca<select value={outcome} onChange={(event) => setOutcome(event.target.value)} className="block w-full border rounded p-2 mt-1"><option value="">Chọn kết luận</option><option value="confirmed_scam">Xác nhận lừa đảo</option><option value="not_scam">Không phải lừa đảo</option><option value="unknown">Chưa xác định</option></select></label>}
            <div className="flex flex-wrap gap-2 mt-4"><button disabled={busy} onClick={() => updateCase()} className="bg-slate-900 text-white rounded px-4 py-2 text-sm disabled:opacity-50">Lưu phân công và hạn</button>{item.status === "ready" && <button disabled={busy} onClick={() => updateCase("in_progress")} className="border rounded px-4 py-2 text-sm disabled:opacity-50">Bắt đầu điều tra</button>}{item.status === "in_progress" && <button disabled={busy || !outcome} onClick={() => updateCase("closed")} className="border rounded px-4 py-2 text-sm disabled:opacity-50">Đóng ca</button>}</div>
          </section>
        </div>
      </div>
      <section className="bg-white border rounded-xl p-6"><h2 className="text-xl font-bold">Ca có thể liên quan</h2><p className="text-sm text-slate-600 mb-4">Điểm chiến thuật do code tính. Định danh trùng được hiển thị riêng.</p>
        {links.length === 0 ? <p className="text-sm text-slate-600">Chưa có ứng viên liên kết hoặc các liên kết trước đó đã được gỡ.</p> : <div className="space-y-5">{links.map((link) => <article key={link.id} className="border rounded-lg p-4 space-y-3"><div className="flex flex-wrap justify-between gap-2"><div><Link href={`/analyst/cases/${link.other_case_id}`} className="font-semibold text-violet-700 underline">Ca #{link.other_case_id.slice(0, 8)}</Link><p className="text-xs text-slate-500">{linkLabels[link.status] || link.status}</p></div><strong>Điểm {link.score.toFixed(2)}</strong></div>
          {link.shared_indicators.length > 0 && <p className="text-sm bg-amber-50 p-2 rounded">Định danh trùng: {link.shared_indicators.map((ind) => `${ind.type} ${ind.masked}`).join(" · ")}</p>}
          <div className="grid md:grid-cols-2 gap-2">{(link.field_results || []).map((field, index) => <div key={index} className="bg-slate-50 rounded p-3 text-sm"><p className="font-semibold">{fieldLabels[field.field] || field.field}: {resultLabels[field.status] || field.status}</p><p>{field.reason}</p>{field.evidence_a && <p className="text-slate-600 mt-1">Ca A: “{field.evidence_a}”</p>}{field.evidence_b && <p className="text-slate-600">Ca B: “{field.evidence_b}”</p>}</div>)}</div>
          {link.counter_evidence?.length > 0 && <div className="text-sm"><strong>Phản bằng chứng:</strong><ul className="list-disc pl-5">{link.counter_evidence.map((value, index) => <li key={index}>{value}</li>)}</ul></div>}
          <p className="text-xs text-slate-500">Cấu hình {link.config_version} · Prompt {link.prompt_version || "không có"}</p>{link.decision_reason && <p className="text-sm">Lý do quyết định trước: {link.decision_reason}</p>}
          {(link.status === "suspected_link" || link.status === "confirmed_link") && <div><label className="text-sm font-medium">Lý do quyết định (bắt buộc, ít nhất 5 ký tự)<textarea value={reason[link.id] || ""} onChange={(event) => setReason({ ...reason, [link.id]: event.target.value })} maxLength={500} rows={2} className="block w-full border rounded p-2 mt-1"/></label><div className="flex gap-2 mt-2">{link.status === "suspected_link" && <><button disabled={busy} onClick={() => decide(link, "confirm")} className="bg-emerald-700 text-white rounded px-3 py-2 text-sm disabled:opacity-50">Xác nhận</button><button disabled={busy} onClick={() => decide(link, "reject")} className="border rounded px-3 py-2 text-sm disabled:opacity-50">Từ chối</button></>}{link.status === "confirmed_link" && <button disabled={busy} onClick={() => decide(link, "remove")} className="border border-rose-300 text-rose-700 rounded px-3 py-2 text-sm disabled:opacity-50">Gỡ liên kết</button>}</div></div>}
        </article>)}</div>}
      </section>
      <PackagesPanel caseId={id} caseStatus={item.status}/>
    </>}
  </div>;
}
