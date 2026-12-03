import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { AdvisoryContentSchema, AdvisoryImageSchema } from "../src/lib/advisories/content";
import { ADVISORY_LEVER_SLUGS } from "../src/lib/advisories/levers";
import { lintAdvisoryContent, lintAdvisoryTitle } from "../src/lib/advisories/lint";
import { createAdvisory } from "../src/lib/db/queries/advisories";
import { isApprovedAdvisoryImage, isVerifiedNewsSource } from "../src/lib/advisories/editorial";
import { ADVISORY_CATEGORIES } from "../src/lib/db/schema";

export const NewsSeedItemSchema = z.object({
  source_name: z.string().min(2).max(100),
  source_url: z.string().url().refine((u) => u.startsWith("https://"), "Phải là https://"),
  source_published_at: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Ngày đăng phải là YYYY-MM-DD"),
  category: z.enum(ADVISORY_CATEGORIES),
  scenario_family: z.string().nullable(),
  title_vi: z.string().min(5).max(160),
  summary_vi: z.string().min(20).max(700),
  how_they_manipulate: z.string().min(10).max(400),
  image: AdvisoryImageSchema.optional(),
  levers: z.array(z.enum(ADVISORY_LEVER_SLUGS)).min(1).max(3),
  warning_signs: z.array(z.string().min(5).max(140)).min(2).max(5),
  stop_moment: z.string().min(10).max(200),
  safe_script: z.array(z.string().min(5).max(140)).min(1).max(3),
  if_happened: z.string().min(10).max(300),
});

export async function runSeedAdvisories(options?: {
  filePath?: string;
  publish?: boolean;
  dryRun?: boolean;
}) {
  if (options?.publish) throw new Error("Seed chỉ tạo bản nháp; chuyên viên duyệt và xuất bản qua giao diện.");
  const targetPath =
    options?.filePath ?? path.join(process.cwd(), "data/seed/advisories.news.json");

  if (!fs.existsSync(targetPath)) {
    throw new Error("Không tìm thấy file seed bản tin.");
  }

  const raw = JSON.parse(fs.readFileSync(targetPath, "utf8"));
  if (!Array.isArray(raw) || raw.length === 0) throw new Error("Seed phải là mảng bản tin không rỗng.");
  const items: unknown[] = raw;
  const allowedSources = JSON.parse(
    fs.readFileSync(path.join(process.cwd(), "data/sources/sources.json"), "utf8")
  ) as Array<{ url: string; publisher: string }>;
  const allowlist = new Map(allowedSources.map((source) => [source.url, source.publisher]));
  let inserted = 0;
  let skipped = 0;
  const errors: string[] = [];
  const seen = new Set<string>();
  const prepared: Parameters<typeof createAdvisory>[0][] = [];

  for (const [index, item] of items.entries()) {
    const parsed = NewsSeedItemSchema.safeParse(item);
    if (!parsed.success) {
      errors.push(`Dòng ${index + 1}: ${parsed.error.issues.map(issue => issue.path.join(".") + ": " + issue.message).join("; ")}`);
      continue;
    }

    const d = parsed.data;
    // Strict allowlist: unknown URL/publisher pairs must not enter the public workflow.
    if (allowlist.get(d.source_url) !== d.source_name) {
      errors.push(`Dòng ${index + 1}: nguồn không nằm trong allowlist.`);
      continue;
    }
    const date = new Date(d.source_published_at + "T00:00:00Z");
    if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0,10) !== d.source_published_at || date.getTime() > Date.now()) {
      errors.push(`Dòng ${index + 1}: ngày đăng không hợp lệ.`); continue;
    }
    if (!isVerifiedNewsSource({name:d.source_name,url:d.source_url,published_at:d.source_published_at})) {
      errors.push(`Dòng ${index + 1}: nguồn/ngày chưa có trong bộ tin được đối chiếu.`); continue;
    }
    if (seen.has(d.source_url)) { errors.push(`Dòng ${index + 1}: trùng URL trong file.`); continue; }
    seen.add(d.source_url);
    if (d.image && (!isApprovedAdvisoryImage(d.image) || !fs.existsSync(path.join(process.cwd(), "public", d.image.path.slice(1))))) {
      errors.push(`Dòng ${index + 1}: không có file ảnh tĩnh.`); continue;
    }
    const content = AdvisoryContentSchema.safeParse({
      hook: `Khi bạn đọc thấy thông tin tương tự: ${d.title_vi.slice(0, 100)}`,
      story: d.summary_vi,
      levers: d.levers,
      how_they_manipulate: d.how_they_manipulate,
      image: d.image,
      warning_signs: d.warning_signs,
      stop_moment: d.stop_moment,
      safe_script: d.safe_script,
      if_happened: d.if_happened,
      reassurance:
        "Kẻ gian khai thác cảm xúc tự nhiên của con người chứ không phải vì bạn thiếu cẩn trọng.",
      is_composite: false,
    });

    if (!content.success || lintAdvisoryContent(content.data).length > 0 || lintAdvisoryTitle(d.title_vi).length > 0) {
      errors.push(`Dòng ${index + 1}: nội dung hoặc tiêu đề không đạt schema/lint.`);
      continue;
    }

    const dedupeKey = `news:${crypto
      .createHash("sha256")
      .update(d.source_url)
      .digest("hex")
      .slice(0, 24)}`;

    prepared.push({
      dedupe_key: dedupeKey,
      status: "draft",
      audience: "public",
      category: d.category,
      origin: "news",
      scenario_family: d.scenario_family,
      title: d.title_vi,
      content: content.data as unknown as Record<string, unknown>,
      sources: [
        {
          name: d.source_name,
          url: d.source_url,
          published_at: d.source_published_at,
        },
      ],
      created_by: "seed",
      published_by: null,
      published_at: null,
      expires_at: null,
    });

  }
  // Validate the whole file before performing any writes; fail loudly on invalid data.
  if (errors.length) throw new Error(errors.join("\n"));
  if (options?.dryRun !== false) return { skipped: 0, inserted: 0, validated: prepared.length, missingFile: false, dryRun: true };
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl || databaseUrl !== process.env.E2E_TEST_DATABASE_URL) throw new Error("Seed --apply chỉ cho phép trên database test cô lập.");
  const database = new URL(databaseUrl);
  if (!["localhost", "127.0.0.1", "::1"].includes(database.hostname) || !/^mori_e2e_[a-z0-9_]+$/.test(database.pathname.slice(1))) {
    throw new Error("Seed --apply yêu cầu PostgreSQL test local mori_e2e_*.");
  }
  for (const item of prepared) {
    const res = await createAdvisory(item, { skipDuplicate: true });
    if (!res.ok) throw new Error(`Không thể lưu bản nháp ${item.dedupe_key}. Đã lưu ${inserted}; có thể chạy lại an toàn.`);
    if (res.item) inserted += 1;
    else skipped += 1;
  }
  return { skipped, inserted, validated: prepared.length, missingFile: false, dryRun: false };
}

if (require.main === module) {
  const publish = process.argv.includes("--publish");
  runSeedAdvisories({ publish, dryRun: !process.argv.includes("--apply") })
    .then((r) => {
      if (!r.missingFile) {
        console.log(`Seed bản tin: dryRun=${r.dryRun}, validated=${r.validated}, inserted=${r.inserted}, duplicates=${r.skipped}`);
      }
      process.exit(0);
    })
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
