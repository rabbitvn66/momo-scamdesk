import { BODY_LIMITS, readBoundedJson } from "@/lib/http/body";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAnalyst } from "@/lib/auth/session";
import { saveFeedback, FeedbackConflict } from "@/lib/precheck/feedback";

const InputSchema = z.object({
  action: z.enum(["draft", "send"]),
  expected_version: z.string().uuid().nullable(),
  content: z.string().trim().min(20).max(3000).nullable(),
});
const NO_STORE = { "Cache-Control": "private, no-store" };
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireAnalyst();
  if (guard instanceof NextResponse) return guard;
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) return NextResponse.json({ error: { code: "not_found", message: "Không tìm thấy hồ sơ." } }, { status: 404, headers: NO_STORE });
  const bodyRead = await readBoundedJson(req, BODY_LIMITS.feedback);
  if (!bodyRead.ok && bodyRead.code === "too_large") return NextResponse.json({ error: { code: "too_large", message: "Nội dung phản hồi vượt quá giới hạn cho phép." } }, { status: 413, headers: NO_STORE });
  const parsed = InputSchema.safeParse(bodyRead.ok ? bodyRead.body : null);
  if (!parsed.success) return NextResponse.json({ error: { code: "invalid_input", message: "Nội dung phản hồi không hợp lệ." } }, { status: 400, headers: NO_STORE });
  try {
    const saved = await saveFeedback(id, parsed.data.action, parsed.data.expected_version, parsed.data.content, guard.userId ?? "analyst");
    return NextResponse.json({ feedback: saved, status: parsed.data.action === "send" ? "sent" : "draft" }, { headers: NO_STORE });
  } catch (error) {
    if (error instanceof FeedbackConflict) return NextResponse.json({ error: { code: "conflict", message: error.message } }, { status: 409, headers: NO_STORE });
    return NextResponse.json({ error: { code: "db_unavailable", message: "Không lưu được phản hồi. Vui lòng thử lại." } }, { status: 503, headers: NO_STORE });
  }
}
