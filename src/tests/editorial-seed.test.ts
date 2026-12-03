import { describe, expect, it, vi } from "vitest";
import { runSeedAdvisories } from "../../scripts/seed-advisories";
const mocks = vi.hoisted(() => ({ create: vi.fn() }));
vi.mock("@/lib/db/queries/advisories", () => ({ createAdvisory: mocks.create }));
describe("editorial seed", () => {
  it("validates all ten reviewed drafts without any database write", async () => {
    const result = await runSeedAdvisories();
    expect(result.validated).toBe(10);
    expect(result.inserted).toBe(0);
    expect(result.dryRun).toBe(true);
    expect(mocks.create).not.toHaveBeenCalled();
  });
  it("forbids direct publication from seed", async () => {
    await expect(runSeedAdvisories({ publish: true })).rejects.toThrow("Seed chỉ tạo bản nháp");
  });
});

import { isVerifiedNewsSource, isApprovedAdvisoryImage, matchesAdvisoryVersion, APPROVED_ADVISORY_IMAGES } from "@/lib/advisories/editorial";
import { editableAdvisoryContent, AdvisoryContentSchema } from "@/lib/advisories/content";
import { lintAdvisoryTitle } from "@/lib/advisories/lint";
import news from "../../data/seed/advisories.news.json";
describe("editorial verification", () => {
  it("checks exact verified source, publisher and publication date", () => {
    for (const row of news) expect(isVerifiedNewsSource({name:row.source_name,url:row.source_url,published_at:row.source_published_at})).toBe(true);
    expect(isVerifiedNewsSource({name:news[0].source_name,url:news[0].source_url,published_at:"2020-01-01"})).toBe(false);
    expect(isVerifiedNewsSource({name:news[0].source_name,url:"https://unverified.example",published_at:news[0].source_published_at})).toBe(false);
  });
  it("rejects a claimed licensed image not in the approved local asset manifest", () => {
    expect(isApprovedAdvisoryImage({path:"/advisories/missing.jpg",alt:"Ảnh điện thoại trên bàn",caption:"Ảnh minh họa",source_url:"https://commons.wikimedia.org/wiki/File:Example.jpg",license:"CC-BY-4.0",author:"Example",changes:"Không"})).toBe(false);
  });
  it("accepts only intact metadata from the two licensed assets", () => {
    expect(APPROVED_ADVISORY_IMAGES).toHaveLength(2);
    for (const image of APPROVED_ADVISORY_IMAGES) {
      expect(isApprovedAdvisoryImage(image)).toBe(true);
      expect(isApprovedAdvisoryImage({ ...image, license: "CC0" })).toBe(false);
    }
  });
  it("opens malformed historical content for repair without trusting its image", () => {
    const content = editableAdvisoryContent({ hook: "Old hook", warning_signs: null, image: { path: "/outside.jpg" } }, "news");
    expect(content.hook).toBe("Old hook");
    expect(content.warning_signs).toEqual([]);
    expect(content.image).toBeUndefined();
    expect(AdvisoryContentSchema.safeParse(content).success).toBe(false);
  });
  it("does not confuse Vietnamese words with shaming", () => {
    expect(lintAdvisoryTitle("Đối chiếu nguồn tin")).toEqual([]);
    expect(lintAdvisoryTitle("Người dùng ngu")).toEqual(expect.arrayContaining([expect.objectContaining({code:"contains_shaming"})]));
  });
  it("rejects stale browser versions", () => {
    expect(matchesAdvisoryVersion(new Date("2026-12-03T00:00:00.001Z"), "2026-12-03T00:00:00.000Z")).toBe(false);
  });
});
