import { BODY_LIMITS, readJsonBodyOrError } from "@/lib/http/body";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAnalyst } from "@/lib/auth/session";
import { createErrorResponse } from "@/lib/http/errors";
import { audit } from "@/lib/audit";
import {
  getSecurityAlertById,
  updateSecurityAlertStatus,
} from "@/lib/db/queries/securityAlerts";
import { getPlaybookForRule } from "@/lib/security/playbooks";
import type { SecurityAlertStatus } from "@/lib/db/schema";

const PatchSecurityAlertSchema = z
  .object({
    action: z.enum(["acknowledge", "close", "reopen"]),
    note: z.string().trim().max(500).optional(),
  })
  .superRefine((val, ctx) => {
    if (val.action === "close") {
      if (!val.note || val.note.length < 10) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Khi đóng cảnh báo, ghi chú phải có ít nhất 10 ký tự.",
          path: ["note"],
        });
      }
    }
  });

const ALLOWED_TRANSITIONS: Record<
  SecurityAlertStatus,
  Record<"acknowledge" | "close" | "reopen", SecurityAlertStatus | null>
> = {
  open: { acknowledge: "acknowledged", close: "closed", reopen: null },
  acknowledged: { acknowledge: null, close: "closed", reopen: null },
  closed: { acknowledge: null, close: null, reopen: "open" },
};

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await requireAnalyst();
  if (session instanceof NextResponse) return session;

  const { id } = await context.params;
  const res = await getSecurityAlertById(id);
  if (!res.ok) {
    return createErrorResponse(
      "db_unavailable",
      "Bảng cảnh báo bảo mật chưa sẵn sàng."
    );
  }
  if (!res.item) {
    return createErrorResponse("not_found", "Không tìm thấy cảnh báo bảo mật.");
  }

  return NextResponse.json({
    item: res.item,
    playbook: getPlaybookForRule(res.item.rule_code),
  });
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await requireAnalyst();
  if (session instanceof NextResponse) return session;

  const { id } = await context.params;

  const bodyRead = await readJsonBodyOrError(req, BODY_LIMITS.statusUpdate, { invalid: "Dữ liệu JSON không hợp lệ." });
  if (!bodyRead.ok) return bodyRead.response;
  const body: unknown = bodyRead.body;

  const parsed = PatchSecurityAlertSchema.safeParse(body);
  if (!parsed.success) {
    return createErrorResponse(
      "invalid_input",
      parsed.error.issues[0]?.message ?? "Dữ liệu đầu vào không hợp lệ."
    );
  }

  const existing = await getSecurityAlertById(id);
  if (!existing.ok) {
    return createErrorResponse(
      "db_unavailable",
      "Bảng cảnh báo bảo mật chưa sẵn sàng."
    );
  }
  if (!existing.item) {
    return createErrorResponse("not_found", "Không tìm thấy cảnh báo bảo mật.");
  }

  const currentStatus = existing.item.status;
  const nextStatus = ALLOWED_TRANSITIONS[currentStatus][parsed.data.action];
  if (!nextStatus) {
    return createErrorResponse(
      "invalid_input",
      `Không thể thực hiện ${parsed.data.action} từ trạng thái ${currentStatus}.`
    );
  }

  const updated = await updateSecurityAlertStatus(id, {
    status: nextStatus,
    resolution_note: parsed.data.note ?? existing.item.resolution_note,
    resolved_by: nextStatus === "closed" ? "analyst" : null,
    closed_at: nextStatus === "closed" ? new Date() : null,
  });

  if (!updated.ok || !updated.item) {
    return createErrorResponse(
      "db_unavailable",
      "Không thể cập nhật cảnh báo bảo mật."
    );
  }

  await audit({
    actor: "analyst",
    action: "security_alert_updated",
    targetType: "security_alert",
    targetId: id,
    detail: {
      alert_id: id,
      action: parsed.data.action,
      from_status: currentStatus,
      to_status: nextStatus,
    },
  });

  return NextResponse.json({
    success: true,
    item: updated.item,
  });
}
