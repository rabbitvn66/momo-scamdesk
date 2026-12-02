import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { POST } from "@/app/api/auth/user/login/route";

describe("Legacy user login endpoint", () => {
  it("redirects POST to the single login endpoint without a second verifier", async () => {
    const response = await POST(new NextRequest("http://localhost:3000/api/auth/user/login", { method: "POST" }));
    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("http://localhost:3000/api/auth/login");
  });
});
