import type { Metadata } from "next";
import { redirect } from "next/navigation";
import Link from "next/link";
import { ShieldCheck } from "lucide-react";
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
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3">
        <Link href="/admin" className="inline-flex min-h-11 items-center gap-2 rounded-lg text-lg font-bold text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"><ShieldCheck aria-hidden="true" className="size-5" />ScamDesk</Link>
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-primary-50 px-3 py-2 text-xs font-bold text-plum-900">Quản trị viên</span>
          <LogoutButton redirectTo="/login" className="inline-flex min-h-11 items-center rounded-full border border-line px-3 text-sm font-semibold text-ink-600 hover:border-primary hover:text-primary" />
        </div>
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
