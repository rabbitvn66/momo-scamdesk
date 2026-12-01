import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit, hashIp } from "@/lib/ratelimit";
import { createErrorResponse, createRateLimitResponse } from "@/lib/http/errors";
import { PrecheckInputSchema } from "@/lib/precheck/types";
import { scorePrecheck } from "@/lib/precheck/score";
import { lookupConfirmedDomain, lookupConfirmedRecipient } from "@/lib/db/queries/precheck";
import {
  analyzeUrl,
  confirmedHostCandidates,
  defang,
  extractUrls,
  type UrlFinding,
} from "@/lib/precheck/url-check";
import {
  maskIdentifier,
  normalizeAccount,
  normalizePhone,
} from "@/lib/matching/normalize";
import { calculateUrgencyScore } from "@/lib/triage/urgency";
import { insertCase } from "@/lib/db/queries/cases";
import { insertEntities } from "@/lib/db/queries/entities";
import { logAuditEvent } from "@/lib/db/queries/audit";
import { recordSecurityEvent } from "@/lib/security/events";

function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = req.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "unknown";
}

export async function POST(req: NextRequest) {
  const clientIp = getClientIp(req);
  const ipHash = hashIp(clientIp);
  const rateLimit = await checkRateLimit(`precheck_refer:${ipHash}`);

  if (!rateLimit.allowed) {
    await recordSecurityEvent({
      code: "sec_rate_limited",
      ipHash,
      meta: { scope: "precheck_refer" },
    });
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((rateLimit.resetAt.getTime() - Date.now()) / 1000)
    );
    return createRateLimitResponse(retryAfterSeconds);
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return createErrorResponse("invalid_input", "Dữ liệu JSON không hợp lệ.");
  }

  const parsed = PrecheckInputSchema.safeParse(body);
  if (!parsed.success) {
    return createErrorResponse(
      "invalid_input",
      parsed.error.issues[0]?.message ?? "Dữ liệu đầu vào không hợp lệ."
    );
  }

  const input = parsed.data;
  const urlFindings: UrlFinding[] = [];
  const seenHosts = new Set<string>();
  if (input.link?.trim()) {
    const f = analyzeUrl(input.link, { assumeHostIfNoScheme: true });
    if (f && !seenHosts.has(f.host)) {
      seenHosts.add(f.host);
      urlFindings.push(f);
    }
  }
  for (const u of extractUrls(input.memo)) {
    if (urlFindings.length >= 3) break;
    const f = analyzeUrl(u);
    if (f && !seenHosts.has(f.host)) {
      seenHosts.add(f.host);
      urlFindings.push(f);
    }
  }
  const domainCandidates = urlFindings.flatMap((f) => confirmedHostCandidates(f.host));
  const [intel, urlIntel] = await Promise.all([
    lookupConfirmedRecipient(input.recipient),
    domainCandidates.length > 0
      ? lookupConfirmedDomain(domainCandidates)
      : Promise.resolve({ available: true, matched: false }),
  ]);
  const scored = scorePrecheck(input, intel, urlFindings, urlIntel);

  if (scored.level === "low") {
    return createErrorResponse(
      "invalid_input",
      "Chỉ giao dịch có mức rủi ro trung bình hoặc cao mới có thể gửi chuyên viên xem xét."
    );
  }

  const normalizedPhone = normalizePhone(input.recipient);
  const normalizedAccount = normalizeAccount(input.recipient);
  const entityType = normalizedPhone ? "phone" : "account";
  const valueNormalized = normalizedPhone || normalizedAccount || input.recipient.trim();
  const valueMasked = maskIdentifier(valueNormalized);

  const urgencyScore = calculateUrgencyScore({
    amountVnd: input.amount_vnd,
    transactionTime: new Date(),
  });

  const structuredRawText = [
    "[Precheck mô phỏng]",
    `Người nhận: ${valueMasked}`,
    input.recipient_bank ? `Ngân hàng/Ví: ${input.recipient_bank}` : null,
    `Số tiền: ${input.amount_vnd} VND`,
    input.memo ? `Lời nhắn: ${input.memo}` : null,
    `Mức rủi ro: ${scored.level} (${scored.score} điểm)`,
    `Tín hiệu: ${scored.signals.map((s) => s.code).join(", ") || "không có"}`,
    urlFindings.length > 0
      ? `Liên kết (defang): ${urlFindings.map((f) => `${defang(f.host)} [${f.signals.join(",")}]`).join("; ")}`
      : null,
  ]
    .filter(Boolean)
    .join("\n");

  try {
    const caseId = await insertCase({
      source: "reporter",
      is_synthetic: true,
      status: "ready",
      raw_text: structuredRawText,
    });

    await insertEntities([
      {
        case_id: caseId,
        type: entityType,
        value_normalized: valueNormalized,
        value_masked: valueMasked,
        needs_confirmation: true,
        lookup_eligible: false,
      },
      ...urlFindings
        .filter((f) => f.signals.length > 0)
        .map((f) => ({
          case_id: caseId,
          type: "domain" as const,
          value_normalized: f.host,
          value_masked: maskIdentifier(f.host),
          needs_confirmation: true,
          lookup_eligible: false,
        })),
    ]);

    await logAuditEvent({
      actor: "reporter",
      action: "precheck_referred",
      target_type: "case",
      target_id: caseId,
      detail: {
        level: scored.level,
        score: scored.score,
        signal_codes: scored.signals.map((s) => s.code),
        urgency_score: urgencyScore,
      },
    });

    return NextResponse.json(
      {
        ok: true,
        case_id: caseId,
        message: "Đã gửi chuyên viên xem xét (mô phỏng). Hệ thống không tự chặn hay hoàn tiền.",
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("[Precheck Refer Error]:", error);
    return createErrorResponse(
      "db_unavailable",
      "Không thể gửi chuyên viên xem xét lúc này. Vui lòng thử lại sau."
    );
  }
}
