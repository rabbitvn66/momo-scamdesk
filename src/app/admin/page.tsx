import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "next/link";
import { getSession } from "@/lib/auth/session";
import { LogoutButton } from "@/components/common/LogoutButton";
import { SyntheticBanner } from "@/components/common/SyntheticBanner";
import { DrillAdminPanel } from "@/components/admin/DrillAdminPanel";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Quản trị diễn tập | ScamDesk" };

export default async function AdminPage() {
  const session = await getSession();
  if (session.role !== "admin") redirect("/login");
  return <>
    <SyntheticBanner />
    <header className="border-b border-line bg-surface">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-4">
        <Link href="/" className="text-lg font-bold text-primary">ScamDesk</Link>
        <LogoutButton redirectTo="/login" />
      </div>
    </header>
    <main id="main-content" className="mx-auto w-full max-w-5xl flex-1 space-y-6 px-4 py-8 md:px-6">
      <div>
        <p className="text-sm font-semibold text-primary">Quản trị chương trình</p>
        <h1 className="mt-2 text-3xl font-bold text-plum-900">Diễn tập an toàn nội bộ</h1>
        <p className="mt-3 max-w-3xl text-ink-600">Kích hoạt tình huống hỗ trợ CNTT trong hộp thư của nhân viên. Thông báo chương trình được cung cấp trước ở cấp tổ chức; nội dung cụ thể chỉ được giải thích khi kết thúc.</p>
      </div>
      <p className="rounded-xl border border-primary-100 bg-primary-50 p-4 text-plum-900">Kết quả chỉ phục vụ đào tạo, không dùng kỷ luật hay xếp hạng.</p>
      <DrillAdminPanel />
    </main>
  </>;
}
