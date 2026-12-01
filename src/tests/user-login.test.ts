import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mockCheckLoginThrottle = vi.fn();
const mockRecordLoginFailure = vi.fn();
const mockSetUserSession = vi.fn();
const mockGetUserAuthEnv = vi.fn();
const mockAudit = vi.fn();

vi.mock("@/lib/auth/login-throttle", () => ({
  checkLoginThrottle: (...args: unknown[]) => mockCheckLoginThrottle(...args),
  recordLoginFailure: (...args: unknown[]) => mockRecordLoginFailure(...args),
}));

vi.mock("@/lib/auth/session", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/auth/session")>();
  return {
    ...actual,
    setUserSession: (...args: unknown[]) => mockSetUserSession(...args),
  };
});

vi.mock("@/lib/config/env", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/config/env")>();
  return {
    ...actual,
    getUserAuthEnv: (...args: unknown[]) => mockGetUserAuthEnv(...args),
  };
});

vi.mock("@/lib/audit", () => ({
  audit: (...args: unknown[]) => mockAudit(...args),
}));

vi.mock("@/lib/security/rules", () => ({
  evaluateSecurityRules: vi.fn().mockResolvedValue(undefined),
}));

import { POST as userLoginPost } from "@/app/api/auth/user/login/route";

function makeReq(body: unknown) {
  return new NextRequest("http://localhost:3000/api/auth/user/login", {
    method: "POST",
    headers: { "content-type": "application/json", "x-vercel-forwarded-for": "1.2.3.4" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/auth/user/login", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetUserAuthEnv.mockReturnValue({
      USER_DEMO_EMAIL: "user@demo.example",
      USER_DEMO_PASSWORD: "DemoUserPassword123!",
      SESSION_SECRET: "test-secret-key-minimum-32-chars-long!!",
    });
    mockCheckLoginThrottle.mockResolvedValue({
      allowed: true,
      retryAfterSeconds: 60,
      dbError: false,
    });
    mockRecordLoginFailure.mockResolvedValue(undefined);
    mockSetUserSession.mockResolvedValue(undefined);
    mockAudit.mockResolvedValue(undefined);
  });

  it("đăng nhập đúng thành công và ghi audit scope user không chứa mật khẩu", async () => {
    const res = await userLoginPost(
      makeReq({ email: "user@demo.example", password: "DemoUserPassword123!" })
    );
    expect(res.status).toBe(200);
    expect(mockSetUserSession).toHaveBeenCalledWith("demo-user-01");
    const auditCall = mockAudit.mock.calls[0]?.[0];
    expect(auditCall.action).toBe("sec_login_success");
    expect(auditCall.detail.scope).toBe("user");
    expect(JSON.stringify(auditCall)).not.toContain("DemoUserPassword123!");
  });

  it("sai mật khẩu trả 401 chung và tăng bộ đếm user", async () => {
    const res = await userLoginPost(
      makeReq({ email: "user@demo.example", password: "WrongPassword!" })
    );
    expect(res.status).toBe(401);
    expect(mockRecordLoginFailure).toHaveBeenCalledWith(expect.any(String), "user");
  });

  it("vượt hạn mức trả 429", async () => {
    mockCheckLoginThrottle.mockResolvedValueOnce({
      allowed: false,
      retryAfterSeconds: 90,
      dbError: false,
    });
    const res = await userLoginPost(
      makeReq({ email: "user@demo.example", password: "DemoUserPassword123!" })
    );
    expect(res.status).toBe(429);
  });
});
