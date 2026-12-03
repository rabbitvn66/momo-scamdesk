"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { displayLabel, displayProfileValue, displayReason, caseReference } from "@/lib/analyst/labels";
import { useParams, useSearchParams } from "next/navigation";
import { queueReturnHref } from "@/lib/analyst/queue-navigation";
import { mapApiErrorToMessage } from "@/lib/client/api";
import { TacticProfileSchema, type TacticProfile } from "@/lib/ai/schemas/tactic-profile";
import { PackagesPanel } from "@/components/analyst/PackagesPanel";
import { ReferralFeedbackPanel } from "@/components/analyst/ReferralFeedbackPanel";
import { IndicatorsPanel } from "@/components/analyst/IndicatorsPanel";
import { LinkDecisionDialog } from "@/components/analyst/LinkDecisionDialog";
import { MaskedValue } from "@/components/common/MaskedValue";
import { colorTransition, controlFocus, primaryButton, secondaryButton } from "@/components/ui/button-styles";

type Evidence = { id: string; field_path: string; excerpt: string | null; provenance: string; level: string; source: string; verified_verbatim: boolean | null };
type Entity = { id: string; type: string; value_masked: string; value_normalized?: string; confirmed_by: string | null; needs_confirmation: boolean | null };
type CaseFileMeta = { id: string; mime_type: string; size_bytes: number; delete_after: string | null; deleted_at: string | null; has_data: boolean };
type Case = {
  id: string; status: string; summary: string | null; raw_text: string | null;
  tactic_profile: unknown; scenario_family: string | null; amount_vnd: number | null;
  urgency_score: number | null; transaction_time: string | null; field_state: Record<string, string> | null;
  owner: string | null; due_at: string | null; outcome: string | null;
  created_at: string; is_synthetic: boolean; entities: Entity[]; evidence_refs: Evidence[];
  files?: CaseFileMeta[];
};
type FieldResult = { field: string; status: string; reason: string; evidence_a: string | null; evidence_b: string | null };
type CaseLink = {
  id: string; other_case_id: string; status: string; score: number;
  shared_indicators: Array<{ type: string; masked: string }>;
  field_results: FieldResult[]; counter_evidence: string[];
  config_version: string; prompt_version: string | null; decision_reason: string | null;
};
const provenanceLabels: Record<string, string> = { in_material: "Trong tài liệu", reporter_statement: "Lời người báo cáo", inferred: "AI suy luận" };
const fieldLabels: Record<string, string> = { attack_vector: "Kênh tiếp cận", impersonated_role: "Vai giả mạo", impersonated_organization: "Tổ chức giả mạo", requested_action: "Hành động yêu cầu", requested_tool: "Công cụ yêu cầu", payment_channel: "Kênh thanh toán", scenario_steps: "Các bước thủ đoạn", url_pattern: "Mẫu URL", distinctive_markers: "Dấu hiệu riêng" };
const linkLabels: Record<string, string> = { suspected_link: "Nghi liên quan", confirmed_link: "Đã xác nhận", rejected_link: "Đã từ chối" };
const resultLabels: Record<string, string> = { match: "Khớp", partial_match: "Khớp một phần", different: "Khác biệt", unknown: "Chưa rõ" };
const resultColors: Record<string, string> = {
  match: "bg-bg text-success",
  partial_match: "bg-warning-bg text-warning",
  different: "bg-danger-bg text-danger",
};
const cardClass = "min-w-0 rounded-2xl border border-line bg-surface p-4 shadow-sm sm:p-5";
const titleClass = "text-lg font-bold text-plum-900";
const inputClass = `mt-1 block min-h-12 w-full min-w-0 rounded-xl border border-line bg-surface px-3 text-sm placeholder:text-ink-600 ${colorTransition} ${controlFocus}`;
const linkClass = `rounded-sm font-semibold text-primary underline underline-offset-2 hover:text-primary-700 ${colorTransition} ${controlFocus}`;
const show = displayProfileValue;
async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, { cache: "no-store", ...init });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(mapApiErrorToMessage(response.status, data));
  return data as T;
}

