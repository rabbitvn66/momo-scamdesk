import { describe, it, expect } from "vitest";
import { SignJWT } from "jose";
import { createSessionToken, verifySessionToken } from "../lib/auth/session";

describe("Auth & Session Management (session.ts)", () => {
  const testSecret = "super-secret-random-key-at-least-32-chars-long";
  const wrongSecret = "another-wrong-secret-key-at-least-32-chars-long";

  it("Tạo và xác thực token JWT hợp lệ với role analyst", async () => {
    const token = await createSessionToken({ role: "analyst", userId: "demo-analyst-01" }, testSecret);
    expect(typeof token).toBe("string");
    expect(token.split(".").length).toBe(3);

    const session = await verifySessionToken(token, testSecret);
    expect(session.role).toBe("analyst");
    expect(session.userId).toBe("demo-analyst-01");
  });

  it("Từ chối cookie giả mạo / chuỗi token cố định không phải JWT", async () => {
    const fakeToken = "valid_analyst_token_2026";
    const session = await verifySessionToken(fakeToken, testSecret);
    expect(session.role).toBe("anonymous");
    expect(session.userId).toBeUndefined();
  });

  it("Từ chối token null, undefined hoặc chuỗi rỗng", async () => {
    expect((await verifySessionToken(null, testSecret)).role).toBe("anonymous");
    expect((await verifySessionToken(undefined, testSecret)).role).toBe("anonymous");
    expect((await verifySessionToken("", testSecret)).role).toBe("anonymous");
  });

  it("Từ chối token được ký bằng secret khác", async () => {
    const token = await createSessionToken({ role: "analyst", userId: "demo-analyst-01" }, wrongSecret);
    const session = await verifySessionToken(token, testSecret);
    expect(session.role).toBe("anonymous");
  });

  it("Từ chối token đã hết hạn (expired token)", async () => {
    const key = new TextEncoder().encode(testSecret);
    // Ký token với hạn trong quá khứ (-10s)
    const expiredToken = await new SignJWT({ role: "analyst", userId: "demo-analyst-01" })
      .setProtectedHeader({ alg: "HS256", typ: "JWT" })
      .setIssuedAt(Math.floor(Date.now() / 1000) - 100)
      .setExpirationTime(Math.floor(Date.now() / 1000) - 10)
      .sign(key);

    const session = await verifySessionToken(expiredToken, testSecret);
    expect(session.role).toBe("anonymous");
  });

  it("Từ chối token tấn công với thuật toán none (alg: 'none')", async () => {
    // Tạo JWT giả với header alg: none không có chữ ký
    const header = Buffer.from(JSON.stringify({ alg: "none", typ: "JWT" })).toString("base64url");
    const payload = Buffer.from(
      JSON.stringify({
        role: "analyst",
        userId: "hacker-01",
        exp: Math.floor(Date.now() / 1000) + 3600,
      })
    ).toString("base64url");
    const unsignedToken = `${header}.${payload}.`;

    const session = await verifySessionToken(unsignedToken, testSecret);
    expect(session.role).toBe("anonymous");
  });
});
