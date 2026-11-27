import { db } from "../client";
import { ownerActionPackages } from "../schema";
import type { PackageRecipient, PackageStatus } from "../schema";
import { eq, desc, and, sql } from "drizzle-orm";

/**
 * @file packages.ts
 * @description Truy vấn và thao tác các bản nháp gói đề nghị hành động (owner_action_packages).
 */

export interface InsertPackageParams {
  case_id: string;
  recipient: PackageRecipient;
  template_id: string;
  template_label?: string;
  content: unknown;
  missing_fields?: unknown;
  redactions?: unknown;
  status?: PackageStatus;
  created_by: string;
}

export interface UpdatePackageStatusParams {
  status: PackageStatus;
  reviewed_by?: string;
}

/**
 * Lấy danh sách các bản nháp theo ca (sắp xếp mới nhất trước)
 */
export async function getPackagesByCaseId(caseId: string) {
  return await db
    .select()
    .from(ownerActionPackages)
    .where(eq(ownerActionPackages.case_id, caseId))
    .orderBy(desc(ownerActionPackages.created_at));
}

/**
 * Lấy chi tiết một package theo id
 */
export async function getPackageById(packageId: string) {
  const result = await db
    .select()
    .from(ownerActionPackages)
    .where(eq(ownerActionPackages.id, packageId))
    .limit(1);
  return result[0] ?? null;
}

/**
 * Đếm số lượng package đã tạo cho một ca và người nhận cụ thể (để áp giới hạn <= 3)
 */
export async function countPackagesByCaseAndRecipient(
  caseId: string,
  recipient: PackageRecipient
): Promise<number> {
  const result = await db
    .select({ count: sql<number>`count(*)`.mapWith(Number) })
    .from(ownerActionPackages)
    .where(
      and(
        eq(ownerActionPackages.case_id, caseId),
        eq(ownerActionPackages.recipient, recipient)
      )
    );
  return result[0]?.count ?? 0;
}

/**
 * Chèn một bản nháp package mới vào DB
 */
export async function insertPackage(params: InsertPackageParams): Promise<string> {
  const result = await db
    .insert(ownerActionPackages)
    .values({
      case_id: params.case_id,
      recipient: params.recipient,
      template_id: params.template_id,
      template_label: params.template_label ?? "illustrative",
      content: params.content,
      missing_fields: params.missing_fields,
      redactions: params.redactions,
      status: params.status ?? "draft",
      created_by: params.created_by,
    })
    .returning({ id: ownerActionPackages.id });
  return result[0].id;
}

/**
 * Cập nhật trạng thái của package (draft -> reviewed -> exported)
 */
export async function updatePackageStatus(
  packageId: string,
  params: UpdatePackageStatusParams
): Promise<void> {
  const updateValues: Partial<typeof ownerActionPackages.$inferInsert> = {
    status: params.status,
  };
  if (params.reviewed_by !== undefined) {
    updateValues.reviewed_by = params.reviewed_by;
  }

  await db
    .update(ownerActionPackages)
    .set(updateValues)
    .where(eq(ownerActionPackages.id, packageId));
}
