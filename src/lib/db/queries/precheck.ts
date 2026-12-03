import { and, eq, inArray, or } from "drizzle-orm";
import { db } from "@/lib/db/client";
import { cases, entities } from "@/lib/db/schema";
import { confirmedIndicatorCondition } from "@/lib/db/queries/indicators";
import { normalizeAccount, normalizePhone } from "@/lib/matching/normalize";
import type { PrecheckIntelResult } from "@/lib/precheck/types";
export type PrecheckReader = typeof db | Parameters<Parameters<typeof db.transaction>[0]>[0];

export async function lookupConfirmedRecipient(
  recipient: string,
  reader: PrecheckReader = db
): Promise<PrecheckIntelResult> {
  const normalizedPhone = normalizePhone(recipient);
  const normalizedAccount = normalizeAccount(recipient);

  const candidates = [];
  if (normalizedPhone) {
    candidates.push(
      and(eq(entities.type, "phone"), eq(entities.value_normalized, normalizedPhone))
    );
  }
  if (normalizedAccount) {
    candidates.push(
      and(eq(entities.type, "account"), eq(entities.value_normalized, normalizedAccount))
    );
  }

  if (candidates.length === 0) {
    return { available: true, matched: false };
  }

  try {
    const rows = await reader
      .select({
        scenario_family: cases.scenario_family,
      })
      .from(entities)
      .innerJoin(cases, eq(entities.case_id, cases.id))
      .where(
        and(
          confirmedIndicatorCondition(),
          or(...candidates)
        )
      )
      .limit(1);

    if (rows.length > 0) {
      return {
        available: true,
        matched: true,
        scenario_family: rows[0]?.scenario_family ?? undefined,
      };
    }

    return { available: true, matched: false };
  } catch {
    console.error("[Precheck Intel Query Error]");
    return { available: false, matched: false };
  }
}

export async function lookupConfirmedDomain(
  candidates: string[],
  reader: PrecheckReader = db
): Promise<PrecheckIntelResult> {
  const limited = Array.from(
    new Set(
      candidates
        .map((c) => c.trim().toLowerCase().replace(/\.+$/, "").replace(/^www\./, ""))
        .filter(Boolean)
    )
  ).slice(0, 12);

  if (limited.length === 0) {
    return { available: true, matched: false };
  }

  try {
    const rows = await reader
      .select({
        scenario_family: cases.scenario_family,
      })
      .from(entities)
      .innerJoin(cases, eq(entities.case_id, cases.id))
      .where(
        and(
          confirmedIndicatorCondition(),
          inArray(entities.type, ["domain", "url"]),
          inArray(entities.value_normalized, limited)
        )
      )
      .limit(1);

    if (rows.length > 0) {
      return {
        available: true,
        matched: true,
        scenario_family: rows[0]?.scenario_family ?? undefined,
      };
    }

    return { available: true, matched: false };
  } catch {
    console.error("[Precheck Domain Intel Query Error]");
    return { available: false, matched: false };
  }
}
