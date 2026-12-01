import { NextRequest, NextResponse } from "next/server";
import { requireAnalyst } from "@/lib/auth/session";
import { createErrorResponse } from "@/lib/http/errors";
import {
  getSecurityAlertById,
  saveSecurityAlertAiNote,
} from "@/lib/db/queries/securityAlerts";
import { generateSecurityTriageNote } from "@/lib/security/explain";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await requireAnalyst();
  if (session instanceof NextResponse) return session;

  const { id } = await context.params;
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

  // Nếu đã có ai_note được lưu thì trả lại bản đã lưu, không gọi lại LLM
  if (existing.item.ai_note) {
    return NextResponse.json({
      cached: true,
      ai_note: existing.item.ai_note,
    });
  }

  const aiNote = await generateSecurityTriageNote(existing.item);
  await saveSecurityAlertAiNote(
    id,
    aiNote as unknown as Record<string, unknown>
  );

  return NextResponse.json({
    cached: false,
    ai_note: aiNote,
  });
}
