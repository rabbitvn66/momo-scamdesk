import { describe, it, expect } from "vitest";
import { getEnv, validateEnv, getAuthEnv } from "../lib/config/env";

describe("Environment Variables Validation (env.ts)", () => {
  const validEnvConfig = {
    DATABASE_URL: "postgresql://postgres.demo:secret@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres",
    GEMINI_API_KEY: "AIzaSyTestApiKeyForTesting12345678",
    GEMINI_MODEL: "gemini-2.5-flash",
    SESSION_SECRET: "this-is-a-super-secret-key-at-least-32-chars-long",
    ANALYST_DEMO_EMAIL: "analyst@scamdesk.example",
    ANALYST_DEMO_PASSWORD: "demo_analyst_password_2026",
    RATE_LIMIT_PER_HOUR: "20",
    MAX_UPLOAD_BYTES: "2097152",
  };

  it("Validate thành công với đủ 8 biến môi trường hợp lệ", () => {
    const env = getEnv(validEnvConfig);
    expect(env.DATABASE_URL).toBe(validEnvConfig.DATABASE_URL);
    expect(env.GEMINI_API_KEY).toBe(validEnvConfig.GEMINI_API_KEY);
    expect(env.GEMINI_MODEL).toBe("gemini-2.5-flash");
    expect(env.SESSION_SECRET).toBe(validEnvConfig.SESSION_SECRET);
    expect(env.ANALYST_DEMO_EMAIL).toBe(validEnvConfig.ANALYST_DEMO_EMAIL);
    expect(env.ANALYST_DEMO_PASSWORD).toBe(validEnvConfig.ANALYST_DEMO_PASSWORD);
    expect(env.RATE_LIMIT_PER_HOUR).toBe(20);
    expect(env.MAX_UPLOAD_BYTES).toBe(2097152);
  });

  it("Tự động gán giá trị mặc định cho RATE_LIMIT_PER_HOUR và MAX_UPLOAD_BYTES nếu không truyền", () => {
    const minConfig = {
      DATABASE_URL: validEnvConfig.DATABASE_URL,
      GEMINI_API_KEY: validEnvConfig.GEMINI_API_KEY,
      GEMINI_MODEL: validEnvConfig.GEMINI_MODEL,
      SESSION_SECRET: validEnvConfig.SESSION_SECRET,
      ANALYST_DEMO_EMAIL: validEnvConfig.ANALYST_DEMO_EMAIL,
      ANALYST_DEMO_PASSWORD: validEnvConfig.ANALYST_DEMO_PASSWORD,
    };
    const env = getEnv(minConfig);
    expect(env.RATE_LIMIT_PER_HOUR).toBe(20);
    expect(env.MAX_UPLOAD_BYTES).toBe(2097152);
  });

  it("Báo lỗi khi thiếu biến bắt buộc (ví dụ: thiếu DATABASE_URL)", () => {
    const invalidConfig = { ...validEnvConfig, DATABASE_URL: "" };
    expect(() => getEnv(invalidConfig)).toThrowError(/DATABASE_URL/);

    const result = validateEnv(invalidConfig);
    expect(result.success).toBe(false);
  });

  it("Báo lỗi khi GEMINI_MODEL bị thiếu hoặc rỗng (không có giá trị mặc định hardcode)", () => {
    const invalidConfig = { ...validEnvConfig, GEMINI_MODEL: "" };
    expect(() => getEnv(invalidConfig)).toThrowError(/GEMINI_MODEL/);
  });

  it("Báo lỗi khi SESSION_SECRET ngắn hơn 32 ký tự", () => {
    const invalidConfig = { ...validEnvConfig, SESSION_SECRET: "too-short-secret" };
    expect(() => getEnv(invalidConfig)).toThrowError(/SESSION_SECRET/);
  });

  it("Báo lỗi khi ANALYST_DEMO_PASSWORD ngắn hơn 8 ký tự", () => {
    const invalidConfig = { ...validEnvConfig, ANALYST_DEMO_PASSWORD: "12345" };
    expect(() => getEnv(invalidConfig)).toThrowError(/ANALYST_DEMO_PASSWORD/);
  });

  it("Import module không ném lỗi (no throw at top-level) khi môi trường rỗng", async () => {
    // Đảm bảo việc import env.ts hoàn toàn an toàn lúc build time hoặc trong môi trường chưa nạp .env
    const envModule = await import("../lib/config/env");
    expect(typeof envModule.getEnv).toBe("function");
    expect(typeof envModule.validateEnv).toBe("function");
  });
});


describe("Three-role auth configuration", () => {
  const common = { SESSION_SECRET: "this-is-a-test-secret-at-least-32-characters" };
  it("validates the new admin pair independently of database and AI configuration", () => {
    expect(getAuthEnv({ ...common, ADMIN_DEMO_EMAIL: "admin@demo.example", ADMIN_DEMO_PASSWORD: "admin-password!" }).ADMIN_DEMO_EMAIL).toBe("admin@demo.example");
  });
  it("fails closed on incomplete pairs, weak admin passwords or ambiguous roles", () => {
    expect(() => getAuthEnv({ ...common, ADMIN_DEMO_EMAIL: "admin@demo.example" })).toThrow();
    expect(() => getAuthEnv({ ...common, ADMIN_DEMO_EMAIL: "admin@demo.example", ADMIN_DEMO_PASSWORD: "short" })).toThrow();
    expect(() => getAuthEnv({ ...common, ADMIN_DEMO_EMAIL: "same@demo.example", ADMIN_DEMO_PASSWORD: "admin-password!", USER_DEMO_EMAIL: "SAME@demo.example", USER_DEMO_PASSWORD: "user-password!" })).toThrow();
  });
});
