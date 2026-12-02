import { NextRequest, NextResponse } from "next/server";
import { requireAnalyst } from "@/lib/auth/session";
import { getCaseFileById, markCaseFilesExpired } from "@/lib/db/queries/caseFiles";
import { createErrorResponse } from "@/lib/http/errors";

export const runtime = "nodejs";

/**
 * @file route.ts (/api/cases/[id]/files/[fileId])
 * @description Trả về ảnh đính kèm của hồ sơ cho analyst đã xác thực, tôn trọng retention (delete_after / deleted_at).
 */
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string; fileId: string }> },
) {
  const analystGuard = await requireAnalyst();
  if (analystGuard instanceof NextResponse) {
    return analystGuard;
  }

  const { id, fileId } = await params;

  try {
    await markCaseFilesExpired(id);
    const file = await getCaseFileById(id, fileId);
    if (!file) {
      return createErrorResponse("not_found", "Không tìm thấy tệp đính kèm.");
    }
    const isExpired =
      file.deleted_at !== null ||
      (file.delete_after !== null && file.delete_after.getTime() <= Date.now()) ||
      !file.data;
    if (isExpired || !file.data) {
      return NextResponse.json(
        { error: "file_expired", message: "Ảnh đính kèm đã hết hạn lưu trữ." },
        { status: 410 },
      );
    }

    return new NextResponse(new Uint8Array(file.data), {
      status: 200,
      headers: {
        "Content-Type": file.mime_type,
        "Content-Length": String(file.data.byteLength),
        "Cache-Control": "private, max-age=300",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return createErrorResponse("db_unavailable", "Không thể tải tệp đính kèm.");
  }
}
