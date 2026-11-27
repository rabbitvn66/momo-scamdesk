import { NextResponse } from "next/server";
import { createErrorResponse, HttpErrorCode } from "../http/errors";

/**
 * @file validate.ts
 * @description Kiểm tra định dạng và kích thước tệp tải lên (W3, TI-03).
 * Xác định định dạng tệp thông qua MAGIC BYTES thực tế, không tin cậy Content-Type từ client.
 */

export const DEFAULT_MAX_UPLOAD_BYTES = 2097152; // 2 MB = 2 * 1024 * 1024 bytes

export type SupportedImageMime = "image/png" | "image/jpeg";
export type UploadValidationErrorCode = "empty" | "too_large" | "bad_type" | "mismatch";

export interface ValidateImageOptions {
  declaredMime?: string;
  bytes: Uint8Array | Buffer;
  maxBytes?: number;
}

export type ValidateImageResult =
  | {
      ok: true;
      mimeType: SupportedImageMime;
      sizeBytes: number;
    }
  | {
      ok: false;
      code: UploadValidationErrorCode;
      message: string;
    };

/**
 * Phát hiện mime-type thực tế từ magic bytes:
 * - PNG: 89 50 4E 47 (0x89, 0x50, 0x4E, 0x47)
 * - JPEG: FF D8 FF (0xFF, 0xD8, 0xFF)
 */
export function detectImageMagicBytes(bytes: Uint8Array | Buffer): SupportedImageMime | null {
  if (!bytes || bytes.length < 4) {
    return null;
  }

  // PNG Magic Bytes: 89 50 4e 47 0d 0a 1a 0a
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return "image/png";
  }

  // JPEG / JPG Magic Bytes: ff d8 ff
  if (
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  ) {
    return "image/jpeg";
  }

  return null;
}

/**
 * Thẩm tra tệp ảnh tải lên:
 * 1. Kiểm tra rỗng (empty)
 * 2. Kiểm tra dung lượng (too_large)
 * 3. Kiểm tra Magic bytes (bad_type)
 * 4. Kiểm tra sự trùng khớp với declaredMime (mismatch)
 */
export function validateImageUpload(options: ValidateImageOptions): ValidateImageResult {
  const { declaredMime, bytes, maxBytes = DEFAULT_MAX_UPLOAD_BYTES } = options;

  if (!bytes || bytes.length === 0) {
    return {
      ok: false,
      code: "empty",
      message: "Tệp tải lên không được để rỗng",
    };
  }

  if (bytes.length > maxBytes) {
    return {
      ok: false,
      code: "too_large",
      message: `Kích thước tệp vượt quá giới hạn cho phép (${Math.round(maxBytes / 1024 / 1024)}MB)`,
    };
  }

  const detectedMime = detectImageMagicBytes(bytes);
  if (!detectedMime) {
    return {
      ok: false,
      code: "bad_type",
      message: "Định dạng tệp không được hỗ trợ. Chỉ chấp nhận ảnh PNG hoặc JPEG",
    };
  }

  // Chuẩn hóa declaredMime (ví dụ image/jpg -> image/jpeg)
  if (declaredMime) {
    const normDeclared = declaredMime.trim().toLowerCase();
    const isJpegVariant = normDeclared === "image/jpeg" || normDeclared === "image/jpg";

    if (
      (detectedMime === "image/png" && normDeclared !== "image/png") ||
      (detectedMime === "image/jpeg" && !isJpegVariant)
    ) {
      return {
        ok: false,
        code: "mismatch",
        message: "Phần mở rộng tệp không khớp với nội dung thực tế của hình ảnh",
      };
    }
  }

  return {
    ok: true,
    mimeType: detectedMime,
    sizeBytes: bytes.length,
  };
}

/**
 * Ánh xạ mã lỗi upload sang mã lỗi HTTP chuẩn:
 * - too_large -> 413 too_large
 * - bad_type -> 415 bad_type
 * - empty / mismatch -> 400 invalid_input
 */
export function mapUploadErrorCodeToHttp(code: UploadValidationErrorCode): HttpErrorCode {
  switch (code) {
    case "too_large":
      return "too_large";
    case "bad_type":
      return "bad_type";
    case "empty":
    case "mismatch":
    default:
      return "invalid_input";
  }
}

/**
 * Tiện ích chuyển đổi lỗi upload thành NextResponse chuẩn
 */
export function createUploadErrorResponse(result: { ok: false; code: UploadValidationErrorCode; message: string }): NextResponse {
  const httpCode = mapUploadErrorCodeToHttp(result.code);
  return createErrorResponse(httpCode, result.message);
}
