import { createHash, timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getCaseAccessToken, getCaseById } from "@/lib/db/queries/cases";
import { getReferralSnapshot } from "@/lib/precheck/referral";
import { getFeedback } from "@/lib/precheck/feedback";
import { caseReference } from "@/lib/analyst/labels";

const NO_STORE = { "Cache-Control": "private, no-store" };
const notFound = () => NextResponse.json({ error: { code: "not_found", message: "Không tìm thấy hồ sơ hoặc phiên truy cập đã mất." } }, { status: 404, headers: NO_STORE });

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) return notFound();
  const token = req.headers.get("x-case-token");
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return notFound();
  const stored = await getCaseAccessToken(id);
  if (!stored || !/^[a-f0-9]{64}$/.test(stored)) return notFound();
  const providedHash = createHash("sha256").update(token).digest();
  if (!timingSafeEqual(providedHash, Buffer.from(stored, "hex"))) return notFound();
  const [caseRow, referral, feedback] = await Promise.all([getCaseById(id), getReferralSnapshot(id), getFeedback(id)]);
  if (!caseRow || !referral) return notFound();
  // Explicit allowlist: no raw case, tactic profile, draft, internal notes or audit.
  return NextResponse.json({
    case_id: id, reference: caseReference(id), submitted_at: referral.submitted_at,
    status: caseRow.status, planned_amount_vnd: caseRow.amount_vnd,
    level: referral.level, sent_feedback: feedback.sent ? {
      content: feedback.sent.content, sent_at: feedback.sent.saved_at, author: "Chuyên viên Mori",
    } : null,
    guidance: "Tạm dừng giao dịch trong khi chờ chuyên viên; xác minh thông tin qua kênh chính thức. Kết quả kiểm tra không bảo đảm giao dịch an toàn.",
    is_synthetic: true,
  }, { headers: NO_STORE });
}
