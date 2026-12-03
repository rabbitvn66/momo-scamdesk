import { z } from "zod";
import { displayLabel } from "@/lib/analyst/labels";

export const AUDIT_ACTOR_LABELS = {
  ai: "AI",
  analyst: "Chuyên viên",
  reporter: "Người báo cáo",
  system: "Hệ thống",
};
export const AUDIT_ACTION_LABELS: Record<string, string> = {
  create_case: "Tiếp nhận báo cáo", extract_case: "Trích xuất hồ sơ", extract_degraded: "Chuyển sang nhập tay",
  reporter_confirm: "Người báo cáo xác nhận", analyst_update_case: "Cập nhật ca", analyst_confirm_case: "Chuyên viên xác nhận hồ sơ", match_case: "Đề xuất ca liên quan",
  decision_confirm: "Xác nhận liên kết", decision_reject: "Từ chối liên kết", decision_remove: "Gỡ liên kết", decision_confirmed_link: "Xác nhận liên kết", decision_rejected_link: "Từ chối liên kết", decision_removed_link: "Gỡ liên kết",
  create_package: "Tạo gói đề nghị", review_package: "Duyệt gói đề nghị", export_package: "Xuất bản nháp",
  indicators_promoted: "Duyệt chỉ báo", indicators_revoked: "Gỡ chỉ báo", indicators_revoked_auto: "Thu hồi điều kiện tra cứu",
  llm_generate: "Xử lý yêu cầu AI", sec_login_success: "Đăng nhập thành công", sec_login_failed: "Đăng nhập thất bại", sec_login_throttled: "Giới hạn đăng nhập",
  sec_unauthorized_access: "Truy cập không đúng quyền", sec_injection_suspected: "Dấu hiệu chỉ dẫn bất thường", sec_rate_limited: "Giới hạn yêu cầu",
  advisory_drafted: "Soạn bản tin", advisory_edited: "Sửa bản tin", advisory_published: "Xuất bản bản tin", advisory_rejected: "Từ chối bản tin", advisory_archived: "Lưu trữ bản tin",
  security_alert_updated: "Cập nhật cảnh báo bảo mật", security_report_submitted: "Tiếp nhận báo cáo sự cố", security_report_updated: "Cập nhật báo cáo sự cố", precheck_referred: "Chuyển kiểm tra cho chuyên viên",
  precheck_feedback_draft: "Lưu nháp phản hồi", precheck_feedback_sent: "Gửi phản hồi người dùng",
};

export function auditDetailSummary(detail: unknown): string {
  const safe: unknown = JSON.parse(formatAuditDetail(detail));
  if (!safe || typeof safe !== "object" || Array.isArray(safe)) return "Nội dung được bảo vệ.";
  const metadata = safe as Record<string, unknown>;
  const parts: string[] = [];
  for (const [key, label] of [["previous_status", "Trước"], ["new_status", "Sau"], ["status", "Trạng thái"]]) {
    if (typeof metadata[key] === "string") parts.push(`${label}: ${displayLabel(metadata[key])}`);
  }
  if (typeof metadata.success === "boolean") parts.push(metadata.success ? "Thành công" : "Chưa hoàn tất");
  if (typeof metadata.cached === "boolean" && metadata.cached) parts.push("Dùng kết quả đã lưu");
  if (typeof metadata.count === "number" && Number.isFinite(metadata.count)) parts.push(`Số lượng: ${metadata.count}`);
  return parts.length ? parts.join(" · ") : "Đã ghi nhận thao tác; nội dung chi tiết được bảo vệ.";
}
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

const TargetIdSchema = z.string().trim().max(100);
const DateSchema = z.string().date();

export function parseAuditFilters(params: AuditSearchParams) {
  const page = PageSchema.safeParse(params.page);
  const actor = ActorSchema.safeParse(params.actor);
  const action = ActionSchema.safeParse(params.action);
  const targetId = TargetIdSchema.safeParse(params.target_id);
  const from = DateSchema.safeParse(params.from);
  const to = DateSchema.safeParse(params.to);
  return {
    page: page.success ? page.data : 1,
    actor: actor.success ? actor.data : undefined,
    action: action.success && action.data ? action.data : undefined,
    target_id: targetId.success && targetId.data ? targetId.data : undefined,
    from: from.success ? from.data : undefined,
    to: to.success ? to.data : undefined,
  };
}

export function auditPageHref(filters: ReturnType<typeof parseAuditFilters>, page: number) {
  const query = new URLSearchParams({ page: String(Math.max(1, page)) });
  if (filters.actor) query.set("actor", filters.actor);
  if (filters.action) query.set("action", filters.action);
  if (filters.target_id) query.set("target_id", filters.target_id);
  if (filters.from) query.set("from", filters.from);
  if (filters.to) query.set("to", filters.to);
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
