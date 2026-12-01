import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mockCheckLoginThrottle = vi.fn();
const mockRecordLoginFailure = vi.fn();
const mockSetAnalystSession = vi.fn();
const mockGetAuthEnv = vi.fn();
const mockAudit = vi.fn();

vi.mock("@/lib/auth/login-throttle", () => ({
  checkLoginThrottle: (...args: unknown[]) => mockCheckLoginThrottle(...args),
  recordLoginFailure: (...args: unknown[]) => mockRecordLoginFailure(...args),
}));

vi.mock("@/lib/auth/session", () => ({
  setAnalystSession: (...args: unknown[]) => mockSetAnalystSession(...args),
}));

vi.mock("@/lib/config/env", () => ({
  getAuthEnv: (...args: unknown[]) => mockGetAuthEnv(...args),
  getSessionSecret: () => "test-secret-key-minimum-32-chars-long!!",
}));

vi.mock("@/lib/audit", () => ({
  audit: (...args: unknown[]) => mockAudit(...args),
}));

import { POST as loginPost } from "@/app/api/auth/login/route";

function makeLoginReq(body: unknown) {
  return new NextRequest("http://localhost:3000/api/auth/login", {
    method: "POST",
    headers: { "content-type": "application/json", "x-vercel-forwarded-for": "1.2.3.4" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

describe("POST /api/auth/login security (S1 & S5)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetAuthEnv.mockReturnValue({
      ANALYST_DEMO_EMAIL: "analyst@demo.example",
      ANALYST_DEMO_PASSWORD: "SuperSecretDemoPassword!",
      SESSION_SECRET: "test-secret-key-minimum-32-chars-long!!",
    });
    mockCheckLoginThrottle.mockResolvedValue({
      allowed: true,
      retryAfterSeconds: 60,
      dbError: false,
    });
    mockRecordLoginFailure.mockResolvedValue(undefined);
    mockSetAnalystSession.mockResolvedValue(undefined);
    mockAudit.mockResolvedValue(undefined);
  });

  it("(1) vượt hạn mức thất bại -> 429 có Retry-After; đăng nhập đúng khi chưa vượt vẫn thành công", async () => {
    const okRes = await loginPost(
      makeLoginReq({ email: "analyst@demo.example", password: "SuperSecretDemoPassword!" })
    );
    expect(okRes.status).toBe(200);
    expect(mockRecordLoginFailure).not.toHaveBeenCalled();

    mockCheckLoginThrottle.mockResolvedValueOnce({
      allowed: false,
      retryAfterSeconds: 120,
      dbError: false,
    });
    const throttledRes = await loginPost(
      makeLoginReq({ email: "analyst@demo.example", password: "SuperSecretDemoPassword!" })
    );
    expect(throttledRes.status).toBe(429);
    expect(throttledRes.headers.get("Retry-After")).toBe("120");
  });

  it("(2) thông tin sai không tiết lộ trường nào sai", async () => {
    const res = await loginPost(
      makeLoginReq({ email: "wrong@demo.example", password: "WrongPassword123!" })
    );
    expect(res.status).toBe(401);
    const data = await res.json();
    expect(data.error.message).toBe("Email hoặc mật khẩu không chính xác");
    expect(mockRecordLoginFailure).toHaveBeenCalledTimes(1);
  });

  it("(3) audit được ghi cho success/failed/throttled và detail không chứa email/mật khẩu", async () => {
    await loginPost(
      makeLoginReq({ email: "sentinel@demo.example", password: "SentinelPassword999!" })
    );
    const failedAudit = mockAudit.mock.calls[0]?.[0];
    expect(failedAudit.action).toBe("sec_login_failed");
    expect(JSON.stringify(failedAudit.detail)).not.toContain("sentinel@demo.example");
    expect(JSON.stringify(failedAudit.detail)).not.toContain("SentinelPassword999!");
    expect(failedAudit.detail.reason_code).toBe("bad_credentials");
    expect(failedAudit.detail.ip_hash_prefix).toHaveLength(12);

    vi.clearAllMocks();
    await loginPost(
      makeLoginReq({ email: "analyst@demo.example", password: "SuperSecretDemoPassword!" })
    );
    expect(mockAudit.mock.calls[0]?.[0].action).toBe("sec_login_success");

    vi.clearAllMocks();
    mockCheckLoginThrottle.mockResolvedValueOnce({
      allowed: false,
      retryAfterSeconds: 60,
      dbError: false,
    });
    await loginPost(
      makeLoginReq({ email: "analyst@demo.example", password: "SuperSecretDemoPassword!" })
    );
    expect(mockAudit.mock.calls[0]?.[0].action).toBe("sec_login_throttled");
  });

  it("(4) kho đếm lỗi -> fail-closed (503 degraded)", async () => {
    mockCheckLoginThrottle.mockResolvedValueOnce({
      allowed: false,
      retryAfterSeconds: 60,
      dbError: true,
    });
    const res = await loginPost(
      makeLoginReq({ email: "analyst@demo.example", password: "SuperSecretDemoPassword!" })
    );
    expect(res.status).toBe(503);
    expect(mockSetAnalystSession).not.toHaveBeenCalled();
  });

  it("(5) thiếu biến môi trường -> thông báo chung cho client, log server nêu tên biến không chứa giá trị", async () => {
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const prevPwd = process.env.ANALYST_DEMO_PASSWORD;
    delete process.env.ANALYST_DEMO_PASSWORD;
    mockGetAuthEnv.mockImplementationOnce(() => {
      throw new Error("Missing env");
    });

    const res = await loginPost(
      makeLoginReq({ email: "analyst@demo.example", password: "SuperSecretDemoPassword!" })
    );
    expect(res.status).toBe(503);
    const data = await res.json();
    expect(data.error.message).toBe("Cấu hình đăng nhập chưa sẵn sàng");
    expect(errSpy).toHaveBeenCalled();
    const logText = errSpy.mock.calls.flat().join(" ");
    expect(logText).toContain("ANALYST_DEMO_PASSWORD");

    if (prevPwd !== undefined) process.env.ANALYST_DEMO_PASSWORD = prevPwd;
    errSpy.mockRestore();
  });

  it("(6) JSON hỏng -> invalid_input (400)", async () => {
    const res = await loginPost(makeLoginReq("{broken-json"));
    expect(res.status).toBe(400);
    const data = await res.json();
    expect(data.error.code).toBe("invalid_input");
  });
});
