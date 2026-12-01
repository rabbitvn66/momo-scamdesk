import { z } from "zod";
import {
  SECURITY_REPORT_AREAS,
  SECURITY_REPORT_CATEGORIES,
  SECURITY_REPORT_SEVERITIES,
} from "@/lib/db/schema";

export function sanitizeReportText(input: string): string {
  if (!input || typeof input !== "string") return "";
  // Loại ký tự điều khiển trừ \n (\x0a) và \t (\x09)
  const noCtrl = input.replace(/[\x00-\x08\x0b-\x1f\x7f]/g, "");
  // Chuẩn hóa khoảng trắng liên tiếp trên cùng dòng
  const collapsed = noCtrl.replace(/[ \t]{2,}/g, " ");
  return collapsed.trim().slice(0, 1000);
}

const SECRET_PATTERNS: ReadonlyArray<{ code: string; pattern: RegExp }> = [
  { code: "google_api_key", pattern: /AIza[0-9A-Za-z_-]{20,}/ },
  {
    code: "jwt_token",
    pattern: /eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/,
  },
  {
    code: "pem_private_key",
    pattern: /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----/,
  },
  {
    code: "long_encoded_secret",
    pattern: /\b[A-Za-z0-9+/=_-]{40,}\b/,
  },
  {
    code: "password_assignment",
    pattern: /(?:password|mật\s*khẩu)\s*[:=]\s*\S{4,}/i,
  },
  {
    code: "postgres_connection_string",
    pattern: /postgres(?:ql)?:\/\/[^:\s]+:[^@\s]+@[^\s]+/i,
  },
];

export function detectSecretLikeContent(text: string): string[] {
  if (!text || typeof text !== "string") return [];
  const detected: string[] = [];
  for (const { code, pattern } of SECRET_PATTERNS) {
    if (pattern.test(text)) {
      detected.push(code);
    }
  }
  return detected;
}

export const SecurityReportInputSchema = z.object({
  category: z.enum(SECURITY_REPORT_CATEGORIES),
  area: z.enum(SECURITY_REPORT_AREAS),
  reporter_severity: z.enum(SECURITY_REPORT_SEVERITIES),
  description: z
    .string()
    .transform((val) => sanitizeReportText(val))
    .refine((val) => val.length >= 20, {
      message: "Mô tả sự cố phải có ít nhất 20 ký tự.",
    })
    .refine((val) => val.length <= 1000, {
      message: "Mô tả sự cố tối đa 1000 ký tự.",
    }),
  website: z.string().max(200).optional().default(""),
});

export type SecurityReportInput = z.infer<typeof SecurityReportInputSchema>;
