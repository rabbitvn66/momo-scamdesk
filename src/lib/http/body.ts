import { NextResponse } from "next/server";
import { createErrorResponse, type ErrorResponseBody } from "./errors";

/**
 * @file body.ts
 * @description Đọc JSON request body có giới hạn kích thước dùng chung cho API route (TASK 039).
 *
 * Nguyên tắc:
 * - Content-Length chỉ dùng để từ chối sớm; luôn đếm số byte thực tế khi đọc stream,
 *   vì client có thể khai báo nhỏ hơn dữ liệu gửi đi.
 * - Dừng đọc và hủy stream ngay khi vượt giới hạn; không tích lũy payload quá lớn trong bộ nhớ.
 * - Không bao giờ ghi body thô hoặc giá trị đọc được vào log hay phản hồi lỗi.
 */

/**
 * Giới hạn theo nhóm endpoint. Mỗi giá trị được suy ra từ schema hiện có
 * (độ dài tối đa của từng trường, kể cả khi client escape mỗi ký tự thành \uXXXX, tối đa 6 byte).
 * Xem docs/PR description của TASK 039 để biết cách tính.
 */
export const BODY_LIMITS = {
  /**
   * Đăng nhập: email 320 + mật khẩu 1024 + from 200 ký tự. Payload hợp lệ không escape
   * tối đa ~3.1 KB UTF-8; chỉ payload do client tự escape từng ký tự (\uXXXX) mới có thể
   * vượt 8 KB và sẽ bị từ chối 413.
   */
  login: 8 * 1024,
  /** Lookup: identifier tối đa 512 ký tự, escape tối đa ~3.1 KB. */
  lookup: 8 * 1024,
  /** Báo cáo văn bản: description tối đa 1000 ký tự, website 200 ký tự. */
  securityReport: 8 * 1024,
  /** Precheck: memo 300, link 500, recipient 20 ký tự và các trường số. */
  precheck: 16 * 1024,
  /** Practice: token phiên tối đa 4096 ký tự và message tối đa 500 ký tự. */
  practice: 16 * 1024,
  /** Cập nhật trạng thái, ghi chú, quyết định, tạo gói đề nghị (chỉ có recipient). */
  statusUpdate: 16 * 1024,
  /**
   * Referral: assessment_token tối đa 16384 ký tự (verifyAssessment cho phép tới đó),
   * cộng các trường precheck và hai khóa 64 ký tự. Không thể dùng 16 KB vì sẽ chặn token hợp lệ.
   */
  referral: 24 * 1024,
  /** Phản hồi chuyên viên: nội dung tối đa 3000 ký tự, escape tối đa ~18 KB. */
  feedback: 32 * 1024,
  /** Chỉnh sửa nội dung nghiệp vụ (advisory content, cập nhật ca). */
  contentEdit: 64 * 1024,
} as const;

export type BodyErrorCode = "too_large" | "invalid_input";

export type BoundedJsonResult =
  | { ok: true; body: unknown }
  | { ok: false; code: BodyErrorCode };

const DIGITS_ONLY = /^\d+$/;

function declaredLength(headers: Headers): number | null {
  const raw = headers.get("content-length");
  if (raw === null || !DIGITS_ONLY.test(raw.trim())) return null;
  const value = Number(raw.trim());
  return Number.isSafeInteger(value) ? value : null;
}

async function cancelBody(req: Request): Promise<void> {
  await req.body?.cancel().catch(() => {});
}

/**
 * Đọc toàn bộ body không vượt quá maxBytes byte thực tế. Dùng chung cho JSON và multipart.
 * Không ném lỗi: trả về kết quả có cờ ok để route quyết định phản hồi.
 */
export async function readBoundedBytes(
  req: Request,
  maxBytes: number
): Promise<{ ok: true; bytes: Uint8Array<ArrayBuffer> } | { ok: false; code: BodyErrorCode }> {
  const declared = declaredLength(req.headers);
  if (declared !== null && declared > maxBytes) {
    await cancelBody(req);
    return { ok: false, code: "too_large" };
  }

  if (!req.body) return { ok: false, code: "invalid_input" };

  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => {});
        return { ok: false, code: "too_large" };
      }
      chunks.push(value);
    }

    const bytes = new Uint8Array(new ArrayBuffer(total));
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return { ok: true, bytes };
  } catch {
    // Lỗi stream: không đính kèm nội dung hay thông điệp gốc vào kết quả.
    return { ok: false, code: "invalid_input" };
  } finally {
    reader.releaseLock();
  }
}

/**
 * Đọc JSON body không vượt quá maxBytes byte thực tế.
 * Không ném lỗi: trả về kết quả có cờ ok để route quyết định phản hồi.
 */
export async function readBoundedJson(req: Request, maxBytes: number): Promise<BoundedJsonResult> {
  const read = await readBoundedBytes(req, maxBytes);
  if (!read.ok) return read;
  try {
    // fatal: true để chuỗi UTF-8 không hợp lệ bị từ chối thay vì bị thay thế âm thầm.
    const text = new TextDecoder("utf-8", { fatal: true }).decode(read.bytes);
    return { ok: true, body: JSON.parse(text) as unknown };
  } catch {
    return { ok: false, code: "invalid_input" };
  }
}

export interface BodyErrorMessages {
  tooLarge?: string;
  invalid?: string;
}

const DEFAULT_INVALID_MESSAGE = "Dữ liệu JSON không hợp lệ.";

function tooLargeMessage(maxBytes: number): string {
  return `Dữ liệu vượt quá giới hạn ${Math.floor(maxBytes / 1024)} KB cho phép.`;
}

/**
 * Dạng tiện dụng cho route: trả về body hoặc NextResponse lỗi theo format chuẩn của Mori.
 * Lỗi too_large trả HTTP 413 qua HTTP_ERROR_STATUS_MAP.
 */
export async function readJsonBodyOrError(
  req: Request,
  maxBytes: number,
  messages: BodyErrorMessages = {}
): Promise<{ ok: true; body: unknown } | { ok: false; response: NextResponse<ErrorResponseBody> }> {
  const result = await readBoundedJson(req, maxBytes);
  if (result.ok) return result;
  if (result.code === "too_large") {
    return {
      ok: false,
      response: createErrorResponse("too_large", messages.tooLarge ?? tooLargeMessage(maxBytes)),
    };
  }
  return {
    ok: false,
    response: createErrorResponse("invalid_input", messages.invalid ?? DEFAULT_INVALID_MESSAGE),
  };
}
