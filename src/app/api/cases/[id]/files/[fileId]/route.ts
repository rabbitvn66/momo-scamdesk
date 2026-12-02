import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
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
  if (!z.string().uuid().safeParse(id).success || !z.string().uuid().safeParse(fileId).success) return createErrorResponse("not_found", "Không tìm thấy tệp đính kèm.");

  try {
    await markCaseFilesExpired(id);
    const file = await getCaseFileById(id, fileId);
    if (!file) {
      return createErrorResponse("not_found", "Không tìm thấy tệp đính kèm.");
    }
    const isExpired =
      file.deleted_at !== null ||
      (!file.delete_after || !Number.isFinite(file.delete_after.getTime()) || file.delete_after.getTime() <= Date.now()) ||
      !file.data;
    if (isExpired || !file.data) {
      return NextResponse.json(
        { error: { code: "file_expired", message: "Ảnh đính kèm đã hết hạn hoặc không còn khả dụng." } },
        { status: 410, headers: { "Cache-Control": "private, no-store" } },
      );
    }

    if (!["image/png", "image/jpeg"].includes(file.mime_type)) return createErrorResponse("bad_type", "Định dạng ảnh không hỗ trợ.");
    return new NextResponse(new Uint8Array(file.data), {
      status: 200,
      headers: {
        "Content-Type": file.mime_type,
        "Content-Length": String(file.data.byteLength),
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return createErrorResponse("db_unavailable", "Không thể tải tệp đính kèm.");
  }
}
