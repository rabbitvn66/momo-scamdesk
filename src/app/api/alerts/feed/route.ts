import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit, hashIp } from "@/lib/ratelimit";
import { extractClientIp } from "@/lib/http/ip";
import { createErrorResponse, createRateLimitResponse } from "@/lib/http/errors";
import { recordSecurityEvent } from "@/lib/security/events";
import { listPublicFeedAdvisories } from "@/lib/db/queries/advisories";
import { toPublicFeedItem, type PublicFeedItem } from "@/lib/advisories/public-feed";
import { ADVISORY_CATEGORIES, type AdvisoryCategory } from "@/lib/db/schema";

// Withdrawal/expiry must not be hidden by CDN stale-while-revalidate.
export const dynamic = "force-dynamic";
export type { PublicFeedItem } from "@/lib/advisories/public-feed";

export async function GET(req: NextRequest) {
  const clientIp = extractClientIp(req.headers, "unknown");
  const ipHash = hashIp(clientIp);
  const rateLimit = await checkRateLimit(`alerts_feed:${ipHash}`);

  if (!rateLimit.allowed) {
    await recordSecurityEvent({
      code: "sec_rate_limited",
      ipHash,
      meta: { scope: "alerts_feed" },
    });
    const retryAfter = Math.max(
      1,
      Math.ceil((rateLimit.resetAt.getTime() - Date.now()) / 1000)
    );
    return createRateLimitResponse(retryAfter);
  }

  const { searchParams } = new URL(req.url);
  const catParam = searchParams.get("category");
  const familyParam = searchParams.get("scenario_family")?.trim() || undefined;
  if (familyParam && familyParam.length > 64) {
    return createErrorResponse("invalid_input", "Nhóm thủ đoạn không hợp lệ.");
  }
  const limit = Number(searchParams.get("limit") ?? 20);
  const offset = Number(searchParams.get("offset") ?? 0);
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 50 || !Number.isSafeInteger(offset) || offset < 0 || offset > 1000000) {
    return createErrorResponse("invalid_input", "Tham số phân trang không hợp lệ.");
  }

  const category =
    catParam && (ADVISORY_CATEGORIES as readonly string[]).includes(catParam)
      ? (catParam as AdvisoryCategory)
      : undefined;

  const res = await listPublicFeedAdvisories({
    category,
    scenario_family: familyParam,
    limit,
    offset,
  });

  if (!res.ok) {
    return createErrorResponse(
      "db_unavailable",
      "Bảng tin cảnh báo tạm thời không khả dụng."
    );
  }

  const items = res.items.map(toPublicFeedItem).filter((item): item is PublicFeedItem => item !== null);
  // Invalid stored content is withheld, but must not prevent a withdrawal of
  // another valid item. Distinguish a partial feed from a real empty feed.
  return NextResponse.json(
    { items, incomplete: items.length !== res.items.length },
    {
      status: 200,
      headers: {
        "Cache-Control": "no-store, max-age=0",
      },
    }
  );
}
