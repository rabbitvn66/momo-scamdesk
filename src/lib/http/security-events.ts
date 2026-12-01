import { recordSecurityEvent, computeTargetHash, type RecordSecurityEventInput } from "@/lib/security/events";

/** Security telemetry must not change the result of the user's request. */
export async function emitSecurityEvent(input: RecordSecurityEventInput): Promise<void> {
  try { await recordSecurityEvent(input); }
  catch { console.error("Không thể ghi sự kiện bảo mật."); }
}

export async function emitIndicatorProbe(ipHash: string, normalized: string): Promise<void> {
  try {
    await emitSecurityEvent({ code: "sec_indicator_probe", ipHash, meta: { scope: "lookup", target_hash: computeTargetHash(normalized) } });
  } catch { console.error("Không thể ghi sự kiện tra cứu."); }
}
