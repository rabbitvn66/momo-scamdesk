import { describe, it, expect } from "vitest";
import { generateStructured } from "../lib/ai/adapter";
import { z } from "zod";

describe("AI Adapter suy giảm có kiểm soát (Degraded)", () => {
  it("Khi gặp lỗi hoặc thiếu key thì trả degraded thay vì crash", async () => {
    const dummySchema = z.object({ test: z.string() });
    const response = await generateStructured({
      schema: dummySchema,
      system: "test",
      input: "test",
    });

    expect(response.degraded).toBe(true);
    expect(response.success).toBe(false);
  });
});
