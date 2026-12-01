import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit, hashIp } from "@/lib/ratelimit";
import { extractClientIp } from "@/lib/http/ip";
import { createErrorResponse, createRateLimitResponse } from "@/lib/http/errors";
import { recordSecurityEvent } from "@/lib/security/events";
import { listPublicFeedAdvisories } from "@/lib/db/queries/advisories";
import { ADVISORY_CATEGORIES, type AdvisoryCategory } from "@/lib/db/schema";

export const revalidate = 60;

export interface PublicFeedItem {
  title: string;
  category: AdvisoryCategory;
  scenario_family: string | null;
  origin: string;
  content: unknown;
  evidence: unknown;
  sources: unknown;
  published_at: string | null;
}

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
  const limit = Math.min(50, Math.max(1, Number(searchParams.get("limit") ?? 20)));
  const offset = Math.max(0, Number(searchParams.get("offset") ?? 0));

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

  // Chỉ trả các trường công khai; tuyệt đối không lộ id nội bộ, review_note, ai_meta, created_by
  const items: PublicFeedItem[] = res.items.map((row) => ({
    title: row.title,
    category: row.category,
    scenario_family: row.scenario_family,
    origin: row.origin,
    content: row.content,
    evidence:
      row.evidence && typeof row.evidence === "object"
        ? {
            total: (row.evidence as Record<string, unknown>).total ?? 0,
            window_days: (row.evidence as Record<string, unknown>).window_days ?? 7,
          }
        : null,
    sources: row.sources ?? null,
    published_at: row.published_at ? row.published_at.toISOString() : null,
  }));

  return NextResponse.json(
    { items },
    {
      status: 200,
      headers: {
        "Cache-Control": "public, s-maxage=60, stale-while-revalidate=60",
      },
    }
  );
}
