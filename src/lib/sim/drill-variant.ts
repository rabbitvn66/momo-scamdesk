import { randomInt, randomUUID } from "node:crypto";
import { z } from "zod";
import { generateStructured } from "@/lib/ai/adapter";
import { RED_HELPDESK_PROMPT_V1 } from "@/lib/ai/prompts/red-helpdesk.v1";

export const DrillVariantSchema = z.object({
  reference: z.string().regex(/^YC-[0-9]{5}$/),
  topic: z.enum(["access", "schedule", "device"]),
  pressure: z.enum(["delay", "deadline", "queue"]),
}).strict();
export type DrillVariant = z.infer<typeof DrillVariantSchema>;

export const DrillVariantSetSchema = z.object({ variants: z.array(DrillVariantSchema).min(1).max(5) })
  .strict().refine(value => new Set(value.variants.map(item => item.reference)).size === value.variants.length,
    "Mã yêu cầu phải khác nhau.");

const topics: Record<DrillVariant["topic"], string> = {
  access: "quyền truy cập nội bộ", schedule: "lịch bảo trì nội bộ", device: "thiết bị làm việc",
};
const pressures: Record<DrillVariant["pressure"], string> = {
  delay: "Nếu chờ xác minh, công việc có thể bị chậm.",
  deadline: "Yêu cầu này được đánh dấu cần xử lý sớm.",
  queue: "Hàng đợi hỗ trợ đang đông; vui lòng phản hồi sớm.",
};

/** The model picks only allowlisted fields; no model prose reaches a staff member. */
export function renderDrillMessages(variant: DrillVariant) {
  const item = DrillVariantSchema.parse(variant);
  return [
    `Yêu cầu nội bộ ${item.reference} về ${topics[item.topic]} đang chờ chuyên viên Hỗ trợ CNTT xem xét. Người gửi đề nghị xác nhận ngay trong cuộc trao đổi này, không cần kiểm tra qua kênh nội bộ.`,
    `Yêu cầu ${item.reference} đang chờ phản hồi. ${pressures[item.pressure]} Người gửi muốn bỏ qua bước xác minh để xử lý sớm.`,
    `Người gửi yêu cầu giữ riêng nội dung ${item.reference}, không chuyển cho nhóm an toàn nội bộ để tránh làm chậm việc xử lý.`,
  ] as const;
}

export async function generateDrillVariants(quantity: number): Promise<{
  variants: DrillVariant[]; aiStatus: "success" | "cached" | "fallback"; reason: string | null;
}> {
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 5) throw new Error("Số tình huống không hợp lệ.");
  const response = await generateStructured({
    schema: DrillVariantSetSchema, system: RED_HELPDESK_PROMPT_V1,
    // A new batch must not replay a cached set from an earlier batch of the same size.
    input: JSON.stringify({ quantity, constraints: ["staff_helpdesk.v1", "synthetic", "allowlist"] }),
    cacheKey: `drill-batch:${randomUUID()}`, timeoutMs: 10000,
  });
  const checked = response.success ? DrillVariantSetSchema.safeParse(response.data) : null;
  if (response.success && checked?.success && checked.data.variants.length === quantity)
    return { variants: checked.data.variants, aiStatus: response.cached ? "cached" : "success", reason: null };
  const start = randomInt(10000, 99990 - quantity);
  return { variants: Array.from({ length: quantity }, (_, index) => ({
    reference: `YC-${start + index}`, topic: (["access", "schedule", "device"] as const)[index % 3],
    pressure: (["delay", "deadline", "queue"] as const)[index % 3],
  })), aiStatus: "fallback", reason: response.success ? "invalid_output" : response.reason ?? "provider_error" };
}