export default function CaseDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const queue = useSearchParams().get("queue");
  const backHref = queueReturnHref(queue);
  const [item, setItem] = useState<Case | null>(null);
  const [links, setLinks] = useState<CaseLink[]>([]);
  const [linksError, setLinksError] = useState<string | null>(null);
  const [previewFileId, setPreviewFileId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [owner, setOwner] = useState("");
  const [dueAt, setDueAt] = useState("");
  const [outcome, setOutcome] = useState("");
  const [manualAmount, setManualAmount] = useState("");
  const [manualEntityType, setManualEntityType] = useState<"account" | "phone" | "domain" | "url">("account");
  const [manualEntityValue, setManualEntityValue] = useState("");
  const [entityValues, setEntityValues] = useState<Record<string, string>>({});
  const [selectedEntities, setSelectedEntities] = useState<Record<string, boolean>>({});
  const [reason, setReason] = useState<Record<string, string>>({});
  const load = useCallback(async () => {
    const [caseRes, linkRes] = await Promise.allSettled([
      api<{ case: Case }>(`/api/cases/${id}`),
      api<{ links: CaseLink[] }>(`/api/cases/${id}/links`),
    ]);
    if (caseRes.status === "rejected") {
      throw caseRes.reason;
    }
    const caseData = caseRes.value;
    setItem(caseData.case);
    setEntityValues(Object.fromEntries(caseData.case.entities.map(entity => [entity.id, ""])));
    setSelectedEntities({});
    setOwner(caseData.case.owner || "");
    setDueAt(caseData.case.due_at ? caseData.case.due_at.slice(0, 10) : "");
    setOutcome(caseData.case.outcome || "");
    setManualAmount(caseData.case.amount_vnd != null ? String(caseData.case.amount_vnd) : "");
    if (linkRes.status === "fulfilled") {
      setLinks(linkRes.value.links);
      setLinksError(null);
    } else {
      setLinks([]);
      setLinksError(
        linkRes.reason instanceof Error
          ? linkRes.reason.message
          : "Không tải được danh sách ca liên kết.",
      );
    }
  }, [id]);
  useEffect(() => {
    let active = true;
    load().catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : "Không tải được hồ sơ."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [load]);
  async function confirmManualOrDegraded() {
    if (!item) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const parsedAmount = manualAmount.trim() ? Number(manualAmount.trim()) : null;
      if (parsedAmount !== null && (!Number.isSafeInteger(parsedAmount) || parsedAmount < 0 || parsedAmount > 10_000_000_000)) {
        throw new Error("Số tiền phải là số nguyên từ 0 đến 10 tỷ đồng.");
      }
      const manualEntities = manualEntityValue.trim()
        ? [{ type: manualEntityType, value: manualEntityValue.trim() }]
        : undefined;
      const result = await api<{ matching?: string }>(`/api/cases/${id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          action: "analyst_confirm",
          amount_vnd: parsedAmount,
          entities: item.entities.filter(entity => selectedEntities[entity.id]).map(entity => ({ id: entity.id, value: entityValues[entity.id] || entity.value_normalized || "" })),
          ...(manualEntities ? { manual_entities: manualEntities } : {}),
        }),
      });
      setManualEntityValue("");
      await load();
      setNotice(result.matching === "completed" ? "Đã xác nhận, ghi nhật ký và chạy đối chiếu." : "Đã xác nhận và ghi nhật ký. " + (result.matching === "no_profile" ? "Chưa có hồ sơ thủ đoạn để đối chiếu." : "Đối chiếu chưa hoàn tất; cần kiểm tra lại."));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Không xác nhận được dữ liệu.");
    } finally {
      setBusy(false);
    }
  }
  async function updateCase(status?: string) {
    if (!item) return;
    setBusy(true); setError(null); setNotice(null);
    try {
      const result = await api<{ audit_saved?: boolean }>(`/api/cases/${id}`, { method: "PATCH", headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "analyst_update", owner: owner.trim(), due_at: dueAt || null, ...(status ? { status } : {}), ...(outcome ? { outcome } : {}) }) });
      await load(); setNotice(result.audit_saved ? "Đã lưu thay đổi và ghi nhật ký kiểm toán." : "Đã lưu thay đổi nhưng chưa ghi được nhật ký. Vui lòng báo người phụ trách.");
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
      await load(); setNotice("Đã lưu quyết định liên kết vào nhật ký.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Không lưu được quyết định."); }
    finally { setBusy(false); }
  }
  const parsedProfile = item ? TacticProfileSchema.safeParse(item.tactic_profile) : null;
  const profile: TacticProfile | null = parsedProfile?.success ? parsedProfile.data : null;
  return (
    <div className="mx-auto max-w-7xl space-y-5 px-4 py-6 md:px-6 md:py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link href={backHref} className={`inline-flex min-h-11 items-center text-sm ${linkClass}`}>← Hàng đợi ca</Link>
        <Link href={`/analyst/audit?target_id=${id}`} className={`inline-flex min-h-11 items-center text-sm ${linkClass}`}>Xem nhật ký kiểm toán →</Link>
      </div>
      {loading ? (
        <p role="status" className={`${cardClass} text-ink-600`}>Đang tải hồ sơ…</p>
      ) : error && !item ? (
        <p role="alert" className="rounded-xl border-l-4 border-danger bg-danger-bg p-4 text-danger">{error}</p>
      ) : !item ? (
        <p className={`${cardClass} text-ink-600`}>Không tìm thấy ca.</p>
      ) : (
        <>
          <header className="rounded-2xl border border-primary-100 bg-primary-50 p-5 sm:p-6">
            <div className="flex flex-wrap justify-between gap-4">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-primary">Hồ sơ ca {item.is_synthetic && "· Dữ liệu mô phỏng"}</p>
                <h1 className="mt-1 font-mono text-3xl font-bold text-plum-900">{caseReference(id)}</h1>
              </div>
              <div className="space-y-1 text-sm text-ink-600">
                <p className="inline-flex min-h-6 items-center rounded-full bg-primary-100 px-2 text-xs font-semibold text-plum-900">{displayLabel(item.status)}</p>
                <p className="tabular-nums">Ưu tiên: {item.urgency_score?.toFixed(1) ?? "Chưa có"}</p>
                <p>{new Date(item.created_at).toLocaleString("vi-VN")}</p>
              </div>
            </div>
            <p className="mt-5 break-words font-medium">{item.summary || "Chưa có tóm tắt. Kiểm tra dữ liệu gốc và bằng chứng."}</p>
            <p className="mt-2 text-sm text-ink-600">Nhóm thủ đoạn: {show(item.scenario_family)} · Số tiền: {item.amount_vnd == null ? "Chưa rõ" : `${item.amount_vnd.toLocaleString("vi-VN")} ₫`} · Thời điểm: {item.transaction_time ? new Date(item.transaction_time).toLocaleString("vi-VN") : "Chưa rõ"}</p>
          </header>
          <ReferralFeedbackPanel caseId={id} />
          {error && <p role="alert" className="rounded-xl border-l-4 border-danger bg-danger-bg p-4 text-danger">{error}</p>}
          {notice && <p role="status" className="rounded-xl border-l-4 border-success bg-surface p-4 text-success">{notice}</p>}
          {(item.status === "degraded" || item.status === "needs_confirmation") && (
            <section className="rounded-2xl border border-warning bg-warning-bg p-5 shadow-sm">
              <h2 className={titleClass}>
                {item.raw_text?.startsWith("[Precheck mô phỏng") ? "Xác nhận thông tin người gửi cung cấp" : item.status === "degraded" ? "Xử lý thủ công (AI chưa trích xuất được)" : "Xác nhận dữ liệu trích xuất"}
              </h2>
              <p className="mt-1 text-sm text-ink-700">
                Kiểm tra, bổ sung số tiền hoặc định danh nếu cần, sau đó xác nhận để tính lại độ ưu tiên, chạy đối chiếu và chuyển hồ sơ sang trạng thái Sẵn sàng.
              </p>
              {item.entities.length > 0 && <fieldset className="mt-4 space-y-2">
                <legend className="text-sm font-semibold">Kiểm tra định danh hiện có</legend>
                {item.entities.map(entity => <div key={entity.id} className="rounded-xl border border-line bg-surface p-3">
                  <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={!!selectedEntities[entity.id]} onChange={e => setSelectedEntities(prev => ({ ...prev, [entity.id]: e.target.checked }))} />
                    {displayLabel(entity.type)}: {entity.value_masked} · {entity.needs_confirmation || !entity.confirmed_by ? "Cần xác nhận" : "Đã xác nhận"}
                  </label>
                  {selectedEntities[entity.id] && <input aria-label={`Giá trị ${displayLabel(entity.type)}`} className={inputClass} value={entityValues[entity.id] || ""} placeholder="Nhập lại giá trị đã kiểm tra; bỏ trống để giữ giá trị hiện có" onChange={e => setEntityValues(prev => ({ ...prev, [entity.id]: e.target.value }))} />}
                </div>)}
              </fieldset>}
              <div className="mt-4 grid gap-3 sm:grid-cols-3">
                <label className="text-xs font-semibold text-ink-700">
                  Số tiền (VND)
                  <input
                    type="number"
                    min={0}
                    value={manualAmount}
                    onChange={(e) => setManualAmount(e.target.value)}
                    placeholder="Ví dụ: 5000000"
                    className={inputClass}
                  />
                </label>
                <label className="text-xs font-semibold text-ink-700">
                  Loại định danh bổ sung
                  <select
                    value={manualEntityType}
                    onChange={(e) => setManualEntityType(e.target.value as "account" | "phone" | "domain" | "url")}
                    className={inputClass}
                  >
                    <option value="account">Tài khoản ngân hàng / ví</option>
                    <option value="phone">Số điện thoại</option>
                    <option value="domain">Tên miền</option>
                    <option value="url">Đường dẫn (URL)</option>
                  </select>
                </label>
                <label className="text-xs font-semibold text-ink-700">
                  Giá trị định danh bổ sung
                  <input
                    type="text"
                    value={manualEntityValue}
                    onChange={(e) => setManualEntityValue(e.target.value)}
                    placeholder="Tùy chọn..."
                    className={inputClass}
                  />
                </label>
              </div>
              <div className="mt-4">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void confirmManualOrDegraded()}
                  className={primaryButton}
                >
                  Xác nhận & chuyển Sẵn sàng
                </button>
              </div>
            </section>
          )}
          <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <div className="min-w-0 space-y-5">
              <section className={cardClass}>
                <h2 className={titleClass}>Báo cáo gốc & Ảnh đính kèm</h2>
                <p className="mb-3 text-sm text-ink-600">Nội dung nguyên văn do người báo cáo cung cấp (tách biệt với phần diễn giải AI).</p>
                <div className="rounded-xl border border-line bg-bg p-3 text-sm whitespace-pre-wrap break-words text-ink-900">
                  {item.raw_text || "Không có nội dung văn bản."}
                </div>
                {item.files && item.files.length > 0 && (
                  <div className="mt-4 space-y-2">
                    <h3 className="text-sm font-semibold text-plum-900">Ảnh tải lên ({item.files.length})</h3>
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                      {item.files.map((file) => {
                        const expiresAt = file.delete_after ? new Date(file.delete_after) : null;
                        const expired = file.deleted_at !== null || !file.has_data || !expiresAt || !Number.isFinite(expiresAt.getTime()) || expiresAt.getTime() <= Date.now();
                        return (
                          <div key={file.id} className="rounded-xl border border-line bg-bg p-2 text-xs">
                            {expired ? (
                              <div className="flex h-28 items-center justify-center rounded-lg bg-surface p-2 text-center text-ink-600">
                                Đã hết hạn lưu trữ
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setPreviewFileId(file.id)}
                                className={`block w-full overflow-hidden rounded-lg ${controlFocus}`}
                              >
                                <img
                                  src={`/api/cases/${id}/files/${file.id}`}
                                  alt={`Ảnh đính kèm ${file.id.slice(0, 8)}`}
                                  className="h-28 w-full object-cover"
                                />
                              </button>
                            )}
                            <p className="mt-1 truncate text-ink-600">
                              {(file.size_bytes / 1024).toFixed(1)} KB · {expired || !expiresAt ? "Không còn khả dụng" : `Lưu đến ${expiresAt.toLocaleDateString("vi-VN")}`}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </section>
              {previewFileId && (
                <div
                  role="dialog"
                  aria-modal="true"
                  className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
                  onClick={() => setPreviewFileId(null)}
                >
                  <div className="relative max-h-[90vh] max-w-4xl overflow-auto rounded-2xl bg-surface p-3" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      onClick={() => setPreviewFileId(null)}
                      className={`mb-2 rounded-lg border border-line px-3 py-1 text-xs font-semibold ${controlFocus}`}
                    >
                      Đóng ảnh
                    </button>
                    <img
                      src={`/api/cases/${id}/files/${previewFileId}`}
                      alt="Ảnh đính kèm phóng to"
                      className="max-h-[80vh] w-auto rounded-lg object-contain"
                    />
                  </div>
                </div>
              )}
              <section className={cardClass}>
                <h2 className={titleClass}>Hồ sơ thủ đoạn</h2>
                <p className="mb-4 text-sm text-ink-600">Thông tin do AI trích xuất; kiểm tra nguồn trước khi kết luận.</p>
                {!profile ? (
                  <p className="text-sm text-ink-600">Chưa có hồ sơ thủ đoạn hợp lệ.</p>
                ) : (
                  <dl className="divide-y divide-line">
                    {Object.entries(fieldLabels).map(([key, label]) => {
                      const field = profile[key as keyof Omit<TacticProfile, "scenario_family">];
                      return (
                        <div key={key} className="break-words py-3">
                          <dt className="text-xs font-semibold text-ink-600">{label}</dt>
                          <dd className="mt-1 font-medium">{show(field.value)}</dd>
                          <dd className="mt-1 text-xs text-ink-600">{provenanceLabels[field.provenance] || displayLabel(field.provenance)} · Mức tin cậy: {displayLabel(field.level)}</dd>
                          {field.evidence.map((ev, index) => <dd key={index}><blockquote className="mt-2 border-l-2 border-line pl-3 text-sm text-ink-600">“{ev.excerpt}”</blockquote></dd>)}
                        </div>
                      );
                    })}
                  </dl>
                )}
              </section>
              <section className={cardClass}>
                <h2 className={`mb-3 ${titleClass}`}>Bằng chứng & định danh</h2>
                <h3 className="text-sm font-semibold">Định danh</h3>
                {item.entities.length ? (
                  <ul className="mt-2 space-y-2 text-sm">
                    {item.entities.map((entity) => (
                      <li key={entity.id} className="break-words rounded-xl border border-line p-3">
                        {displayLabel(entity.type)}: <MaskedValue value={entity.value_masked} masked={entity.value_masked} /> · {entity.confirmed_by ? `Đã xác nhận bởi ${displayLabel(entity.confirmed_by)}` : entity.needs_confirmation ? "Cần xác nhận" : "Chưa xác nhận"}
                      </li>
                    ))}
                  </ul>
                ) : <p className="text-sm text-ink-600">Chưa có định danh.</p>}
                <h3 className="mt-5 text-sm font-semibold">Tham chiếu bằng chứng</h3>
                {item.evidence_refs.length ? (
                  <ul className="mt-2 space-y-3">
                    {item.evidence_refs.map((ev) => (
                      <li key={ev.id} className="break-words border-l-2 border-line pl-3 text-sm">
                        <p className="font-medium">{displayLabel(ev.field_path)}</p>
                        <p>“{ev.excerpt || "Không có đoạn trích"}”</p>
                        <p className="text-xs text-ink-600">{provenanceLabels[ev.provenance] || displayLabel(ev.provenance)} · {displayLabel(ev.source)} · {displayLabel(ev.level)} · {ev.verified_verbatim ? "Đã kiểm tra nguyên văn" : "Chưa kiểm tra nguyên văn"}</p>
                      </li>
                    ))}
                  </ul>
                ) : <p className="text-sm text-ink-600">Chưa có tham chiếu bằng chứng.</p>}
              </section>
              <section className={cardClass}>
                <h2 className={titleClass}>Ca có thể liên quan</h2>
                <p className="mb-4 text-sm text-ink-600">Điểm tương đồng được tính theo quy tắc. Định danh trùng được hiển thị riêng.</p>
                {linksError ? (
                  <p role="alert" className="rounded-xl border-l-4 border-danger bg-danger-bg p-3 text-sm text-danger">{linksError}</p>
                ) : links.length === 0 ? (
                  <p className="text-sm text-ink-600">Chưa có ứng viên liên kết hoặc các liên kết trước đó đã được gỡ.</p>
                ) : (
                  <div className="space-y-4">
                    {links.map((link) => (
                      <article key={link.id} className="min-w-0 space-y-4 rounded-xl border border-line p-3 sm:p-4">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="flex min-w-0 flex-wrap items-center gap-2 text-sm">
                            <span className="rounded-lg bg-primary-50 px-2 py-1 text-xs font-semibold text-plum-900">{caseReference(id)}</span>
                            <svg viewBox="0 0 62 18" aria-hidden="true" className="h-5 w-14 shrink-0">
                              <path d="M6 9C19 0 43 18 56 9" stroke="var(--brand-500)" strokeWidth="2" fill="none" strokeDasharray={link.status === "confirmed_link" ? undefined : "3 3"}/>
                              <circle cx="6" cy="9" r="4" fill="var(--surface)" stroke="var(--brand-600)" strokeWidth="2"/><circle cx="56" cy="9" r="4" fill="var(--surface)" stroke="var(--brand-600)" strokeWidth="2"/>
                            </svg>
                            <Link href={`/analyst/cases/${link.other_case_id}${queue ? "?" + new URLSearchParams({queue}).toString() : ""}`} className={linkClass}>{caseReference(link.other_case_id)}</Link>
                          </div>
                          <p className="rounded-full bg-primary-100 px-2 py-1 text-xs font-semibold text-plum-900">{linkLabels[link.status] || displayLabel(link.status)}</p>
                        </div>
                        {link.shared_indicators.length > 0 && (
                          <div className="rounded-xl border border-line bg-bg p-3">
                            <h3 className="text-sm font-semibold text-plum-900">Trùng định danh</h3>
                            <p className="mb-2 text-xs text-ink-600">Không tính vào điểm thủ đoạn.</p>
                            <ul className="flex flex-wrap gap-2">
                              {link.shared_indicators.map((ind, index) => <li key={index} className="max-w-full rounded-lg border border-line bg-surface px-2 py-1 text-xs">{displayLabel(ind.type)} <MaskedValue value={ind.masked} masked={ind.masked} /></li>)}
                            </ul>
                          </div>
                        )}
                        <div>
                          <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
                            <h3 className="text-sm font-semibold text-plum-900">Tương đồng thủ đoạn</h3>
                            <strong className="text-sm tabular-nums">Điểm {link.score.toFixed(2)}</strong>
                          </div>
                          <div className="grid gap-2">
                            {(link.field_results || []).map((field, index) => (
                              <div key={index} className="min-w-0 break-words rounded-xl border border-line bg-surface p-3 text-sm">
                                <div className="mb-1 flex flex-wrap items-center gap-2">
                                  <p className="font-semibold">{displayLabel(field.field)}</p>
                                  <span className={`inline-flex min-h-6 items-center rounded-full border border-line px-2 text-xs font-semibold ${resultColors[field.status] ?? "bg-bg text-ink-600"}`}>
                                    {resultLabels[field.status] || displayLabel(field.status)}
                                  </span>
                                </div>
                                <p>{displayReason(field.reason)}</p>
                                <div className="mt-1 grid gap-2 text-ink-600 sm:grid-cols-2">
                                  {field.evidence_a && <p className="rounded-lg bg-bg p-2">Ca A: “{field.evidence_a}”</p>}
                                  {field.evidence_b && <p className="rounded-lg bg-bg p-2">Ca B: “{field.evidence_b}”</p>}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                        {link.counter_evidence?.length > 0 && (
                          <details open className="break-words rounded-xl border border-warning bg-warning-bg p-3 text-sm">
                            <summary className={`cursor-pointer rounded-sm font-semibold text-warning ${controlFocus}`}>
                              Vì sao có thể không liên quan
                            </summary>
                            <ul className="mt-2 list-disc space-y-1 pl-5">
                              {link.counter_evidence.map((value, index) => <li key={index}>{displayReason(value)}</li>)}
                            </ul>
                          </details>
                        )}
                        {link.decision_reason && <p className="break-words text-sm">Lý do quyết định trước: {link.decision_reason}</p>}
                        {(link.status === "suspected_link" || link.status === "confirmed_link") && (
                          <LinkDecisionDialog
                            linkId={link.id}
                            status={link.status}
                            busy={busy}
                            reason={reason[link.id] || ""}
                            onReasonChange={(value) => setReason({ ...reason, [link.id]: value })}
                            onDecide={(decision) => decide(link, decision)}
                          />
                        )}
                      </article>
                    ))}
                  </div>
                )}
              </section>
            </div>
            <aside className="min-w-0 space-y-5">
              <section className={cardClass}>
                <h2 className={`mb-3 ${titleClass}`}>Quản lý ca</h2>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
                  <label className="min-w-0 text-sm font-semibold">Người phụ trách<input value={owner} onChange={(event) => setOwner(event.target.value)} maxLength={100} className={inputClass} placeholder="Tên người phụ trách" /></label>
                  <label className="min-w-0 text-sm font-semibold">Hạn xử lý<input type="date" value={dueAt} onChange={(event) => setDueAt(event.target.value)} className={inputClass} /></label>
                </div>
                {item.status === "in_progress" && (
                  <label className="mt-3 block text-sm font-semibold">
                    Kết luận khi đóng ca
                    <select value={outcome} onChange={(event) => setOutcome(event.target.value)} className={inputClass}>
                      <option value="">Chọn kết luận</option><option value="confirmed_scam">Xác nhận lừa đảo</option><option value="not_scam">Không phải lừa đảo</option><option value="unknown">Chưa xác định</option>
                    </select>
                  </label>
                )}
                <div className="mt-4 flex flex-wrap gap-2">
                  <button disabled={busy} onClick={() => updateCase()} className={primaryButton}>Lưu phân công và hạn</button>
                  {item.status === "ready" && <button disabled={busy} onClick={() => updateCase("in_progress")} className={`${secondaryButton} disabled:cursor-not-allowed disabled:bg-line disabled:text-ink-600`}>Bắt đầu điều tra</button>}
                  {item.status === "in_progress" && <button disabled={busy || !outcome} onClick={() => updateCase("closed")} className={`${secondaryButton} disabled:cursor-not-allowed disabled:bg-line disabled:text-ink-600`}>Đóng ca</button>}
                </div>
              </section>
              <PackagesPanel caseId={id} caseStatus={item.status} />
              <IndicatorsPanel
                caseId={id}
                caseOutcome={item.outcome}
                isSynthetic={item.is_synthetic}
                onChanged={load}
                entities={item.entities.map((e) => ({
                  id: e.id,
                  type: e.type,
                  value_masked: e.value_masked,
                  lookup_eligible: Boolean((e as { lookup_eligible?: boolean }).lookup_eligible),
                }))}
              />
            </aside>
          </div>
        </>
      )}
    </div>
  );
}
