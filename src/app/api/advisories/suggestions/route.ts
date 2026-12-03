import { NextResponse } from "next/server";
import { gte } from "drizzle-orm";
import { requireAnalyst } from "@/lib/auth/session";
import { createErrorResponse } from "@/lib/http/errors";
import { db } from "@/lib/db/client";
import { cases, securityAlerts, securityReports } from "@/lib/db/schema";
import {
  computeAdvisorySignals,
  computeSecurityDigest,
  type WhitelistedSignalCase,
} from "@/lib/advisories/signals";
import { buildTemplateAdvisoryContent } from "@/lib/advisories/draft";
import { listAdvisories, upsertSuggestedAdvisory } from "@/lib/db/queries/advisories";

export async function GET() {
  const session = await requireAnalyst();
  if (session instanceof NextResponse) return session;

  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

  try {
    const [caseRows, alertRows, reportRows] = await Promise.all([
      db
        .select({
          scenario_family: cases.scenario_family,
          created_at: cases.created_at,
          outcome: cases.outcome,
          source: cases.source,
          tactic_profile: cases.tactic_profile,
        })
        .from(cases)
        .where(gte(cases.created_at, sevenDaysAgo)),
      db
        .select({
          rule_code: securityAlerts.rule_code,
          severity: securityAlerts.severity,
          created_at: securityAlerts.created_at,
        })
        .from(securityAlerts)
        .where(gte(securityAlerts.created_at, sevenDaysAgo)),
      db
        .select({
          category: securityReports.category,
          created_at: securityReports.created_at,
        })
        .from(securityReports)
        .where(gte(securityReports.created_at, sevenDaysAgo)),
    ]);

    const whitelisted: WhitelistedSignalCase[] = caseRows.map((r) => {
      const tp =
        r.tactic_profile && typeof r.tactic_profile === "object"
          ? (r.tactic_profile as Record<string, { value?: unknown }>)
          : null;
      return {
        scenario_family: r.scenario_family,
        created_at: r.created_at,
        outcome: r.outcome,
        source: r.source,
        attack_vector: typeof tp?.attack_vector?.value === "string" ? tp.attack_vector.value : null,
        impersonated_role:
          typeof tp?.impersonated_role?.value === "string" ? tp.impersonated_role.value : null,
        requested_action:
          typeof tp?.requested_action?.value === "string" ? tp.requested_action.value : null,
        payment_channel:
          typeof tp?.payment_channel?.value === "string" ? tp.payment_channel.value : null,
      };
    });

    const suggestions = computeAdvisorySignals(whitelisted);
    for (const sug of suggestions) {
      const saved = await upsertSuggestedAdvisory({
        dedupe_key: sug.dedupe_key,
        audience: "public",
        category: sug.category,
        origin: "system_cases",
        scenario_family: sug.scenario_family,
        title: sug.title,
        content: buildTemplateAdvisoryContent(sug.scenario_family) as unknown as Record<
          string,
          unknown
        >,
        evidence: sug.evidence as unknown as Record<string, unknown>,
      });
      if (!saved.ok) throw new Error("Cannot save advisory suggestion");
    }

    const digest = computeSecurityDigest(alertRows, reportRows);
    if (digest) {
      const saved = await upsertSuggestedAdvisory({
        dedupe_key: digest.dedupe_key,
        audience: "staff",
        category: "cyber",
        origin: "system_security",
        scenario_family: null,
        title: digest.title,
        content: buildTemplateAdvisoryContent(null) as unknown as Record<string, unknown>,
        evidence: digest.evidence as unknown as Record<string, unknown>,
      });
      if (!saved.ok) throw new Error("Cannot save security digest");
    }
  } catch {
    console.error("[Advisories Suggestions Error]");
    return createErrorResponse("db_unavailable", "Không thể xác nhận đã cập nhật gợi ý. Vui lòng tải lại.");
  }

  const listRes = await listAdvisories({ status: "suggested" });
  if (!listRes.ok) {
    return createErrorResponse("db_unavailable", "Bảng advisories chưa sẵn sàng.");
  }

  return NextResponse.json({ items: listRes.items });
}
