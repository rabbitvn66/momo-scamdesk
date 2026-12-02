import { describe, expect, it, vi } from "vitest";
import { runSeedAdvisories } from "../../scripts/seed-advisories";
const mocks = vi.hoisted(() => ({ create: vi.fn() }));
vi.mock("@/lib/db/queries/advisories", () => ({ createAdvisory: mocks.create }));
describe("editorial seed", () => {
  it("validates all eleven reviewed drafts without any database write", async () => {
    const result = await runSeedAdvisories();
    expect(result.validated).toBe(11);
    expect(result.inserted).toBe(0);
    expect(result.dryRun).toBe(true);
    expect(mocks.create).not.toHaveBeenCalled();
  });
  it("forbids direct publication from seed", async () => {
    await expect(runSeedAdvisories({ publish: true })).rejects.toThrow("Seed chỉ tạo bản nháp");
  });
});
