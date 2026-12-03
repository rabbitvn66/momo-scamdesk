import { createHash, createHmac } from "node:crypto";
import { and, desc, eq, sql } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { auditEvents, cases, entities } from "@/lib/db/schema";
import { maskIdentifier, normalizeAccount, normalizePhone } from "@/lib/matching/normalize";
import { calculateUrgencyScore } from "@/lib/triage/urgency";
import type { PrecheckReader } from "@/lib/db/queries/precheck";
import type { PrecheckInput, PrecheckResult } from "./types";
import type { UrlFinding } from "./url-check";
import { defang } from "./url-check";

const digest = (value: string) => createHash("sha256").update(value).digest("hex");

export class ReferralConflict extends Error {}
export class ReferralInvalidInput extends Error {}
export class ReferralLowRisk extends Error {}

export function referralToken(key: string, requesterSecret: string, serverSecret: string): string {
  return createHmac("sha256", serverSecret).update(`precheck-referral:v1:${key}:${requesterSecret}`).digest("hex");
}

export function normalizedDemoRecipient(value: string): { type: "account" | "phone"; normalized: string } | null {
  const upper = value.trim().toUpperCase();
  if (/^DEMO-ACC-[A-Z0-9]+(?:-[A-Z0-9]+)*$/.test(upper)) {
    const normalized = normalizeAccount(upper);
    return normalized === upper ? { type: "account", normalized } : null;
  }
  if (/^DEMO-PHONE-[A-Z0-9]+(?:-[A-Z0-9]+)*$/.test(upper)) {
    const normalized = normalizePhone(upper);
    return normalized === upper ? { type: "phone", normalized } : null;
  }
  return null;
}

