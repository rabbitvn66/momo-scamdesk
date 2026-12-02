import type { Metadata } from "next";
import { RoleHero } from "@/components/brand/RoleHero";
import { DrillAdminPanel } from "@/components/admin/DrillAdminPanel";

export const metadata: Metadata = { title: "Kết quả diễn tập | Mori" };

export default function AdminPage() {
  return (
    <>
      <RoleHero eyebrow="Không gian quản trị" title="Kết quả diễn tập" description="Xem kết quả và phản hồi từng đợt đã hoàn tất. Không xếp hạng nhân viên." />
      
      <DrillAdminPanel view="results" />
    </>
  );
}
