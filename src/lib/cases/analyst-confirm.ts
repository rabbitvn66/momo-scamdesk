import { z } from "zod";
import { ENTITY_TYPES } from "@/lib/db/schema";
import { normalizeEntityValue, maskIdentifier } from "@/lib/matching/normalize";

export const AnalystConfirmSchema = z.object({
  action: z.literal("analyst_confirm"),
  amount_vnd: z.number().int().nonnegative().max(10_000_000_000).nullable().optional(),
  entities: z.array(z.object({ id: z.string().uuid(), value: z.string().trim().min(1).max(2048) })).max(20).default([]),
  manual_entities: z.array(z.object({ type: z.enum(ENTITY_TYPES), value: z.string().trim().min(1).max(2048) })).max(5).default([]),
}).strict();
export type AnalystConfirmInput = z.infer<typeof AnalystConfirmSchema>;
type EntityType = (typeof ENTITY_TYPES)[number];
type Existing = { id: string; type: EntityType; value_normalized: string; needs_confirmation: boolean | null; confirmed_by: string | null };
export class ConfirmationError extends Error {}
export function planAnalystConfirmation(input: AnalystConfirmInput, existing: Existing[], oldAmount: number | null) {
  const updates = new Map<string, { value_normalized: string; value_masked: string }>();
  const keys = new Set<string>();
  const normalize = (type: EntityType, value: string) => {
    const result = normalizeEntityValue(type, value);
    if (!result.isValid) throw new ConfirmationError("Định danh không đúng định dạng.");
    return result.normalized;
  };
  for (const entity of input.entities) {
    const current = existing.find(e => e.id === entity.id);
    if (!current || updates.has(entity.id)) throw new ConfirmationError("Định danh không thuộc hồ sơ hoặc bị lặp.");
    const value = normalize(current.type, entity.value);
    updates.set(entity.id, { value_normalized: value, value_masked: maskIdentifier(value) });
  }
  for (const entity of existing) {
    const updated = updates.get(entity.id);
    if (!updated && (entity.needs_confirmation || !entity.confirmed_by)) throw new ConfirmationError("Hãy kiểm tra và xác nhận từng định danh còn thiếu.");
    const value = normalize(entity.type, updated?.value_normalized ?? entity.value_normalized);
    const key = entity.type + ":" + value;
    if (keys.has(key)) throw new ConfirmationError("Định danh bị trùng.");
    keys.add(key);
  }
  const inserts = input.manual_entities.map(entity => {
    const value = normalize(entity.type, entity.value);
    const key = entity.type + ":" + value;
    if (keys.has(key)) throw new ConfirmationError("Định danh bị trùng.");
    keys.add(key);
    return { type: entity.type, value_normalized: value, value_masked: maskIdentifier(value) };
  });
  const amount = input.amount_vnd === undefined ? oldAmount : input.amount_vnd;
  if (amount !== null && (!Number.isSafeInteger(amount) || amount < 0 || amount > 10_000_000_000)) throw new ConfirmationError("Số tiền không hợp lệ.");
  if (!keys.size && amount === null) throw new ConfirmationError("Cần ít nhất một định danh hợp lệ hoặc số tiền.");
  return { updates, inserts, amount };
}
