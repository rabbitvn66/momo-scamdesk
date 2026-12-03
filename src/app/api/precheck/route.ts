import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit, hashIp } from "@/lib/ratelimit";
import { createErrorResponse, createRateLimitResponse } from "@/lib/http/errors";
import { PrecheckInputSchema } from "@/lib/precheck/types";
import { scorePrecheck } from "@/lib/precheck/score";
import { explainPrecheck } from "@/lib/precheck/explain";
import { lookupConfirmedDomain, lookupConfirmedRecipient } from "@/lib/db/queries/precheck";
import {
  analyzeUrl,
  confirmedHostCandidates,
  extractUrls,
  type UrlFinding,
} from "@/lib/precheck/url-check";
import { computeTargetHash, recordSecurityEvent } from "@/lib/security/events";
import { detectInjectionSignals } from "@/lib/security/injection";
import { normalizeAccount, normalizePhone } from "@/lib/matching/normalize";
import { issueAssessment } from "@/lib/precheck/assessment";
import { getSessionSecret } from "@/lib/config/env";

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
  const rateLimit = await checkRateLimit(`precheck:${ipHash}`);

  if (!rateLimit.allowed) {
    await recordSecurityEvent({
      code: "sec_rate_limited",
      ipHash,
      meta: { scope: "precheck" },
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

  const normalizedTarget =
    normalizePhone(parsed.data.recipient) ||
    normalizeAccount(parsed.data.recipient) ||
    parsed.data.recipient.trim();
  await recordSecurityEvent({
    code: "sec_indicator_probe",
    ipHash,
    meta: { scope: "precheck", target_hash: computeTargetHash(normalizedTarget) },
  });
  if (detectInjectionSignals(parsed.data.memo).length > 0) {
    await recordSecurityEvent({
      code: "sec_injection_suspected",
      ipHash,
      meta: { scope: "precheck" },
    });
  }

  const urlFindings: UrlFinding[] = [];
  const seenHosts = new Set<string>();
  if (parsed.data.link?.trim()) {
    const f = analyzeUrl(parsed.data.link, { assumeHostIfNoScheme: true });
    if (f && !seenHosts.has(f.host)) {
      seenHosts.add(f.host);
      urlFindings.push(f);
    }
  }
  for (const u of extractUrls(parsed.data.memo)) {
    if (urlFindings.length >= 3) break;
    const f = analyzeUrl(u);
    if (f && !seenHosts.has(f.host)) {
      seenHosts.add(f.host);
      urlFindings.push(f);
    }
  }

  for (const f of urlFindings) {
    await recordSecurityEvent({
      code: "sec_indicator_probe",
      ipHash,
      meta: { scope: "precheck_url", target_hash: computeTargetHash(f.host) },
    });
  }

  const domainCandidates = urlFindings.flatMap((f) => confirmedHostCandidates(f.host));
  const [intel, urlIntel] = await Promise.all([
    lookupConfirmedRecipient(parsed.data.recipient),
    domainCandidates.length > 0
      ? lookupConfirmedDomain(domainCandidates)
      : Promise.resolve({ available: true, matched: false }),
  ]);
  const baseResult = scorePrecheck(parsed.data, intel, urlFindings, urlIntel);
  const result = await explainPrecheck(parsed.data, baseResult, { ip: clientIp });

  const assessment_token = issueAssessment(parsed.data, baseResult, result, getSessionSecret());
  return NextResponse.json({ ...result, assessment_token },
    { status: 200, headers: { "Cache-Control": "private, no-store" } });
}
