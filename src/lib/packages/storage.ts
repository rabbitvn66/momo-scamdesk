import { createHash } from "node:crypto";
import { ACTION_PACKAGE_TEMPLATES } from "./templates";
import { redactPackageText, type IdentifierToMask } from "./input";
import { StoredPackageContentSchema, type StoredPackageContent, type DraftEdit } from "./workflow";
import type { ActionPackageRecipient } from "../ai/schemas/package";

export class PackageWorkflowError extends Error {
  constructor(public readonly code: "invalid_input" | "not_found" | "rate_limited" | "too_large", message: string) { super(message); }
}
function ordered(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(ordered);
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0).map(([key, v]) => [key, ordered(v)]));
  return value;
}
type RevisionFields = { id: string; case_id: string; status: string; recipient: string; content: unknown; missing_fields?: unknown; redactions?: unknown; reviewed_by?: string | null };
export function packageRevision(row: RevisionFields): string {
  return createHash("sha256").update(JSON.stringify(ordered({
    id: row.id, case_id: row.case_id, recipient: row.recipient, status: row.status,
    content: row.content, missing_fields: row.missing_fields ?? null,
    redactions: row.redactions ?? null, reviewed_by: row.reviewed_by ?? null,
  }))).digest("hex");
}
export function serializePackage<T extends RevisionFields>(row: T, identifiers: IdentifierToMask[] = [], currentOutcome?: string | null) {
  const parsed = StoredPackageContentSchema.parse(row.content);
  const content = redactStoredContent(parsed, identifiers);
  const redactList = (value: unknown) => Array.isArray(value) ? value.filter((item): item is string => typeof item === "string").map(item => redactPackageText(item, identifiers)) : null;
  const missing_fields = redactList(row.missing_fields);
  const redactions = redactList(row.redactions);
  const privacy_review_required = JSON.stringify(content) !== JSON.stringify(parsed)
    || JSON.stringify(missing_fields) !== JSON.stringify(row.missing_fields ?? null)
    || JSON.stringify(redactions) !== JSON.stringify(row.redactions ?? null)
    || (missing_fields !== null && JSON.stringify(missing_fields) !== JSON.stringify(content.missing_fields))
    || (redactions !== null && JSON.stringify(redactions) !== JSON.stringify(content.redacted_fields));
  // Never silently export a modified version of a previously approved historical document.
  const outcome_review_required = currentOutcome !== undefined && (row.status === "draft" ? content.case_outcome_at_draft : content.case_outcome_at_review) !== currentOutcome;
  return { ...row, content, missing_fields, redactions, privacy_review_required, outcome_review_required, revision: packageRevision(row) };
}
export const PACKAGE_DISCLAIMER = "Tài liệu minh họa (illustrative), chưa được tổ chức nào xác minh. Không có giá trị pháp lý tự động. Chuyên viên phải đối chiếu hồ sơ và tự chuyển qua kênh chính thức; Mori không tự gửi hay thực thi.";
export const recipientLabel = (recipient: ActionPackageRecipient) => recipient === "legal" ? "Bộ phận pháp chế và tuân thủ" : "Bộ phận quản lý rủi ro";

export function redactStoredContent(content: StoredPackageContent, identifiers: IdentifierToMask[]): StoredPackageContent {
  const redact = (value: string) => redactPackageText(value, identifiers);
  const list = (items: string[]) => items.map(redact);
  return {
    ...content, title: redact(content.title), recipient_label: redact(content.recipient_label),
    executive_summary: redact(content.executive_summary),
    facts_established: list(content.facts_established), evidence_summary: list(content.evidence_summary),
    recommended_actions: list(content.recommended_actions), missing_fields: list(content.missing_fields),
    redacted_fields: list(content.redacted_fields), disclaimer: redact(content.disclaimer),
  };
}
const missingLabels: Record<string, string> = {
  facts_established: "Dữ kiện ghi nhận", evidence_summary: "Tóm tắt bằng chứng",
  recommended_actions: "Đề xuất hành động", redacted_fields: "Thông tin cần che",
};
export function prepareStoredPackageContent(
  raw: StoredPackageContent, recipient: ActionPackageRecipient, identifiers: IdentifierToMask[], edit?: DraftEdit
): StoredPackageContent {
  const original = StoredPackageContentSchema.parse(raw);
  const content = redactStoredContent({
    ...original, ...edit,
    ...(edit ? { edited_by_analyst: true } : {}),
    recipient_label: recipientLabel(recipient), disclaimer: PACKAGE_DISCLAIMER,
    redacted_fields: [...new Set([...original.redacted_fields, "Đã rà soát định danh đã biết và mẫu liên hệ phổ biến; chuyên viên cần kiểm tra phần dữ liệu còn lại."])],
  }, identifiers);
  const missing = content.missing_fields.filter(value => !value.startsWith("Mục bắt buộc còn thiếu: "));
  for (const key of ACTION_PACKAGE_TEMPLATES[recipient].required_fields) {
    const value = content[key as keyof StoredPackageContent];
    if (!Array.isArray(value) || !value.some(item => typeof item === "string" && item.trim())) {
      missing.push("Mục bắt buộc còn thiếu: " + (missingLabels[key] ?? key));
    }
  }
  return { ...content, missing_fields: [...new Set(missing)] };
}

export async function readPackageJson(req: Request, maxBytes = 64 * 1024): Promise<unknown> {
  if (Number(req.headers.get("content-length") ?? 0) > maxBytes) {
    await req.body?.cancel().catch(() => {});
    throw new PackageWorkflowError("too_large", "Nội dung bản nháp quá lớn (tối đa 64 KB).");
  }
  const reader = req.body?.getReader();
  if (!reader) throw new PackageWorkflowError("invalid_input", "Thiếu nội dung cập nhật.");
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel().catch(() => {});
        throw new PackageWorkflowError("too_large", "Nội dung bản nháp quá lớn (tối đa 64 KB).");
      }
      chunks.push(value);
    }
    return JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown;
  } catch (error) {
    if (error instanceof PackageWorkflowError) throw error;
    throw new PackageWorkflowError("invalid_input", "Dữ liệu JSON không hợp lệ.");
  } finally { reader.releaseLock(); }
}
