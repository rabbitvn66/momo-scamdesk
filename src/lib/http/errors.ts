import { NextResponse } from "next/server";

/**
 * @file errors.ts
 * @description Helper chuẩn hóa phản hồi lỗi HTTP theo hợp đồng API của ScamDesk.
 * Định dạng chuẩn: { "error": { "code": string, "message": string } }
 * Tuyệt đối không bao giờ nhận hoặc trả về stack trace, lỗi DB thô hay thông tin nhạy cảm.
 */

export const HTTP_ERROR_STATUS_MAP = {
  invalid_input: 400,
  unauthorized: 401,
  not_found: 404,
  too_large: 413,
  bad_type: 415,
  rate_limited: 429,
  degraded: 503,
  db_unavailable: 503,
} as const;

export type HttpErrorCode = keyof typeof HTTP_ERROR_STATUS_MAP;

export interface ErrorResponseBody {
  error: {
    code: HttpErrorCode;
    message: string;
  };
}

export interface ErrorResponseOptions {
  headers?: Record<string, string>;
}

/**
 * Tạo một NextResponse lỗi theo đúng định dạng chuẩn { error: { code, message } }
 */
export function createErrorResponse(
  code: HttpErrorCode,
  message: string,
  options?: ErrorResponseOptions
): NextResponse<ErrorResponseBody> {
  const status = HTTP_ERROR_STATUS_MAP[code] || 500;
  return NextResponse.json(
    {
      error: {
        code,
        message,
      },
    },
    {
      status,
      headers: options?.headers,
    }
  );
}

/**
 * Tiện ích trả về lỗi 429 (rate_limited) kèm header Retry-After
 */
export function createRateLimitResponse(
  retryAfterSeconds: number,
  message = "Bạn đã vượt quá số lượt yêu cầu cho phép trong giờ này. Vui lòng thử lại sau."
): NextResponse<ErrorResponseBody> {
  return createErrorResponse("rate_limited", message, {
    headers: {
      "Retry-After": Math.max(1, Math.ceil(retryAfterSeconds)).toString(),
    },
  });
}
