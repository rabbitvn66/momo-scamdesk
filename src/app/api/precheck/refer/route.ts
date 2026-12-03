import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { checkRateLimit, hashIp } from "@/lib/ratelimit";
import { createErrorResponse, createRateLimitResponse } from "@/lib/http/errors";
import { PrecheckInputSchema } from "@/lib/precheck/types";
import {
  analyzeUrl,
  extractUrls,
  type UrlFinding,
} from "@/lib/precheck/url-check";
import { createReferral, ReferralConflict, ReferralInvalidInput, ReferralLowRisk } from "@/lib/precheck/referral";
import { AssessmentError, verifyAssessment } from "@/lib/precheck/assessment";
import { recordSecurityEvent } from "@/lib/security/events";
import { getSessionSecret } from "@/lib/config/env";

const ReferralRequestSchema = PrecheckInputSchema.extend({
  idempotency_key: z.string().regex(/^[a-f0-9]{64}$/, "Khóa gửi yêu cầu không hợp lệ."),
  requester_secret: z.string().regex(/^[a-f0-9]{64}$/, "Phiên gửi yêu cầu không hợp lệ."),
  assessment_token: z.string().min(1, "Cần kiểm tra rủi ro trước khi gửi.").max(16_384),
});
const NO_STORE = { "Cache-Control": "private, no-store" };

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

  const parsed = ReferralRequestSchema.safeParse(body);
  if (!parsed.success) {
    return createErrorResponse(
      "invalid_input",
      parsed.error.issues[0]?.message ?? "Dữ liệu đầu vào không hợp lệ."
    );
  }

  const { idempotency_key, requester_secret, assessment_token, ...input } = parsed.data;

  try {
    const secret = getSessionSecret();
    const saved = await createReferral(input, idempotency_key, requester_secret, secret, async () => {
      const scored = verifyAssessment(input, assessment_token, secret);
      const urlFindings: UrlFinding[] = [];
      const seenHosts = new Set<string>();
      if (input.link?.trim()) {
        const finding = analyzeUrl(input.link, { assumeHostIfNoScheme: true });
        if (finding && !seenHosts.has(finding.host)) {
          seenHosts.add(finding.host);
          urlFindings.push(finding);
        }
      }
      for (const url of extractUrls(input.memo)) {
        if (urlFindings.length >= 3) break;
        const finding = analyzeUrl(url);
        if (finding && !seenHosts.has(finding.host)) {
          seenHosts.add(finding.host);
          urlFindings.push(finding);
        }
      }
      return { scored, urlFindings };
    });
    return NextResponse.json(
      {
        ok: true,
        case_id: saved.caseId, access_token: saved.accessToken, submitted_at: saved.createdAt.toISOString(),
        status: saved.status, replayed: saved.replayed,
        message: "Đã gửi chuyên viên xem xét. Vui lòng tạm dừng giao dịch và xác minh qua kênh chính thức.",
      },
      { status: saved.replayed ? 200 : 201, headers: NO_STORE }
    );
  } catch (error) {
    if (error instanceof ReferralInvalidInput || error instanceof ReferralLowRisk || error instanceof AssessmentError) return NextResponse.json({ error: { code: "invalid_input", message: error.message } }, { status: 400, headers: NO_STORE });
    if (error instanceof ReferralConflict) return NextResponse.json({ error: { code: "conflict", message: error.message } }, { status: 409, headers: NO_STORE });
    console.error("[Precheck Refer Error]");
    return createErrorResponse(
      "db_unavailable",
      "Không thể gửi chuyên viên xem xét lúc này. Vui lòng thử lại sau."
    );
  }
}
