import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { packagesRequest } from "@/components/analyst/PackagesModel";

afterEach(() => vi.unstubAllGlobals());

describe("packages HTTP boundary", () => {
  it("shows a Vietnamese message for network errors", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    await expect(packagesRequest("/api/cases/DEMO/packages", z.object({}))).rejects.toThrow(
      "Không thể kết nối máy chủ"
    );
  });
  it.each([400, 401, 429, 503])("preserves API messages for HTTP %s", async (status) => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            error: { code: "degraded", message: "DEMO thông báo lỗi từ máy chủ" },
          }),
          { status }
        )
      )
    );
    await expect(packagesRequest("/api/cases/DEMO/packages", z.object({}))).rejects.toThrow(
      "DEMO thông báo lỗi từ máy chủ"
    );
  });
  it("rejects malformed success JSON", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response('{"packages":null}')));
    await expect(
      packagesRequest("/api/cases/DEMO/packages", z.object({ packages: z.array(z.string()) }))
    ).rejects.toThrow("Dữ liệu gói đề nghị không hợp lệ");
  });
  it("uses an uncached request and validates success", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('{"success":true}'));
    vi.stubGlobal("fetch", fetchMock);
    await expect(
      packagesRequest("/api/cases/DEMO/packages", z.object({ success: z.literal(true) }), {
        method: "PATCH",
      })
    ).resolves.toEqual({ success: true });
    expect(fetchMock).toHaveBeenCalledWith("/api/cases/DEMO/packages", {
      method: "PATCH",
      cache: "no-store",
    });
  });
});
