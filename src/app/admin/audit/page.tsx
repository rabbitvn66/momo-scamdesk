import type { Metadata } from "next";
import { RoleHero } from "@/components/brand/RoleHero";
import { DrillAuditPanel } from "@/components/admin/DrillAuditPanel";

export const metadata: Metadata = { title: "Nhật ký diễn tập | Mori" };

export default async function AdminAuditPage({ searchParams }: { searchParams: Promise<{ assignmentId?: string | string[] }> }) {
  const { assignmentId } = await searchParams;
  const id = typeof assignmentId === "string" ? assignmentId : "";
  return (
    <>
      <RoleHero eyebrow="Không gian quản trị" title="Nhật ký diễn tập" description="Truy vết hoạt động kích hoạt, xử lý và hoàn tất. Nội dung chỉ dành cho quản trị viên." />
      <DrillAuditPanel key={id} initialAssignmentId={id} />
    </>
  );
}
