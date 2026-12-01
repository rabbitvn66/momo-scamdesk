import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit, hashIp } from "@/lib/ratelimit";
import { createErrorResponse, createRateLimitResponse } from "@/lib/http/errors";
import { getPublicAlertsAggregate } from "@/lib/db/queries/alerts";
import { recordSecurityEvent } from "@/lib/security/events";

export const revalidate = 60;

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

export async function GET(req: NextRequest) {
  const ipHash = hashIp(getClientIp(req));
  const rateLimit = await checkRateLimit(ipHash);

  if (!rateLimit.allowed) {
    await recordSecurityEvent({
      code: "sec_rate_limited",
      ipHash,
      meta: { scope: "alerts" },
    });
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((rateLimit.resetAt.getTime() - Date.now()) / 1000)
    );
    return createRateLimitResponse(retryAfterSeconds);
  }

  const result = await getPublicAlertsAggregate();
  if (!result.ok || !result.data) {
    return createErrorResponse(
      "db_unavailable",
      "Dữ liệu cảnh báo tạm thời không khả dụng."
    );
  }

  return NextResponse.json(result.data, {
    status: 200,
    headers: {
      "Cache-Control": "public, s-maxage=60, stale-while-revalidate=60",
    },
  });
}
