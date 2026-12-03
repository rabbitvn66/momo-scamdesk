import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin, type SessionData } from "@/lib/auth/session";
import { createErrorResponse, createRateLimitResponse } from "@/lib/http/errors";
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
  const reader = request.body?.getReader();
  if (!reader) throw new LabInputError("Thiếu dữ liệu yêu cầu.");
  const decoder = new TextDecoder();
  let text = "", bytes = 0;
  try {
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      bytes += part.value.byteLength;
      if (bytes > 8192) { await reader.cancel(); throw new LabInputError("Dữ liệu yêu cầu vượt 8 KB.", "too_large"); }
      text += decoder.decode(part.value, { stream: true });
    }
    text += decoder.decode();
    const parsed = schema.safeParse(JSON.parse(text));
    if (!parsed.success) throw new LabInputError("Dữ liệu phòng kiểm thử không hợp lệ. Vui lòng kiểm tra lựa chọn.");
    return parsed.data;
  } catch (error) {
    if (error instanceof LabInputError) throw error;
    throw new LabInputError("Dữ liệu JSON không hợp lệ.");
  } finally { reader.releaseLock(); }
}

export function labId(value: string) {
  const result = z.string().uuid().safeParse(value);
  if (!result.success) throw new LabInputError("Mã phòng kiểm thử không hợp lệ.");
  return result.data;
}
