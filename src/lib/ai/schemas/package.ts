import { z } from "zod";

/**
 * @file package.ts
 * @description Zod schema cho Owner Action Package (bản nháp kiến nghị hành động).
 */

export const ActionPackageRecipientSchema = z.enum(["risk_lead", "legal"]);
export type ActionPackageRecipient = z.infer<typeof ActionPackageRecipientSchema>;

export const ActionPackageStatusSchema = z.enum(["draft", "reviewed", "exported"]);
export type ActionPackageStatus = z.infer<typeof ActionPackageStatusSchema>;

export const ActionPackageContentSchema = z.object({
  title: z.string(),
  recipient_label: z.string(),
  executive_summary: z.string(),
  facts_established: z.array(z.string()),
  evidence_summary: z.array(z.string()),
  recommended_actions: z.array(z.string()),
  missing_fields: z.array(z.string()).describe("Các thông tin còn thiếu cần bổ sung"),
  redacted_fields: z.array(z.string()).describe("Các trường đã được che bớt để đảm bảo quyền riêng tư"),
  disclaimer: z.string().default("Tài liệu minh họa do AI hỗ trợ soạn thảo - Không có giá trị pháp lý tự động"),
});

export type ActionPackageContent = z.infer<typeof ActionPackageContentSchema>;
