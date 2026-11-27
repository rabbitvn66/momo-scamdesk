import { describe, it, expect } from "vitest";
import {
  createErrorResponse,
  createRateLimitResponse,
  HTTP_ERROR_STATUS_MAP,
  HttpErrorCode,
} from "../lib/http/errors";

describe("HTTP Error Helpers (errors.ts)", () => {
  it("Trả về đúng mã HTTP status và cấu trúc body chuẩn cho từng mã lỗi", async () => {
    const errorCodes: HttpErrorCode[] = [
      "invalid_input",
      "unauthorized",
      "too_large",
      "bad_type",
      "rate_limited",
      "degraded",
      "db_unavailable",
    ];

    for (const code of errorCodes) {
      const expectedStatus = HTTP_ERROR_STATUS_MAP[code];
      const message = `Test message for ${code}`;
      const response = createErrorResponse(code, message);

      expect(response.status).toBe(expectedStatus);

      const json = await response.json();
      expect(json).toEqual({
        error: {
          code,
          message,
        },
      });

      // Tuyệt đối không chứa stack hay chi tiết DB
      expect(json.stack).toBeUndefined();
      expect(json.error.stack).toBeUndefined();
    }
  });

  it("createRateLimitResponse tạo lỗi 429 kèm header Retry-After hợp lệ", async () => {
    const res = createRateLimitResponse(45.2);
    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBe("46");

    const json = await res.json();
    expect(json.error.code).toBe("rate_limited");
    expect(typeof json.error.message).toBe("string");
  });
});
