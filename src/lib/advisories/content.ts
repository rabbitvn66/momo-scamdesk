import { z } from "zod";
import { ADVISORY_LEVER_SLUGS } from "./levers";

export const AdvisoryImageSchema = z.object({
  path: z.string().regex(/^\/advisories\/[a-z0-9/_-]+\.(?:jpg|jpeg|png|webp)$/),
  alt: z.string().trim().min(10).max(180),
  caption: z.string().trim().min(5).max(200),
  source_url: z.string().url().refine((url) => url.startsWith("https://")),
  license: z.enum(["CC0", "CC-BY-4.0", "CC-BY-SA-4.0", "public-domain"]),
  author: z.string().trim().min(1).max(160),
  changes: z.string().trim().min(1).max(160),
});

export const AdvisoryContentSchema = z.object({
  hook: z.string().trim().min(10).max(160),
  story: z.string().trim().min(20).max(700),
  levers: z.array(z.enum(ADVISORY_LEVER_SLUGS)).min(1).max(3),
  how_they_manipulate: z.string().trim().min(10).max(400),
  warning_signs: z.array(z.string().trim().min(5).max(140)).min(2).max(5),
  stop_moment: z.string().trim().min(10).max(200),
  safe_script: z.array(z.string().trim().min(5).max(140)).min(1).max(3),
  if_happened: z.string().trim().min(10).max(300),
  reassurance: z.string().trim().min(10).max(200),
  is_composite: z.boolean(),
  image: AdvisoryImageSchema.optional(),
});

export type AdvisoryContent = z.infer<typeof AdvisoryContentSchema>;

// Historical rows may predate the current schema. Keep their editable text while
// presenting missing fields as blanks; validation still runs before save.
export function editableAdvisoryContent(value: unknown, origin: string): AdvisoryContent {
  const raw = value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown> : {};
  const stringField = (key: string) => typeof raw[key] === "string" ? raw[key] as string : "";
  const stringList = (key: string) => Array.isArray(raw[key])
    ? (raw[key] as unknown[]).filter((entry): entry is string => typeof entry === "string") : [];
  const image = AdvisoryImageSchema.safeParse(raw.image);
  return {
    hook: stringField("hook"), story: stringField("story"),
    how_they_manipulate: stringField("how_they_manipulate"),
    stop_moment: stringField("stop_moment"), if_happened: stringField("if_happened"),
    reassurance: stringField("reassurance"), warning_signs: stringList("warning_signs"),
    safe_script: stringList("safe_script"),
    levers: stringList("levers").filter((slug): slug is AdvisoryContent["levers"][number] =>
      (ADVISORY_LEVER_SLUGS as readonly string[]).includes(slug)),
    is_composite: typeof raw.is_composite === "boolean" ? raw.is_composite : origin === "system_cases",
    ...(image.success ? { image: image.data } : {}),
  };
}
