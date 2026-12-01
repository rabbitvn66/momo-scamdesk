import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { DEMO_USER_PROFILE } from "@/lib/user/demo-profile";

describe("DEMO_USER_PROFILE", () => {
  it("không trùng định danh nào trong seed data", () => {
    const seedSrc = fs.readFileSync(
      path.join(process.cwd(), "data/seed/cases.seed.json"),
      "utf8"
    );
    for (const r of DEMO_USER_PROFILE.trusted_recipients) {
      expect(seedSrc).not.toContain(r.id);
    }
    expect(DEMO_USER_PROFILE.is_synthetic).toBe(true);
  });
});
