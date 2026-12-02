import { getSession } from "@/lib/auth/session";
import { roleHome } from "@/lib/auth/access";
import { redirect } from "next/navigation";
import Link from "next/link";
import { listSecurityAlerts } from "@/lib/db/queries/securityAlerts";
import { SecurityAlertsClient } from "@/components/analyst/SecurityAlertsClient";
import { secondaryButton } from "@/components/ui/button-styles";

export const dynamic = "force-dynamic";

export default async function AnalystSecurityPage() {
  const session = await getSession();
  if (session.role !== "analyst") redirect(roleHome(session.role));
  const res = await listSecurityAlerts();

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 md:px-6 md:py-8">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-plum-900">
              Hàng đợi bảo mật hệ thống
            </h1>
            <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-900">
              Luật minh họa (illustrative)
            </span>
          </div>
          <p className="mt-1 text-sm text-ink-600">
            Theo dõi các dấu hiệu bất thường nhằm vào ScamDesk demo. Luật minh họa, chưa đánh giá
            độ chính xác; hệ thống không tự chặn hay khóa tài khoản.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link href="/analyst/security/reports" className={secondaryButton}>
            Báo cáo sự cố
          </Link>
          <Link href="/analyst" className={secondaryButton}>
            Quay lại hàng đợi ca
          </Link>
        </div>
      </header>

      <SecurityAlertsClient initialItems={res.items} dbReady={res.ok} />
    </div>
  );
}
