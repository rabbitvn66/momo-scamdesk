import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth/session";
import { getCasesList } from "@/lib/db/queries/cases";
import { audit } from "@/lib/audit";

/**
 * @file route.ts (/api/cases)
 * @description 
 * - POST: Anonymous tạo ca mới (văn bản/ảnh synthetic) -> trả về id + access_token, status = 'processing'.
 * - GET: Analyst xem danh sách hàng đợi các ca.
 */

export async function GET() {
  const session = await getSession();
  if (session.role !== "analyst") {
    return NextResponse.json({ error: "Yêu cầu quyền truy cập của Analyst" }, { status: 403 });
  }

  const casesList = await getCasesList();
  return NextResponse.json({ cases: casesList });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const newCaseId = crypto.randomUUID();
    const accessToken = crypto.randomUUID();

    await audit({
      actor: "reporter",
      action: "create_case",
      targetType: "case",
      targetId: newCaseId,
    });

    return NextResponse.json({
      id: newCaseId,
      access_token: accessToken,
      status: "processing",
    });
  } catch {
    return NextResponse.json({ error: "Lỗi tạo ca" }, { status: 500 });
  }
}
