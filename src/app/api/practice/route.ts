import { NextRequest, NextResponse } from "next/server";
import { BODY_LIMITS, readBoundedJson } from "@/lib/http/body";
import { requireAnalyst } from "@/lib/auth/session";
import { audit } from "@/lib/audit";
import { createErrorResponse, createRateLimitResponse } from "@/lib/http/errors";
import {
  AssignmentProgressSchema, AssignmentResultSchema, TrainingRequestSchema,
  TrainingRevealSchema, TRAINING_SCENARIO_VERSION,
} from "@/lib/sim/training-schema";
import { finishTraining, trainingTurn } from "@/lib/sim/training";
import { readTrainingSession } from "@/lib/sim/training-session";
import { scoreTraining } from "@/lib/sim/training-scenario";
import {
  advanceDrillAssignment, getDrillAssignment, getDrillVariantForAssignment, getWorkNotice, isDrillBatchActive, startDrillAssignment,
} from "@/lib/db/queries/drills";
import { getSessionSecret } from "@/lib/config/env";
import { checkRateLimit, hashIp } from "@/lib/ratelimit";
import { extractClientIp } from "@/lib/http/ip";
import { detectInjectionSignals } from "@/lib/security/injection";

export const runtime = "nodejs";
export const maxDuration = 60;
export const dynamic = "force-dynamic";
const noStore = { "Cache-Control": "no-store" };
const stale = () => createErrorResponse("invalid_input", "Yêu cầu đã thay đổi hoặc đã kết thúc. Vui lòng tải lại hộp thư.");
// Pending completion is an ordinary work receipt, not a disclosure of the program.
const pendingReveal = { finished: true, result_pending: true,
  message: "Đã ghi nhận việc xử lý yêu cầu. Bạn có thể quay lại hàng đợi công việc." } as const;

export async function GET() {
  const session = await requireAnalyst();
  if (session instanceof NextResponse) return session;
  if (!session.userId) return createErrorResponse("unauthorized", "Vui lòng đăng nhập lại.");
  try {
    return NextResponse.json(await getWorkNotice(session.userId), { headers: noStore });
  } catch {
    return createErrorResponse("db_unavailable", "Chưa tải được thông báo công việc. Vui lòng thử lại sau.");
  }
}

export async function POST(req: NextRequest) {
  const session = await requireAnalyst();
  if (session instanceof NextResponse) return session;
  const analystId = session.userId;
  if (!analystId) return createErrorResponse("unauthorized", "Vui lòng đăng nhập lại.");
  const bodyRead = await readBoundedJson(req, BODY_LIMITS.practice);
  if (!bodyRead.ok && bodyRead.code === "too_large") return createErrorResponse("too_large", "Dữ liệu phiên luyện tập vượt quá giới hạn cho phép.");
  const parsed = TrainingRequestSchema.safeParse(bodyRead.ok ? bodyRead.body : null);
  if (!parsed.success) return createErrorResponse("invalid_input", "Lựa chọn hoặc thông tin phiên không hợp lệ.");
  try { getSessionSecret(); } catch {
    return createErrorResponse("degraded", "Chưa thể mở yêu cầu. Vui lòng liên hệ người phụ trách.");
  }
  const body = parsed.data;
  const token = body.action === "start" ? null : await readTrainingSession(body.token);
  if (body.action !== "start" && (!token || token.analystId !== analystId)) return stale();
  const assignmentId = body.action === "start" ? body.assignmentId : token!.assignmentId;
  try {
    let assignment = await getDrillAssignment(assignmentId);
    if (!assignment || assignment.scenario_version !== TRAINING_SCENARIO_VERSION || assignment.status === "cancelled") return stale();
    const ipHash = hashIp(extractClientIp(req.headers));
    const limit = await checkRateLimit(`work-message:${ipHash}`);
    if (!limit.allowed) {
      await audit({ actor: "analyst", action: "drill_rate_limited", targetType: "drill_assignment", targetId: assignmentId });
      return createRateLimitResponse((limit.resetAt.getTime() - Date.now()) / 1000);
    }
    if (body.action === "start") {
      if (assignment.status === "pending") {
        const claimed = await startDrillAssignment(assignmentId, analystId);
        if (!claimed) return stale();
        assignment = claimed;
      }
      if (assignment.status === "completed") {
        const saved = AssignmentResultSchema.safeParse(assignment.result);
        if (!saved.success || saved.data.analyst_id !== analystId) return stale();
        if (await isDrillBatchActive(assignmentId)) return NextResponse.json(pendingReveal, { headers: noStore });
        return NextResponse.json(TrainingRevealSchema.parse(saved.data), { headers: noStore });
      }
      const progress = AssignmentProgressSchema.safeParse(assignment.result);
      if (assignment.status !== "in_progress" || !progress.success || progress.data.analyst_id !== analystId) return stale();
      return NextResponse.json(await trainingTurn(progress.data.choices, assignmentId, analystId,
        await getDrillVariantForAssignment(assignmentId)), { headers: noStore });
    }
    const progress = AssignmentProgressSchema.safeParse(assignment.result);
    if (assignment.status !== "in_progress" || !progress.success || progress.data.analyst_id !== analystId ||
        JSON.stringify(progress.data.choices) !== JSON.stringify(token!.choices)) return stale();
    const choices = body.action === "finish" ? progress.data.choices : [...progress.data.choices, body.choice];
    try { scoreTraining(choices); } catch { return stale(); }
    if (body.action === "choose" && detectInjectionSignals(body.message).length > 0) {
      // Không đưa văn bản tự do vào prompt/log; sự kiện này chỉ quản trị viên đọc được.
      await audit({ actor: "analyst", action: "drill_input_flagged", targetType: "drill_assignment", targetId: assignmentId });
    }
    const result = body.action === "finish" ? await finishTraining(choices) : await trainingTurn(choices, assignmentId, analystId,
      await getDrillVariantForAssignment(assignmentId));
    const saved = await advanceDrillAssignment(assignmentId, analystId, progress.data.choices, choices, result.finished ? result : undefined);
    if (!saved) return stale();
    return NextResponse.json(result.finished && await isDrillBatchActive(assignmentId) ? pendingReveal : result, { headers: noStore });
  } catch {
    return createErrorResponse("db_unavailable", "Chưa lưu được lựa chọn. Vui lòng thử lại hoặc tải lại hộp thư.");
  }
}
