import { z } from "zod";

export const PrecheckContextSchema = z.object({
  first_time_recipient: z.boolean(),
  typical_amount_vnd: z
    .number()
    .int("Số tiền thông thường phải là số nguyên")
    .positive("Số tiền thông thường phải lớn hơn 0")
    .max(10_000_000_000, "Số tiền thông thường vượt quá giới hạn")
    .nullable(),
  guided_by_third_party: z.boolean(),
});

export const PrecheckInputSchema = z.object({
  recipient: z
    .string()
    .trim()
    .min(6, "Số tài khoản hoặc số điện thoại phải có từ 6 đến 20 ký tự")
    .max(20, "Số tài khoản hoặc số điện thoại phải có từ 6 đến 20 ký tự"),
  recipient_bank: z.string().trim().max(80).optional(),
  amount_vnd: z
    .number()
    .int("Số tiền phải là số nguyên")
    .positive("Số tiền phải lớn hơn 0")
    .max(10_000_000_000, "Số tiền tối đa là 10.000.000.000 VND"),
  memo: z
    .string()
    .max(300, "Lời nhắn tối đa 300 ký tự")
    .default(""),
  link: z
    .string()
    .max(500, "Liên kết tối đa 500 ký tự")
    .optional(),
  context: PrecheckContextSchema,
});

export type PrecheckInput = z.infer<typeof PrecheckInputSchema>;

export type RiskLevel = "low" | "medium" | "high";

export interface PrecheckSignal {
  code: string;
  points: number;
  reason_vi: string;
}

export interface PrecheckFrictionItem {
  type: "reminder" | "countdown" | "pause" | "refer" | "confirm_risk";
  label_vi: string;
  description_vi: string;
  countdown_seconds?: number;
}

export interface PrecheckIntelResult {
  available: boolean;
  matched: boolean;
  scenario_family?: string;
}

export interface UrlFindingOutput {
  host_defanged: string;
  signals: string[];
}

export interface PrecheckResult {
  level: RiskLevel;
  score: number;
  signals: PrecheckSignal[];
  config_version: string;
  illustrative: true;
  intel_available: boolean;
  matched_scenario_family?: string;
  url_findings?: UrlFindingOutput[];
  friction: PrecheckFrictionItem[];
}