export async function createReferral(input: PrecheckInput, key: string, requesterSecret: string, serverSecret: string,
  assess: (reader: PrecheckReader) => Promise<{ scored: PrecheckResult; urlFindings: UrlFinding[] }>) {
  const keyHash = digest(key);
  const requesterHash = digest(requesterSecret);
  const fingerprint = digest(JSON.stringify(input));
  const accessToken = referralToken(key, requesterSecret, serverSecret);
  const tokenHash = digest(accessToken);
  return db.transaction(async tx => {
    // This database lock serializes all requests for the same random key, even
    // across server instances. The audit row and case commit together.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${keyHash}))`);
    const [previous] = await tx.select({ caseId: auditEvents.target_id, detail: auditEvents.detail })
      .from(auditEvents)
      .where(and(eq(auditEvents.action, "precheck_referred"), sql`${auditEvents.detail}->>'key_hash' = ${keyHash}`))
      .orderBy(desc(auditEvents.created_at)).limit(1);
    if (previous) {
      const detail = previous.detail as Record<string, unknown> | null;
      if (detail?.requester_hash !== requesterHash || detail?.fingerprint !== fingerprint) {
        throw new ReferralConflict("Khóa gửi lại đã được dùng với dữ liệu hoặc phiên khác. Hãy kiểm tra rủi ro lại.");
      }
      const [existing] = await tx.select({ id: cases.id, createdAt: cases.created_at, status: cases.status, accessToken: cases.access_token })
        .from(cases).where(eq(cases.id, previous.caseId)).limit(1);
      if (!existing || existing.accessToken !== tokenHash) throw new ReferralConflict("Không thể khôi phục yêu cầu này.");
      return { caseId: existing.id, createdAt: existing.createdAt, status: existing.status, accessToken, replayed: true };
    }

    const recipient = normalizedDemoRecipient(input.recipient);
    if (!recipient) throw new ReferralInvalidInput("Chỉ chấp nhận định danh mô phỏng DEMO-ACC hoặc DEMO-PHONE hợp lệ.");
    const { scored, urlFindings } = await assess(tx);
    if (scored.level === "low") throw new ReferralLowRisk("Chỉ giao dịch có mức rủi ro trung bình hoặc cao mới có thể gửi chuyên viên xem xét.");
    if (urlFindings.some(finding => !finding.host.endsWith(".example"))) {
      throw new ReferralInvalidInput("Yêu cầu mô phỏng chỉ lưu liên kết dùng tên miền .example.");
    }
    const summary = `Yêu cầu chuyên viên xem xét giao dịch mô phỏng ${scored.level === "high" ? "rủi ro cao" : "rủi ro trung bình"}; chưa thực hiện chuyển tiền.`;
    const masked = maskIdentifier(recipient.normalized);
    const rawText = [
      "[Precheck mô phỏng — người gửi tự khai; giao dịch chưa được xác nhận xảy ra]",
      `Người nhận: ${masked}`,
      input.recipient_bank ? `Ngân hàng/Ví: ${input.recipient_bank}` : null,
      `Số tiền dự kiến: ${input.amount_vnd} VND`,
      input.memo ? `Lời nhắn: ${input.memo}` : null,
      `Mức rủi ro tại thời điểm kiểm tra: ${scored.level} (${scored.score} điểm)`,
      `Tín hiệu: ${scored.signals.map(signal => signal.code).join(", ") || "không có"}`,
      urlFindings.length ? `Liên kết (defang): ${urlFindings.map(finding => defang(finding.host)).join("; ")}` : null,
    ].filter(Boolean).join("\n");

    const [created] = await tx.insert(cases).values({
      source: "reporter", is_synthetic: true, status: "needs_confirmation", access_token: tokenHash,
      raw_text: rawText, summary, amount_vnd: input.amount_vnd, transaction_time: null,
      urgency_score: calculateUrgencyScore({ amountVnd: input.amount_vnd }),
      field_state: { recipient: "needs_confirmation", amount_vnd: "reporter_statement" },
    }).returning({ id: cases.id, createdAt: cases.created_at });
    if (!created) throw new Error("Case insertion returned no row");
    await tx.insert(entities).values([
      { case_id: created.id, type: recipient.type, value_normalized: recipient.normalized,
        value_masked: masked, bank: input.recipient_bank || null, needs_confirmation: true, lookup_eligible: false },
      ...urlFindings.filter(finding => finding.host.endsWith(".example") && finding.signals.length > 0).map(finding => ({
        case_id: created.id, type: "domain" as const, value_normalized: finding.host,
        value_masked: maskIdentifier(finding.host), needs_confirmation: true, lookup_eligible: false,
      })),
    ]);
    await tx.insert(auditEvents).values({
      actor: "reporter", action: "precheck_referred", target_type: "case", target_id: created.id,
      detail: { key_hash: keyHash, requester_hash: requesterHash, fingerprint,
        level: scored.level, score: scored.score, signal_codes: scored.signals.map(signal => signal.code),
        config_version: scored.config_version, intel_available: scored.intel_available,
        provenance: "synthetic_reporter_precheck", amount_is_planned: true },
    });
    return { caseId: created.id, createdAt: created.createdAt, status: "needs_confirmation" as const, accessToken, replayed: false };
  });
}

export async function isPrecheckReferral(caseId: string): Promise<boolean> {
  const [row] = await db.select({ id: auditEvents.id }).from(auditEvents)
    .where(and(eq(auditEvents.action, "precheck_referred"), eq(auditEvents.target_type, "case"), eq(auditEvents.target_id, caseId))).limit(1);
  return Boolean(row);
}

export async function getReferralSnapshot(caseId: string) {
  const [row] = await db.select({ detail: auditEvents.detail, createdAt: auditEvents.created_at })
    .from(auditEvents).where(and(eq(auditEvents.action, "precheck_referred"), eq(auditEvents.target_id, caseId)))
    .limit(1);
  if (!row) return null;
  const detail = row.detail as Record<string, unknown> | null;
  return { submitted_at: row.createdAt.toISOString(), level: detail?.level, score: detail?.score,
    signal_codes: detail?.signal_codes, config_version: detail?.config_version,
    intel_available: detail?.intel_available, amount_is_planned: true };
}
