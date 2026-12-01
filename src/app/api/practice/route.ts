import { NextRequest, NextResponse } from "next/server";
import { createErrorResponse } from "@/lib/http/errors";
import { TrainingRequestSchema } from "@/lib/sim/training-schema";
import { finishTraining, trainingTurn } from "@/lib/sim/training";
import { readTrainingSession } from "@/lib/sim/training-session";
import { getSessionSecret } from "@/lib/config/env";
import { checkRateLimit, hashIp } from "@/lib/ratelimit";
import { extractClientIp } from "@/lib/http/ip";
import { createRateLimitResponse } from "@/lib/http/errors";
import { emitSecurityEvent } from "@/lib/http/security-events";
import { detectInjectionSignals } from "@/lib/security/injection";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * @file route.ts (/api/practice)
 * @description API phục vụ chế độ luyện tập P1: Practice-lite (W14).
 * Giới hạn tối đa N lượt chat với AI đóng vai simulator persona.
 */

export async function POST(req: NextRequest) {
  const raw: unknown = await req.json().catch(() => null);
  const parsed = TrainingRequestSchema.safeParse(raw);
  if (!parsed.success)
    return createErrorResponse("invalid_input", "Lựa chọn hoặc thông tin phiên không hợp lệ.");
  try {
    getSessionSecret();
  } catch {
    return createErrorResponse(
      "degraded",
      "Chương trình chưa được cấu hình. Vui lòng liên hệ người phụ trách."
    );
  }
  const body = parsed.data;
  try {
    const ipHash = hashIp(extractClientIp(req.headers));
    if (body.action === "choose" && detectInjectionSignals(body.message).length > 0)
      await emitSecurityEvent({ code: "sec_injection_suspected", ipHash, meta: { scope: "practice" } });
    const limit = await checkRateLimit(`practice:${ipHash}`);
    if (!limit.allowed) {
      await emitSecurityEvent({ code: "sec_rate_limited", ipHash, meta: { scope: "practice" } });
      return createRateLimitResponse((limit.resetAt.getTime() - Date.now()) / 1000);
    }
    if (body.action === "start") return NextResponse.json(await trainingTurn([]));
    const session = await readTrainingSession(body.token);
    if (!session)
      return createErrorResponse(
        "invalid_input",
        "Phiên đã hết hạn hoặc không hợp lệ. Vui lòng mở phiên mới."
      );
    const result =
      body.action === "finish"
        ? await finishTraining(session.choices)
        : await trainingTurn([...session.choices, body.choice]);
    return NextResponse.json(result);
  } catch {
    return createErrorResponse(
      "invalid_input",
      "Lựa chọn không phù hợp với lượt hiện tại hoặc phiên đã kết thúc."
    );
  }
}
