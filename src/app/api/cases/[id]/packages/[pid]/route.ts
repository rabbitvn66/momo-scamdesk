import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSession } from "@/lib/auth/session";
import { getCaseById } from "@/lib/db/queries/cases";
import { getPackageById, updatePackageStatus } from "@/lib/db/queries/packages";
import { createErrorResponse } from "@/lib/http/errors";
import { audit } from "@/lib/audit";
import type { PackageStatus } from "@/lib/db/schema";

export const runtime = "nodejs";

const UpdatePackageStatusSchema = z.object({
  status: z.enum(["reviewed", "exported"], {
    message: "Trạng thái cập nhật phải là 'reviewed' hoặc 'exported'",
  }),
});

/**
 * @file route.ts (/api/cases/[id]/packages/[pid])
 * @description
 * - GET: Xem chi tiết gói đề nghị hành động (kiểm tra package.case_id = id trong URL).
 * - PATCH: Chuyển trạng thái gói đề nghị hành động (draft -> reviewed -> exported).
 *   Thứ tự nghiêm ngặt, không cho phép đi lùi hoặc nhảy cóc (vd draft -> exported).
 *   'exported' CHỈ đánh dấu trạng thái và cho phép tải nội dung - TUYỆT ĐỐI không có chức năng gửi ra ngoài.
 */

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; pid: string }> }
) {
  const session = await getSession();
  if (session.role !== "analyst") {
    return createErrorResponse("unauthorized", "Yêu cầu quyền truy cập của Analyst");
  }

  const { id, pid } = await params;

  // Kiểm tra case tồn tại
  const caseRow = await getCaseById(id);
  if (!caseRow) {
    return createErrorResponse("not_found", "Không tìm thấy ca yêu cầu");
  }

  // Kiểm tra package tồn tại và thuộc về ca
  const pkg = await getPackageById(pid);
  if (!pkg || pkg.case_id !== id) {
    return createErrorResponse("not_found", "Không tìm thấy gói đề nghị hành động yêu cầu");
  }

  return NextResponse.json({ package: pkg });
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; pid: string }> }
) {
  const session = await getSession();
  if (session.role !== "analyst") {
    return createErrorResponse("unauthorized", "Yêu cầu quyền truy cập của Analyst");
  }

  const { id, pid } = await params;

  // Kiểm tra ca tồn tại
  const caseRow = await getCaseById(id);
  if (!caseRow) {
    return createErrorResponse("not_found", "Không tìm thấy ca yêu cầu");
  }

  // Kiểm tra package tồn tại và thuộc về ca (kiểm tra package.case_id = id trong URL)
  const pkg = await getPackageById(pid);
  if (!pkg || pkg.case_id !== id) {
    return createErrorResponse("not_found", "Không tìm thấy gói đề nghị hành động yêu cầu");
  }

  let bodyUnknown: unknown;
  try {
    bodyUnknown = await req.json();
  } catch {
    return createErrorResponse("invalid_input", "Dữ liệu JSON không hợp lệ");
  }

  const parseResult = UpdatePackageStatusSchema.safeParse(bodyUnknown);
  if (!parseResult.success) {
    const firstIssue = parseResult.error.issues[0]?.message || "Trạng thái không hợp lệ";
    return createErrorResponse("invalid_input", firstIssue);
  }

  const targetStatus = parseResult.data.status as PackageStatus;
  const currentStatus = pkg.status as PackageStatus;

  // Kiểm tra thứ tự chuyển trạng thái: draft -> reviewed -> exported (chỉ tiến 1 bước)
  const allowedTransitions: Record<PackageStatus, PackageStatus[]> = {
    draft: ["reviewed"],
    reviewed: ["exported"],
    exported: [],
  };

  const allowed = allowedTransitions[currentStatus] || [];
  if (!allowed.includes(targetStatus)) {
    return createErrorResponse(
      "invalid_input",
      `Không thể chuyển trạng thái từ '${currentStatus}' sang '${targetStatus}'. Thứ tự hợp lệ: draft -> reviewed -> exported.`
    );
  }

  const userId = session.userId || "analyst";
  const reviewedBy = targetStatus === "reviewed" ? userId : pkg.reviewed_by ?? undefined;

  await updatePackageStatus(pid, {
    status: targetStatus,
    reviewed_by: reviewedBy,
  });

  // Ghi nhật ký kiểm toán tương ứng với hành động
  const auditAction = targetStatus === "reviewed" ? "review_package" : "export_package";
  await audit({
    actor: "analyst",
    action: auditAction,
    targetType: "owner_action_package",
    targetId: pid,
    detail: {
      case_id: id,
      package_id: pid,
      previous_status: currentStatus,
      new_status: targetStatus,
      reviewed_by: reviewedBy,
    },
  });

  return NextResponse.json({
    success: true,
    package_id: pid,
    status: targetStatus,
    reviewed_by: reviewedBy,
  });
}
