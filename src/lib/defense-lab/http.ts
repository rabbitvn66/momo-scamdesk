import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin, type SessionData } from "@/lib/auth/session";
import { createErrorResponse, createRateLimitResponse } from "@/lib/http/errors";
import { readBoundedJson } from "@/lib/http/body";
import { LabInputError } from "./proposals";

export async function adminResponse(operation: (session: SessionData) => Promise<unknown>) {
  const session = await requireAdmin();
  if (session instanceof NextResponse) return session;
  try {
    return NextResponse.json(await operation(session), { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof LabInputError) return error.code === "rate_limited"
      ? createRateLimitResponse(3600, error.message) : createErrorResponse(error.code, error.message);
    return createErrorResponse("db_unavailable", "Phòng kiểm thử chưa sẵn sàng. Kiểm tra kết nối và migration hai bảng Lab; không dùng dữ liệu mẫu thay kết quả thật.");
  }
}

export async function readLabBody<T>(request: Request, schema: z.ZodType<T>): Promise<T> {
  const result = await readBoundedJson(request, 8 * 1024);
  if (!result.ok) {
    throw new LabInputError(
      result.code === "too_large" ? "Dữ liệu yêu cầu vượt 8 KB." : "Dữ liệu JSON không hợp lệ.",
      result.code,
    );
  }
  const parsed = schema.safeParse(result.body);
  if (!parsed.success) throw new LabInputError("Dữ liệu phòng kiểm thử không hợp lệ. Vui lòng kiểm tra lựa chọn.");
  return parsed.data;
}

export function labId(value: string) {
  const result = z.string().uuid().safeParse(value);
  if (!result.success) throw new LabInputError("Mã phòng kiểm thử không hợp lệ.");
  return result.data;
}
