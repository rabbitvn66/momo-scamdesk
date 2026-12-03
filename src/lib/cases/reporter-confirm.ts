import type { EntityType } from "@/lib/db/schema";
import { ConfirmationError, planAnalystConfirmation } from "./analyst-confirm";

export type ReporterConfirmInput = {
  action: "reporter_confirm";
  entities: { id: string; value: string }[];
  new_entities: { type: EntityType; value: string; bank?: string | null }[];
  amount_vnd?: number | null;
  transaction_time?: string | null;
};

type Parent = {
  status: string;
  amount_vnd: number | null;
  transaction_time: Date | null;
  field_state: unknown;
};
type Existing = Parameters<typeof planAnalystConfirmation>[1];

/** Shared by route preflight and transaction. No writes until the whole plan is valid. */
export function planReporterConfirmation(input: ReporterConfirmInput, parent: Parent, existing: Existing) {
  if (parent.status !== "needs_confirmation" && parent.status !== "degraded") {
    throw new ConfirmationError("Hồ sơ không còn ở trạng thái cần xác nhận. Vui lòng tải lại.");
  }
  if (input.new_entities.length && parent.status !== "degraded" && existing.length) {
    throw new ConfirmationError("Chỉ được thêm định danh thủ công khi ca cần bổ sung hoặc chưa có định danh nào.");
  }
  const plan = planAnalystConfirmation({
    action: "analyst_confirm", entities: input.entities, manual_entities: input.new_entities,
    amount_vnd: input.amount_vnd,
  }, existing, parent.amount_vnd);
  const transactionTime = input.transaction_time === undefined ? parent.transaction_time
    : input.transaction_time === null ? null : new Date(input.transaction_time);
  if (transactionTime !== null && !Number.isFinite(transactionTime.getTime())) throw new ConfirmationError("Thời gian giao dịch không hợp lệ.");
  const changedFields = [...new Set([
    ...existing.filter(entity => plan.updates.has(entity.id)).map(entity => entity.type),
    ...plan.inserts.map(entity => entity.type),
  ])];
  const fieldState = { ...((parent.field_state as Record<string, string> | null) ?? {}) };
  for (const key of changedFields) fieldState[key] = "reporter_confirmed";
  if (input.amount_vnd !== undefined) fieldState.amount_vnd = "reporter_confirmed";
  if (input.transaction_time !== undefined) fieldState.transaction_time = "reporter_confirmed";
  return {
    ...plan, transactionTime, changedFields, fieldState,
    inserts: plan.inserts.map((row, index) => ({ ...row, bank: input.new_entities[index]?.bank ?? null })),
  };
}
