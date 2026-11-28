import { describe, it, expect } from "vitest";
import { normalizePhone, normalizeEntityValue } from "../lib/matching/normalize";

describe("normalize số điện thoại synthetic", () => {
    it("chấp nhận định danh DEMO-PHONE", () => {
        expect(normalizePhone("DEMO-PHONE-0009")).toBe("DEMO-PHONE-0009");
        expect(normalizeEntityValue("phone", "demo-phone-0009").isValid).toBe(true);
    });
    it("vẫn từ chối số điện thoại thật sai định dạng", () => {
        expect(normalizePhone("12345")).toBe("");
        expect(normalizePhone("abc123")).toBe("");
        expect(normalizePhone("0123456789")).toBe("");
    });
    it("vẫn chấp nhận số di động hợp lệ", () => {
        expect(normalizePhone("0901234567")).toBe("0901234567");
    });
});