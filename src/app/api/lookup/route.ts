import { NextRequest, NextResponse } from "next/server";
import { BODY_LIMITS, readBoundedJson } from "@/lib/http/body";
import { LookupInputSchema, LOOKUP_NOTICE, lookupCandidates, lookupHost } from "@/lib/lookup/model";
import { lookupConfirmedDomain } from "@/lib/db/queries/precheck";
import { confirmedHostCandidates, defang } from "@/lib/precheck/url-check";
import { emitIndicatorProbe, emitSecurityEvent } from "@/lib/http/security-events";
import { hasEligibleIndicator } from "@/lib/db/queries/entities";
import { hashIp, checkRateLimit } from "@/lib/ratelimit";
import { extractClientIp } from "@/lib/http/ip";
import {
  createErrorResponse,
  createRateLimitResponse,
  type ErrorResponseBody,
} from "@/lib/http/errors";

export const runtime = "nodejs";

async function unavailable(response: NextResponse<ErrorResponseBody>) {
  // Body do helper nội bộ tạo, không phải JSON không tin cậy từ người dùng.
  const body: ErrorResponseBody = await response.json();
  return NextResponse.json(
    { ...body, result: "temporarily_unavailable", notice: LOOKUP_NOTICE, is_synthetic: true },
    {
      status: response.status,
      headers: response.headers,
    }
  );
}

/**
 * @file route.ts (/api/lookup)
 * @description API tra cứu nhanh chỉ báo lừa đảo đã xác nhận (P1: Lookup-lite) (W15).
 * Không gọi LLM, chỉ tra cứu chính xác trong danh bạ entities có lookup_eligible = true.
 */

export async function POST(req: NextRequest) {
  const bodyRead = await readBoundedJson(req, BODY_LIMITS.lookup);
  if (!bodyRead.ok && bodyRead.code === "too_large")
    return createErrorResponse("too_large", "Dữ liệu tra cứu vượt quá giới hạn cho phép.");
  const input = LookupInputSchema.safeParse(bodyRead.ok ? bodyRead.body : null);
  if (!input.success)
    return createErrorResponse(
      "invalid_input",
      "Vui lòng nhập một định danh hợp lệ, tối đa 512 ký tự."
    );
  const candidates = lookupCandidates(input.data);
  if (!candidates.length)
    return createErrorResponse(
      "invalid_input",
      "Định dạng định danh không hợp lệ với loại đã chọn."
    );
  try {
    const host = lookupHost(input.data);
    if ((input.data.type === "domain" || input.data.type === "url" || /^https?:\/\//i.test(input.data.identifier)) && !host)
      return createErrorResponse("invalid_input", "Địa chỉ website không hợp lệ.");
    const ipHash = hashIp(extractClientIp(req.headers));
    await emitIndicatorProbe(ipHash, host?.host ?? candidates[0].normalized);
    const limit = await checkRateLimit(`lookup:${ipHash}`);
    if (!limit.allowed) {
      await emitSecurityEvent({ code: "sec_rate_limited", ipHash, meta: { scope: "lookup" } });
      return unavailable(createRateLimitResponse((limit.resetAt.getTime() - Date.now()) / 1000));
    }
    const domain = host ? await lookupConfirmedDomain(confirmedHostCandidates(host.host)) : null;
    if (domain && !domain.available) return unavailable(createErrorResponse("db_unavailable", "Tra cứu tạm thời không khả dụng. Vui lòng thử lại sau."));
    const matched = domain ? domain.matched : await hasEligibleIndicator(candidates);
    return NextResponse.json(
      {
        result: matched ? "known_confirmed_indicator" : "no_confirmed_match",
        notice: LOOKUP_NOTICE,
        is_synthetic: true,
        ...(host ? { defanged_host: defang(host.host) } : {}),
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return unavailable(
      createErrorResponse(
        "db_unavailable",
        "Tra cứu tạm thời không khả dụng. Vui lòng thử lại sau."
      )
    );
  }
}
