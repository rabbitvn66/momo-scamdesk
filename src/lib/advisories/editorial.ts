import { z } from "zod";
import { AdvisoryImageSchema, type AdvisoryContent } from "./content";
import allowedSources from "../../../data/sources/sources.json";
import verifiedNews from "../../../data/seed/advisories.news.json";
import imageManifest from "../../../data/seed/advisory-images.json";

export const AdvisoryVersionSchema = z.object({ expected_updated_at: z.string().datetime({ offset: true }) });
export const NewsSourceSchema = z.object({ name: z.string().min(1).max(100), url: z.string().url(), published_at: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) });
export function isVerifiedNewsSource(value: unknown): boolean {
  const parsed = NewsSourceSchema.safeParse(value);
  if (!parsed.success) return false;
  const s = parsed.data;
  return allowedSources.some(row => row.url === s.url && row.publisher === s.name)
    && verifiedNews.some(row => row.source_url === s.url && row.source_name === s.name && row.source_published_at === s.published_at);
}
export function isApprovedAdvisoryImage(value: unknown): boolean {
  const parsed = AdvisoryImageSchema.safeParse(value);
  if (!parsed.success) return false;
  return APPROVED_ADVISORY_IMAGES.some(candidate =>
    (Object.keys(candidate) as Array<keyof typeof candidate>).every(key => candidate[key] === parsed.data[key]));
}
export const APPROVED_ADVISORY_IMAGES = (imageManifest as unknown[]).flatMap(raw => {
  const parsed = AdvisoryImageSchema.safeParse(raw);
  return parsed.success ? [parsed.data] : [];
});
export function editorialIssue(origin: string, content: AdvisoryContent, sources: unknown): string | null {
  if (origin === "news" && (content.is_composite || !Array.isArray(sources) || sources.length === 0 || !sources.every(isVerifiedNewsSource))) {
    return "Nguồn hoặc ngày đăng chưa được đối chiếu, hoặc nội dung bị gắn nhãn tổng hợp. Cần rà soát nguồn trước khi xuất bản.";
  }
  if (origin === "system_cases" && !content.is_composite) return "Bản tin từ hồ sơ phải giữ nhãn tình huống tổng hợp.";
  if (content.image && !isApprovedAdvisoryImage(content.image)) return "Ảnh chưa có trong danh mục tư liệu được kiểm tra quyền sử dụng.";
  return null;
}
export function matchesAdvisoryVersion(updatedAt: Date, expected: string): boolean {
  return updatedAt.getTime() === Date.parse(expected);
}
export const IMAGE_LICENSE_URLS: Record<NonNullable<AdvisoryContent["image"]>["license"], string> = {
  CC0: "https://creativecommons.org/publicdomain/zero/1.0/",
  "CC-BY-4.0": "https://creativecommons.org/licenses/by/4.0/",
  "CC-BY-SA-4.0": "https://creativecommons.org/licenses/by-sa/4.0/",
  "public-domain": "https://creativecommons.org/publicdomain/mark/1.0/",
};
