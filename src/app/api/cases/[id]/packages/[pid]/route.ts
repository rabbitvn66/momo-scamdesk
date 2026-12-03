import { BODY_LIMITS } from "@/lib/http/body";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/auth/session";
import { getPackageById, mutatePackage } from "@/lib/db/queries/packages";
import { getCaseById } from "@/lib/db/queries/cases";
import { getEntitiesByCaseId } from "@/lib/db/queries/entities";
import { createErrorResponse } from "@/lib/http/errors";
import { PackageMutationSchema } from "@/lib/packages/workflow";
import { PackageWorkflowError, serializePackage, readPackageJson } from "@/lib/packages/storage";

export const runtime = "nodejs";
const Ids = z.object({ id: z.string().uuid(), pid: z.string().uuid() });
type Context = { params: Promise<{ id: string; pid: string }> };

export async function GET(_req: NextRequest, { params }: Context) {
  const session = await getSession();
  if (session.role !== "analyst") return createErrorResponse("unauthorized", "Yêu cầu quyền chuyên viên.");
  const ids = Ids.safeParse(await params);
  if (!ids.success) return createErrorResponse("not_found", "Không tìm thấy đề nghị.");
  const { id, pid } = ids.data;
  try {
    const pkg = await getPackageById(pid);
    if (!pkg || pkg.case_id !== id) return createErrorResponse("not_found", "Không tìm thấy đề nghị trong hồ sơ này.");
    const [identifiers, parent] = await Promise.all([getEntitiesByCaseId(id), getCaseById(id)]);
    if (!parent) return createErrorResponse("not_found", "Không tìm thấy hồ sơ.");
    return NextResponse.json({ package: serializePackage(pkg, identifiers, parent.outcome) }, { headers: { "Cache-Control": "private, no-store" } });
  } catch { return createErrorResponse("db_unavailable", "Không thể tải đề nghị."); }
}

export async function PATCH(req: NextRequest, { params }: Context) {
  const session = await getSession();
  if (session.role !== "analyst") return createErrorResponse("unauthorized", "Yêu cầu quyền chuyên viên.");
  const ids = Ids.safeParse(await params);
  if (!ids.success) return createErrorResponse("not_found", "Không tìm thấy đề nghị.");
  const { id, pid } = ids.data;
  try {
    const pkg = await getPackageById(pid);
    if (!pkg || pkg.case_id !== id) return createErrorResponse("not_found", "Không tìm thấy đề nghị trong hồ sơ này.");
    const parsed = PackageMutationSchema.safeParse(await readPackageJson(req, BODY_LIMITS.contentEdit));
    if (!parsed.success) return createErrorResponse("invalid_input", "Nội dung hoặc phiên bản đề nghị không hợp lệ. Vui lòng kiểm tra và tải lại nếu cần.");
    const saved = await mutatePackage(id, pid, parsed.data, session.userId || "analyst");
    return NextResponse.json({ success: true, package_id: saved.id, status: saved.status, reviewed_by: saved.reviewed_by, package: serializePackage(saved) }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    if (error instanceof PackageWorkflowError) return createErrorResponse(error.code, error.message);
    return createErrorResponse("db_unavailable", "Không thể xác nhận đã lưu đề nghị và nhật ký. Vui lòng tải lại danh sách.");
  }
}
