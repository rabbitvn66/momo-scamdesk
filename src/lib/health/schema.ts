import { z } from "zod";

export const HealthDetailsSchema = z.object({
  status: z.enum(["ok", "degraded"]), checked_at: z.string(),
  checks: z.array(z.object({ code: z.string(), ok: z.boolean(), note_vi: z.string() })),
});
export type HealthDetails = z.infer<typeof HealthDetailsSchema>;
