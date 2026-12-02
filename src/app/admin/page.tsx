import type { Metadata } from "next";
import { RoleHero } from "@/components/brand/RoleHero";
import { DrillAdminPanel } from "@/components/admin/DrillAdminPanel";

export const metadata: Metadata = { title: "Tổng quan diễn tập | Mori" };

export default function AdminPage() {
  return (
    <>
      <RoleHero eyebrow="Không gian quản trị" title="Tổng quan diễn tập" description="Theo dõi chương trình an toàn nội bộ và tiến độ các đợt đã kích hoạt." />
      <p className="rounded-xl border border-primary-100 bg-primary-50 p-4 text-sm text-plum-900">Thông báo chương trình ở cấp tổ chức. Kết quả chỉ phục vụ đào tạo, không dùng kỷ luật hay xếp hạng.</p>
      <DrillAdminPanel view="overview" />
    </>
  );
}
