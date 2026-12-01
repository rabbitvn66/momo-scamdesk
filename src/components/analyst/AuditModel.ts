import { z } from "zod";

export const AUDIT_ACTOR_LABELS = {
  ai: "AI",
  analyst: "Chuyên viên (analyst)",
  reporter: "Người báo cáo (reporter)",
  system: "Hệ thống (system)",
};
const ActorSchema = z.enum(["ai", "analyst", "reporter", "system"]);
const PageSchema = z
  .string()
  .regex(/^[1-9]\d*$/)
  .transform(Number)
  .pipe(z.number().int().max(1_000_000));
const ActionSchema = z
  .string()
  .trim()
  .max(100)
  .regex(/^[a-zA-Z0-9_.:-]*$/);
export type AuditSearchParams = Record<string, string | string[] | undefined>;

export function parseAuditFilters(params: AuditSearchParams) {
  const page = PageSchema.safeParse(params.page);
  const actor = ActorSchema.safeParse(params.actor);
  const action = ActionSchema.safeParse(params.action);
  return {
    page: page.success ? page.data : 1,
    actor: actor.success ? actor.data : undefined,
    action: action.success && action.data ? action.data : undefined,
  };
}

export function auditPageHref(filters: ReturnType<typeof parseAuditFilters>, page: number) {
  const query = new URLSearchParams({ page: String(Math.max(1, page)) });
  if (filters.actor) query.set("actor", filters.actor);
  if (filters.action) query.set("action", filters.action);
  return `/analyst/audit?${query}`;
}

// Chỉ metadata ngắn có định dạng xác định được hiển thị. Key lạ và nội dung
// tự do được ẩn hoàn toàn, kể cả khi chuỗi ngắn.
const SAFE_METADATA_KEYS = new Set([
  "case_id",
  "caseId",
  "package_id",
  "link_id",
  "recipient",
  "template_id",
  "previous_status",
  "new_status",
  "status",
  "result",
  "inputType",
  "taskType",
  "promptVersion",
  "prompt_version",
  "config_version",
  "cached",
  "success",
  "missing_count",
  "durationMs",
  "inputLength",
  "imageCount",
  "count",
  "score",
]);

export function formatAuditDetail(detail: unknown): string {
  let remaining = 30;
  function sanitize(value: unknown, depth: number): unknown {
    if (--remaining < 0 || depth > 3) return "[Đã rút gọn]";
    if (value === null || typeof value === "boolean" || typeof value === "number") return value;
    if (typeof value === "string") {
      if (value.length > 64) return "[Văn bản dài đã được cắt và ẩn]";
      if (depth === 0) return "[Đã ẩn nội dung văn bản]";
      return /^[a-zA-Z0-9_.:-]{1,64}$/.test(value) ? value : "[Đã ẩn nội dung văn bản]";
    }
    if (Array.isArray(value)) return "[Đã ẩn danh sách nội dung]";
    if (typeof value === "object" && value !== null) {
      const result: Record<string, unknown> = {};
      for (const [name, child] of Object.entries(value).slice(0, 12)) {
        if (!SAFE_METADATA_KEYS.has(name)) result["[Trường nội dung đã ẩn]"] = "[Đã ẩn nội dung]";
        else result[name] = sanitize(child, depth + 1);
      }
      if (Object.keys(value).length > 12) result["…"] = "[Đã rút gọn]";
      return result;
    }
    return "[Đã ẩn]";
  }
  return JSON.stringify(sanitize(detail, 0), null, 2);
}

export function formatAuditTime(date: Date): string {
  return new Intl.DateTimeFormat("vi-VN", {
    dateStyle: "short",
    timeStyle: "medium",
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(date);
}
