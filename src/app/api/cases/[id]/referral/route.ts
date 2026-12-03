import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAnalyst } from "@/lib/auth/session";
import { getReferralSnapshot } from "@/lib/precheck/referral";
import { getFeedback } from "@/lib/precheck/feedback";

const NO_STORE = { "Cache-Control": "private, no-store" };
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireAnalyst();
  if (guard instanceof NextResponse) return guard;
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) return NextResponse.json({ error: { code: "not_found" } }, { status: 404, headers: NO_STORE });
  const snapshot = await getReferralSnapshot(id);
  if (!snapshot) return NextResponse.json({ referral: null, feedback: null }, { headers: NO_STORE });
  return NextResponse.json({ referral: snapshot, feedback: await getFeedback(id) }, { headers: NO_STORE });
}
