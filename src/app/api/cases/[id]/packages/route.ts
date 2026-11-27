import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/auth/session";
import { getCaseById } from "@/lib/db/queries/cases";
import { getEntitiesByCaseId } from "@/lib/db/queries/entities";
import { getEvidenceByCaseId } from "@/lib/db/queries/evidence";
import { getLinksForCase } from "@/lib/db/queries/links";
import {
  getPackagesByCaseId,
  countPackagesByCaseAndRecipient,
  insertPackage,
} from "@/lib/db/queries/packages";
import { buildPackageInput, IdentifierToMask } from "@/lib/packages/input";
import { draftActionPackage } from "@/lib/ai/package";
import { ACTION_PACKAGE_TEMPLATES } from "@/lib/packages/templates";
import { createErrorResponse } from "@/lib/http/errors";
import { audit } from "@/lib/audit";
import { PACKAGE_RECIPIENTS } from "@/lib/db/schema";
import type { PackageRecipient } from "@/lib/db/schema";

export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_PACKAGES_PER_RECIPIENT = 3;

const UNCONFIRMED_CASE_STATUSES = ["processing", "degraded", "needs_confirmation"];

const CreatePackageSchema = z.object({
  recipient: z.enum(PACKAGE_RECIPIENTS, {
    message: "Người nhận phải là risk_lead hoặc legal",
  }),
});

/**
 * @file route.ts (/api/cases/[id]/packages)
 * @description
 * - GET: Analyst xem danh sách các gói đề nghị hành động của ca.
 * - POST: Analyst tạo bản nháp gói đề nghị hành động (tối đa 3 bản nháp/người nhận).
 *   Từ chối khi ca chưa được xác nhận (status ∈ processing|degraded|needs_confirmation).
 *   Nhãn illustrative, KHÔNG tự động gửi ra ngoài.
 */

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getSession();
  if (session.role !== "analyst") {
    return createErrorResponse("unauthorized", "Yêu cầu quyền truy cập của Analyst");
  }

  const { id } = await params;
  const caseRow = await getCaseById(id);
  if (!caseRow) {
    return createErrorResponse("not_found", "Không tìm thấy ca yêu cầu");
  }

  const packages = await getPackagesByCaseId(id);
  return NextResponse.json({ packages });
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getSession();
  if (session.role !== "analyst") {
    return createErrorResponse("unauthorized", "Yêu cầu quyền truy cập của Analyst");
  }

  const { id } = await params;
  const caseRow = await getCaseById(id);
  if (!caseRow) {
    return createErrorResponse("not_found", "Không tìm thấy ca yêu cầu");
  }

  // 1. Kiểm tra trạng thái ca: từ chối khi ca chưa được xác nhận
  if (UNCONFIRMED_CASE_STATUSES.includes(caseRow.status)) {
    return createErrorResponse(
      "invalid_input",
      `Hồ sơ ca chưa được xác nhận (trạng thái hiện tại: '${caseRow.status}'). Chỉ có thể tạo gói đề nghị hành động cho ca đã sẵn sàng hoặc đang xử lý.`
    );
  }

  let bodyUnknown: unknown;
  try {
    bodyUnknown = await req.json();
  } catch {
    return createErrorResponse("invalid_input", "Dữ liệu JSON không hợp lệ");
  }

  const parseResult = CreatePackageSchema.safeParse(bodyUnknown);
  if (!parseResult.success) {
    const firstIssue = parseResult.error.issues[0]?.message || "Người nhận không hợp lệ";
    return createErrorResponse("invalid_input", firstIssue);
  }

  const { recipient } = parseResult.data as { recipient: PackageRecipient };

  // 2. Kiểm tra giới hạn: tối đa 3 bản nháp / ca / người nhận để tiết kiệm quota
  const existingCount = await countPackagesByCaseAndRecipient(id, recipient);
  if (existingCount >= MAX_PACKAGES_PER_RECIPIENT) {
    return createErrorResponse(
      "rate_limited",
      `Đã đạt giới hạn tối đa ${MAX_PACKAGES_PER_RECIPIENT} bản nháp cho người nhận này trong ca (đã đủ số bản nháp cho người nhận này).`
    );
  }

  // 3. Thu thập dữ liệu liên quan để chuẩn bị input gửi LLM
  const entitiesList = await getEntitiesByCaseId(id);
  const evidenceList = await getEvidenceByCaseId(id);
  const linksList = await getLinksForCase(id, true);

  const builtInput = buildPackageInput({
    recipient,
    caseRow,
    entities: entitiesList,
    evidence: evidenceList,
    links: linksList,
  });

  const identifiersToMask: IdentifierToMask[] = entitiesList
    .filter((e) => e.value_normalized && e.value_masked)
    .map((e) => ({
      value_normalized: e.value_normalized as string,
      value_masked: e.value_masked,
      type: e.type,
    }));

  // 4. Soạn thảo bản nháp qua adapter (hoặc fallback nếu degraded), quét che định danh đầu ra
  const template = ACTION_PACKAGE_TEMPLATES[recipient];
  const draftContent = await draftActionPackage(builtInput, identifiersToMask);

  // 5. Lưu bản nháp vào DB
  const userId = session.userId || "analyst";
  const newPackageId = await insertPackage({
    case_id: id,
    recipient,
    template_id: template.id,
    template_label: "illustrative",
    content: draftContent,
    missing_fields: draftContent.missing_fields,
    redactions: draftContent.redacted_fields,
    status: "draft",
    created_by: userId,
  });

  // 6. Ghi nhật ký kiểm toán (không ghi nội dung thô)
  await audit({
    actor: "analyst",
    action: "create_package",
    targetType: "owner_action_package",
    targetId: newPackageId,
    detail: {
      case_id: id,
      package_id: newPackageId,
      recipient,
      template_id: template.id,
      missing_count: draftContent.missing_fields.length,
    },
  });

  return NextResponse.json(
    {
      success: true,
      id: newPackageId,
      case_id: id,
      recipient,
      template_id: template.id,
      template_label: "illustrative",
      status: "draft",
      content: draftContent,
    },
    { status: 201 }
  );
}
