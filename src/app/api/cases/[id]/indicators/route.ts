import { BODY_LIMITS, readJsonBodyOrError } from "@/lib/http/body";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAnalyst } from "@/lib/auth/session";
import { createErrorResponse } from "@/lib/http/errors";
import { mutateCaseIndicators } from "@/lib/db/queries/indicators";

const IndicatorsActionSchema = z.object({
  action: z.enum(["promote", "revoke"]),
  entity_ids: z
    .array(z.string().uuid("ID định danh không hợp lệ"))
    .min(1, "Cần chọn ít nhất 1 định danh")
    .max(20, "Tối đa 20 định danh mỗi lần"),
  reason: z
    .string()
    .trim()
    .min(10, "Lý do phải có ít nhất 10 ký tự")
    .max(500, "Lý do tối đa 500 ký tự"),
});

export async function POST(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const session = await requireAnalyst();
  if (session instanceof NextResponse) return session;
  const { id } = await context.params;
  if (!z.string().uuid().safeParse(id).success) return createErrorResponse("not_found", "Không tìm thấy hồ sơ.");
  const bodyRead = await readJsonBodyOrError(req, BODY_LIMITS.statusUpdate, {
    tooLarge: "Dữ liệu cập nhật quá lớn.",
    invalid: "Dữ liệu JSON không hợp lệ.",
  });
  if (!bodyRead.ok) return bodyRead.response;
  const body: unknown = bodyRead.body;
  const parsed = IndicatorsActionSchema.safeParse(body);
  if (!parsed.success) return createErrorResponse("invalid_input", parsed.error.issues[0]?.message ?? "Dữ liệu đầu vào không hợp lệ.");
  try {
    const saved = await mutateCaseIndicators(id, parsed.data, session.userId ?? "analyst");
    if (!saved) return createErrorResponse("not_found", "Không tìm thấy hồ sơ.");
    return NextResponse.json({success:true,...saved,audit_saved:true});
  } catch { return createErrorResponse("db_unavailable", "Không thể lưu trạng thái tra cứu và nhật ký. Vui lòng tải lại hồ sơ."); }
}
