import { z } from "zod";
import { ADVISORY_LEVER_SLUGS } from "./levers";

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
});

export type AdvisoryContent = z.infer<typeof AdvisoryContentSchema>;
