import { describe, it, expect } from "vitest";
import { EXTRACT_PROMPT_V3, PROMPT_VERSION } from "../lib/ai/prompts/extract.v3";
import { DefaultPromptRegistry } from "../lib/ai/adapter";

describe("extract.v3", () => {
    it("có phiên bản và quy tắc loại định danh của nạn nhân", () => {
        expect(PROMPT_VERSION).toBe("extract.v3");
        expect(EXTRACT_PROMPT_V3).toContain("CHỈ TRÍCH XUẤT ĐỊNH DANH THUỘC PHÍA ĐỐI TƯỢNG LỪA ĐẢO");
        expect(EXTRACT_PROMPT_V3).toContain("TUYỆT ĐỐI KHÔNG trích xuất tài khoản");
    });
    it("được đăng ký trong registry", () => {
        expect(new DefaultPromptRegistry().resolve(EXTRACT_PROMPT_V3)).toBeTruthy();
    });
});