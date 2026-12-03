import type { AdminAssignments } from "@/lib/sim/training-schema";
import { AdminAssignmentSchema, TrainingRevealSchema } from "@/lib/sim/training-schema";
import type { DrillAssignment } from "@/lib/db/queries/drills";

export type AdminAssignment = AdminAssignments["assignments"][number];
export type DrillStatus = AdminAssignment["status"];
export const drillStatusLabels: Record<DrillStatus, string> = {
  pending: "Chờ bắt đầu", in_progress: "Đang thực hiện", completed: "Đã hoàn tất", cancelled: "Đã huỷ",
};
export const drillAuditLabels: Record<string, string> = {
  security_drill_created: "Tạo đợt diễn tập", security_drill_activated: "Kích hoạt đợt diễn tập",
  security_drill_completed: "Hoàn tất đợt diễn tập", security_drill_ended: "Kết thúc đợt diễn tập",
  drill_created: "Kích hoạt đợt", drill_cancelled: "Huỷ đợt", drill_started: "Bắt đầu tình huống",
  drill_choice_recorded: "Ghi nhận lựa chọn", drill_completed: "Lưu kết quả",
  drill_input_flagged: "Ghi chú có dấu hiệu chỉ dẫn ngoài phạm vi",
  drill_rate_limited: "Giới hạn số lượt yêu cầu", drill_feedback_generated: "Tạo phản hồi cuối bài",
  drill_red_generated: "Tạo biến thể tình huống", drill_blue_evaluated: "Phân tích phòng vệ",
  security_drill_evaluated: "Đánh giá tình huống", security_drill_work_claimed: "Tiếp nhận công việc", security_drill_work_completed: "Hoàn tất công việc",
};
export function drillReference(id: string): string { return "DT-" + id.slice(-8).toUpperCase(); }
export function formatDrillTime(value: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Ho_Chi_Minh" }).format(date);
}
export function serializeAdminAssignment(row: DrillAssignment, runStatus: "draft" | "active" | "completed" | "ended" | null = null): AdminAssignment {
  const resultLocked = runStatus === "draft" || runStatus === "active";
  const result = row.status === "completed" && !resultLocked ? TrainingRevealSchema.safeParse(row.result) : null;
  return AdminAssignmentSchema.parse({
    id: row.id, scenario_version: row.scenario_version, status: row.status,
    created_at: row.created_at.toISOString(), started_at: row.started_at?.toISOString() ?? null,
    completed_at: row.completed_at?.toISOString() ?? null,
    result: result?.success ? result.data : null, result_locked: resultLocked, is_synthetic: true,
  });
}
export function filterDrills(items: AdminAssignment[], query: string, status: DrillStatus | "all"): AdminAssignment[] {
  const search = query.trim().toLowerCase();
  return items.filter(item => (status === "all" || item.status === status) &&
    (!search || item.id.toLowerCase().includes(search) || drillReference(item.id).toLowerCase().includes(search)));
}
