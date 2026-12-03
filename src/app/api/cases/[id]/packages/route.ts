import { BODY_LIMITS } from "@/lib/http/body";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/auth/session";
import { getCaseById } from "@/lib/db/queries/cases";
import { getEntitiesByCaseId } from "@/lib/db/queries/entities";
import { getEvidenceByCaseId } from "@/lib/db/queries/evidence";
import { getLinksForCase } from "@/lib/db/queries/links";
import { getPackagesByCaseId, countPackagesByCaseAndRecipient, insertPackage } from "@/lib/db/queries/packages";
import { buildPackageInput, type IdentifierToMask } from "@/lib/packages/input";
import { draftActionPackage } from "@/lib/ai/package";
import { ACTION_PACKAGE_TEMPLATES } from "@/lib/packages/templates";
import { createErrorResponse } from "@/lib/http/errors";
import { PackageWorkflowError, serializePackage, readPackageJson } from "@/lib/packages/storage";
import { canCreatePackage, MAX_PACKAGES_PER_RECIPIENT } from "@/lib/packages/workflow";
import { PACKAGE_RECIPIENTS } from "@/lib/db/schema";

export const runtime = "nodejs";
export const maxDuration = 60;
const CreatePackageSchema = z.object({ recipient: z.enum(PACKAGE_RECIPIENTS) }).strict();
type Context = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Context) {
  const session = await getSession();
  if (session.role !== "analyst") return createErrorResponse("unauthorized", "Yêu cầu quyền chuyên viên.");
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) return createErrorResponse("not_found", "Không tìm thấy hồ sơ.");
  try {
    const parent = await getCaseById(id);
    if (!parent) return createErrorResponse("not_found", "Không tìm thấy hồ sơ.");
    const [packages, identifiers] = await Promise.all([getPackagesByCaseId(id), getEntitiesByCaseId(id)]);
    return NextResponse.json({ packages: packages.map(row => serializePackage(row, identifiers, parent.outcome)) }, { headers: { "Cache-Control": "private, no-store" } });
  } catch { return createErrorResponse("db_unavailable", "Không thể tải danh sách đề nghị."); }
}

export async function POST(req: NextRequest, { params }: Context) {
  const session = await getSession();
  if (session.role !== "analyst") return createErrorResponse("unauthorized", "Yêu cầu quyền chuyên viên.");
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) return createErrorResponse("not_found", "Không tìm thấy hồ sơ.");
  try {
    const caseRow = await getCaseById(id);
    if (!caseRow) return createErrorResponse("not_found", "Không tìm thấy hồ sơ.");
    if (!canCreatePackage(caseRow.status)) return createErrorResponse("invalid_input", "Hồ sơ chưa được xác nhận. Chỉ soạn đề nghị khi hồ sơ sẵn sàng, đang điều tra hoặc đã đóng.");
    const parsed = CreatePackageSchema.safeParse(await readPackageJson(req, BODY_LIMITS.statusUpdate));
    if (!parsed.success) return createErrorResponse("invalid_input", "Người nhận không hợp lệ.");
    const { recipient } = parsed.data;
    if (await countPackagesByCaseAndRecipient(id, recipient) >= MAX_PACKAGES_PER_RECIPIENT) {
      return createErrorResponse("rate_limited", "Đã đạt giới hạn tối đa 3 bản nháp (đã đủ số bản nháp cho người nhận này).");
    }
    const [entitiesList, evidenceList, linksList] = await Promise.all([
      getEntitiesByCaseId(id), getEvidenceByCaseId(id), getLinksForCase(id, true),
    ]);
    const builtInput = buildPackageInput({ recipient, caseRow, entities: entitiesList, evidence: evidenceList, links: linksList });
    const identifiersToMask: IdentifierToMask[] = entitiesList.map(e => ({ value_normalized: e.value_normalized, value_masked: e.value_masked, type: e.type }));
    const template = ACTION_PACKAGE_TEMPLATES[recipient];
    const draftContent = await draftActionPackage(builtInput, identifiersToMask);
    const saved = await insertPackage({
      case_id: id, recipient, template_id: template.id, content: draftContent,
      created_by: session.userId || "analyst",
    }, caseRow.updated_at);
    return NextResponse.json({ success: true, ...serializePackage(saved, identifiersToMask) }, { status: 201, headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof PackageWorkflowError) return createErrorResponse(error.code, error.message);
    return createErrorResponse("db_unavailable", "Không thể lưu bản nháp và nhật ký. Vui lòng tải lại danh sách.");
  }
}
