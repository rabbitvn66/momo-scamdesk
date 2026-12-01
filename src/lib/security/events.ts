import crypto from "crypto";
import { and, count, eq, gte, sql } from "drizzle-orm";
import { audit } from "@/lib/audit";
import { getSessionSecret } from "@/lib/config/env";
import { db } from "@/lib/db/client";
import { auditEvents } from "@/lib/db/schema";
import { SECURITY_RULES_V1, type SecurityEventCode } from "./config";
import { evaluateSecurityRules } from "./rules";

export function computeTargetHash(normalizedValue: string): string {
  const secret = getSessionSecret();
  return crypto
    .createHmac("sha256", secret)
    .update(normalizedValue.trim())
    .digest("hex")
    .slice(0, 16);
}

export interface RecordSecurityEventInput {
  code: SecurityEventCode;
  ipHash: string;
  meta?: {
    scope?: string;
    target_hash?: string;
  };
}

export async function recordSecurityEvent(
  input: RecordSecurityEventInput
): Promise<void> {
  const ip12 = input.ipHash.slice(0, 12);
  const scope = input.meta?.scope ?? "unknown";

  try {
    const tenMinutesAgo = new Date(Date.now() - 10 * 60 * 1000);
    const existing = await db
      .select({ value: count() })
      .from(auditEvents)
      .where(
        and(
          eq(auditEvents.action, input.code),
          gte(auditEvents.created_at, tenMinutesAgo),
          sql`${auditEvents.detail}->>'ip' = ${ip12}`
        )
      );

    const recentCount = Number(existing[0]?.value ?? 0);
    if (recentCount >= SECURITY_RULES_V1.max_events_per_10m_per_ip_code) {
      return;
    }

    await audit({
      actor: "system",
      action: input.code,
      targetType: "security",
      targetId: input.code,
      detail: {
        ip: ip12,
        scope,
        ...(input.meta?.target_hash ? { target_hash: input.meta.target_hash } : {}),
      },
    });
  } catch (error) {
    console.error("[SecurityEvent Record Error]:", error);
  }

  try {
    await evaluateSecurityRules(input.code, input.ipHash);
  } catch (error) {
    console.error("[SecurityEvent Evaluate Error]:", error);
  }
}
