import { NextRequest, NextResponse } from "next/server";
import { LookupInputSchema, LOOKUP_NOTICE, lookupCandidates } from "@/lib/lookup/model";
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
  const input = LookupInputSchema.safeParse(await req.json().catch(() => null));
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
    const limit = await checkRateLimit(`lookup:${hashIp(extractClientIp(req.headers))}`);
    if (!limit.allowed)
      return unavailable(createRateLimitResponse((limit.resetAt.getTime() - Date.now()) / 1000));
    const matched = await hasEligibleIndicator(candidates);
    return NextResponse.json(
      {
        result: matched ? "known_confirmed_indicator" : "no_confirmed_match",
        notice: LOOKUP_NOTICE,
        is_synthetic: true,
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
