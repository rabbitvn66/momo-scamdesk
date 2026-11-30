import { z } from "zod";
import {
  ActionPackageContentSchema,
  ActionPackageRecipientSchema,
  ActionPackageStatusSchema,
  type ActionPackageStatus,
} from "@/lib/ai/schemas/package";
import { mapApiErrorToMessage } from "@/lib/client/api";

export const PackageSchema = z.object({
  id: z.string(),
  recipient: ActionPackageRecipientSchema,
  status: ActionPackageStatusSchema,
  content: ActionPackageContentSchema,
  missing_fields: z.array(z.string()).nullish(),
  redactions: z.array(z.string()).nullish(),
});
export type PackageView = z.infer<typeof PackageSchema>;
export const PACKAGE_STATUS_LABELS = {
  draft: "Bản nháp",
  reviewed: "Đã duyệt",
  exported: "Đã xuất",
};

export function nextPackageStatus(status: ActionPackageStatus): "reviewed" | "exported" | null {
  return status === "draft" ? "reviewed" : status === "reviewed" ? "exported" : null;
}

export const PACKAGE_SECTIONS = [
  ["facts_established", "Dữ kiện ghi nhận"],
  ["evidence_summary", "Tóm tắt bằng chứng"],
  ["recommended_actions", "Đề xuất hành động"],
] as const;

export function packageCopyText(pkg: PackageView): string {
  const content = pkg.content;
  return [
    "ILLUSTRATIVE — mẫu minh họa chưa được tổ chức nào xác minh",
    content.title,
    content.recipient_label,
    content.executive_summary,
    ...PACKAGE_SECTIONS.map(([key, label]) => `${label}:\n${content[key].join("\n")}`),
    `Thông tin còn thiếu:\n${(pkg.missing_fields ?? content.missing_fields).join("\n")}`,
    `Dữ liệu đã được che:\n${(pkg.redactions ?? content.redacted_fields).join("\n")}`,
    content.disclaimer,
    "Analyst tự gửi qua kênh chính thức; ScamDesk không gửi hộ",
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
