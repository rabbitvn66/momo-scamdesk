import type { Metadata } from "next";
import { RoleHero } from "@/components/brand/RoleHero";
import { DrillAdminPanel } from "@/components/admin/DrillAdminPanel";

export const metadata: Metadata = { title: "Quản lý diễn tập | Mori" };

export default function AdminPage() {
  return (
    <>
      <RoleHero eyebrow="Không gian quản trị" title="Quản lý diễn tập" description="Kích hoạt tình huống hỗ trợ CNTT sau khi thông báo chương trình cho nhân viên. Chỉ hủy được đợt chưa bắt đầu." />
      
      <DrillAdminPanel view="drills" />
    </>
  );
}
