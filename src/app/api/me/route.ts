import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/session";
import { DEMO_USER_PROFILE } from "@/lib/user/demo-profile";

export async function GET() {
  const session = await requireUser();
  if (session instanceof NextResponse) return session;

  return NextResponse.json({
    profile: DEMO_USER_PROFILE,
  });
}
