import { SecurityReportForm } from "@/components/security/SecurityReportForm";
import { getSession } from "@/lib/auth/session";
import { redirect } from "next/navigation";

export default async function SecurityReportPage() {
  const session = await getSession();
  if (session.role !== "analyst") redirect(session.role === "user" ? "/me" : "/login");

  return (
    <div className="mx-auto max-w-3xl px-4 py-6 md:px-6 md:py-10">
      <header className="mb-6 space-y-3">
        <h1 className="text-2xl font-bold tracking-tight text-plum-900 md:text-3xl">
          Ghi nhận sự cố bảo mật nội bộ
        </h1>
        <div className="rounded-2xl border border-primary-100 bg-primary-50 p-4 text-xs leading-5 text-ink-600">
          <p className="font-semibold text-plum-900">Phạm vi và quy tắc:</p>
          <ul className="mt-1.5 space-y-1">
            <li>• Chỉ dành cho Mori bản demo; không thuộc hệ thống MoMo thật.</li>
            <li>• Không thử nghiệm làm gián đoạn dịch vụ (DoS), không truy cập dữ liệu không phải của bạn.</li>
            <li>• Không dùng dữ liệu cá nhân thật; KHÔNG dán mật khẩu, khóa API hay token vào mô tả (hệ thống sẽ từ chối).</li>
            <li>• Chỉ chuyên viên được ghi nhận thủ công; báo cáo được lưu tối đa 30 ngày.</li>
          </ul>
        </div>
      </header>

      <SecurityReportForm />
    </div>
  );
}
