import { z } from "zod";
import {
  ActionPackageRecipientSchema,
  ActionPackageStatusSchema,
} from "@/lib/ai/schemas/package";
import { mapApiErrorToMessage } from "@/lib/client/api";
import { displayLabel } from "@/lib/analyst/labels";
import { StoredPackageContentSchema, type StoredPackageContent } from "@/lib/packages/workflow";
export { nextPackageStatus } from "@/lib/packages/workflow";

export const PackageSchema = z.object({
  id: z.string(),
  recipient: ActionPackageRecipientSchema,
  status: ActionPackageStatusSchema,
  content: StoredPackageContentSchema,
  revision: z.string().regex(/^[a-f0-9]{64}$/),
  privacy_review_required: z.boolean().optional(),
  outcome_review_required: z.boolean().optional(),
  missing_fields: z.array(z.string()).nullish(),
  redactions: z.array(z.string()).nullish(),
});
export type PackageView = z.infer<typeof PackageSchema>;
export const PACKAGE_STATUS_LABELS = {
  draft: "Bản nháp",
  reviewed: "Đã xác nhận",
  exported: "Đã xuất báo cáo",
};

export function generationLabel(content: StoredPackageContent): string {
  switch (content.generation_mode) {
    case "ai": return "AI hỗ trợ soạn thảo";
    case "fallback": return "Khung mẫu dự phòng (AI không khả dụng)";
    case "template": return "Khung mẫu theo kết luận hồ sơ";
    default: return "Nguồn soạn thảo chưa được ghi nhận";
  }
}

export const PACKAGE_SECTIONS = [
  ["facts_established", "Dữ kiện ghi nhận"],
  ["evidence_summary", "Tóm tắt bằng chứng"],
  ["recommended_actions", "Đề xuất hành động"],
] as const;

export function reportTypeLabel(recipient: PackageView["recipient"]): string {
  return recipient === "legal" ? "Báo cáo tổng hợp bằng chứng" : "Báo cáo đánh giá rủi ro";
}

export function packageCopyText(pkg: PackageView): string {
  const content = pkg.content;
  return [
    "Mẫu minh họa — chưa được tổ chức nào xác minh",
    content.title,
    reportTypeLabel(pkg.recipient),
    generationLabel(content),
    ...(content.edited_by_analyst ? ["Đã được chuyên viên chỉnh sửa"] : []),
    `Kết luận hồ sơ tại lúc duyệt: ${content.case_outcome_at_review === undefined ? "Chưa ghi nhận" : displayLabel(content.case_outcome_at_review)}`,
    content.executive_summary,
    ...PACKAGE_SECTIONS.map(([key, label]) => `${label}:\n${content[key].join("\n")}`),
    `Thông tin còn thiếu:\n${(pkg.missing_fields ?? content.missing_fields).join("\n")}`,
    `Dữ liệu đã được che:\n${(pkg.redactions ?? content.redacted_fields).join("\n")}`,
    content.disclaimer,
    "Chuyên viên quyết định cách sử dụng báo cáo; Mori không gửi hộ",
  ].join("\n\n");
}

export async function packagesRequest<T extends z.ZodTypeAny>(
  url: string,
  schema: T,
  init?: RequestInit
): Promise<z.output<T>> {
  let response: Response;
  try {
    response = await fetch(url, { ...init, cache: "no-store" });
  } catch {
    throw new Error("Không thể kết nối máy chủ. Vui lòng thử lại.");
  }
  const data: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const error = z
      .object({ error: z.object({ code: z.string(), message: z.string() }) })
      .safeParse(data);
    throw new Error(mapApiErrorToMessage(response.status, error.success ? error.data : null));
  }
  const parsed = schema.safeParse(data);
  if (!parsed.success) throw new Error("Dữ liệu gói đề nghị không hợp lệ. Vui lòng tải lại.");
  return parsed.data;
}
