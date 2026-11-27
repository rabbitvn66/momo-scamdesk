import { describe, it, expect } from "vitest";
import { hashIp, calculateWindow } from "../lib/ratelimit";

describe("Rate Limiting Logic (ratelimit.ts)", () => {
  const secret = "this-is-a-super-secret-key-at-least-32-chars-long";

  describe("hashIp", () => {
    it("Băm ổn định cho cùng một địa chỉ IP", () => {
      const ip = "192.168.1.100";
      const hash1 = hashIp(ip, secret);
      const hash2 = hashIp(ip, secret);
      expect(hash1).toBe(hash2);
      expect(hash1.length).toBe(64); // SHA-256 hex
    });

    it("Cho các hash khác nhau khi địa chỉ IP khác nhau", () => {
      const hashA = hashIp("1.1.1.1", secret);
      const hashB = hashIp("8.8.8.8", secret);
      expect(hashA).not.toBe(hashB);
    });

    it("Không chứa hoặc làm lộ địa chỉ IP gốc", () => {
      const ip = "203.0.113.195";
      const hash = hashIp(ip, secret);
      expect(hash).not.toContain(ip);
      expect(hash).not.toContain("203");
    });
  });

  describe("calculateWindow", () => {
    it("Làm tròn giờ chính xác về đầu giờ và resetAt là 1 giờ sau", () => {
      const sampleDate = new Date(2026, 10, 27, 14, 35, 42, 123);
      const { windowStart, resetAt } = calculateWindow(sampleDate);

      expect(windowStart.getHours()).toBe(14);
      expect(windowStart.getMinutes()).toBe(0);
      expect(windowStart.getSeconds()).toBe(0);
      expect(windowStart.getMilliseconds()).toBe(0);

      expect(resetAt.getTime() - windowStart.getTime()).toBe(60 * 60 * 1000);
      expect(resetAt.getHours()).toBe(15);
      expect(resetAt.getMinutes()).toBe(0);
    });
  });
});
