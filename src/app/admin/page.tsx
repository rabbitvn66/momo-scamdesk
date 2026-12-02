import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { WorkspaceShell } from "@/components/common/WorkspaceShell";
import { DrillAdminPanel } from "@/components/admin/DrillAdminPanel";
import { RoleHero } from "@/components/brand/RoleHero";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Quản trị diễn tập | Mori" };

export default async function AdminPage() {
  const session = await getSession();
  if (session.role !== "admin") redirect("/login");
  return <WorkspaceShell role="admin" items={[{href:"/admin",label:"Diễn tập"}]}>
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-5 md:px-6 md:py-8">
      <RoleHero eyebrow="Không gian quản trị" title="Diễn tập an toàn nội bộ" description="Kích hoạt tình huống trong hộp thư công việc, theo dõi tiến độ và xem kết quả sau khi hoàn tất."/>
      <p className="rounded-xl border border-primary-100 bg-primary-50 p-4 text-sm text-plum-900">Thông báo chương trình ở cấp tổ chức. Kết quả chỉ phục vụ đào tạo, không dùng kỷ luật hay xếp hạng.</p>
      <DrillAdminPanel />
    </div>
  </WorkspaceShell>;
}
