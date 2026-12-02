import type { Metadata } from "next";
import { RoleHero } from "@/components/brand/RoleHero";
import { DrillAdminPanel } from "@/components/admin/DrillAdminPanel";

export const metadata: Metadata = { title: "Nhật ký diễn tập | Mori" };

export default function AdminPage() {
  return (
    <>
      <RoleHero eyebrow="Không gian quản trị" title="Nhật ký diễn tập" description="Truy vết hoạt động kích hoạt, xử lý và hoàn tất. Nội dung chỉ dành cho quản trị viên." />
      
      <DrillAdminPanel view="audit" />
    </>
  );
}
