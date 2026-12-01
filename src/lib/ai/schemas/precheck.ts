import { z } from "zod";

export const PRECHECK_EXTRA_SIGNAL_SLUGS = [
  "urgency_pressure",
  "secrecy_request",
  "unusual_payment_instruction",
] as const;

export type PrecheckExtraSignalSlug = (typeof PRECHECK_EXTRA_SIGNAL_SLUGS)[number];

export const PrecheckLLMOutputSchema = z.object({
  explanation_vi: z.string().max(400),
  scenario_family: z
    .enum(["police_impersonation", "investment_or_job", "fake_receipt", "other"])
    .nullable(),
  extra_signals: z.array(z.string()).default([]),
});

export type PrecheckLLMOutput = z.infer<typeof PrecheckLLMOutputSchema>;
