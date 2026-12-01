import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth/session";
import { SystemPanel } from "@/components/analyst/SystemPanel";

export default async function SystemPage() {
  if ((await getSession()).role !== "analyst") redirect("/analyst/login");
  return <div className="mx-auto max-w-4xl space-y-5 px-4 py-8">
    <Link href="/analyst" className="text-primary underline">Quay lại hàng đợi</Link>
    <h1 className="text-2xl font-bold text-plum-900">Hệ thống</h1>
    <p>Chẩn đoán cấu hình và cơ sở dữ liệu. Không hiển thị giá trị bí mật và không gọi AI.</p>
    <SystemPanel />
  </div>;
}
