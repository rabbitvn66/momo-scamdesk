import { getSession } from "@/lib/auth/session";
import { roleHome } from "@/lib/auth/access";
import { redirect } from "next/navigation";
import Link from "next/link";
import { DEMO_USER_PROFILE } from "@/lib/user/demo-profile";
import { primaryButton, secondaryButton } from "@/components/ui/button-styles";

export default async function UserMePage() {
  const session = await getSession();
  if (session.role !== "user") redirect(roleHome(session.role));
  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-6 md:px-6 md:py-10">
      <header className="rounded-2xl border border-primary-100 bg-primary-50 p-5 md:p-6">
        <span className="inline-block rounded-full bg-surface px-2.5 py-0.5 text-xs font-semibold text-primary">
          Tài khoản và hồ sơ mô phỏng (cố định)
        </span>
        <h1 className="mt-2 text-2xl font-bold text-plum-900">
          Xin chào, {DEMO_USER_PROFILE.display_name}
        </h1>
        <p className="mt-1 text-sm text-ink-600">
          Hồ sơ giao dịch mô phỏng dưới đây là dữ liệu synthetic cố định, không lưu vào cơ sở dữ
          liệu.
        </p>
      </header>

      <div className="grid gap-5 md:grid-cols-2">
        <section className="rounded-2xl border border-line bg-surface p-5 shadow-sm">
          <h2 className="text-base font-bold text-plum-900">Kiểm tra trước khi chuyển</h2>
          <p className="mt-1.5 text-sm text-ink-600">
            Dùng hồ sơ mô phỏng để điền nhanh mức giao dịch thông thường và danh sách người nhận
            quen.
          </p>
          <div className="mt-4">
            <Link href="/precheck" className={primaryButton}>
              Mở Precheck mô phỏng
            </Link>
          </div>
        </section>

        <section className="rounded-2xl border border-line bg-surface p-5 shadow-sm">
          <h2 className="text-base font-bold text-plum-900">Cảnh báo mới nhất</h2>
          <p className="mt-1.5 text-sm text-ink-600">
            Xem tổng hợp các thủ đoạn lừa đảo phổ biến và khuyến cáo an toàn.
          </p>
          <div className="mt-4">
            <Link href="/alerts" className={secondaryButton}>
              Xem cảnh báo lừa đảo
            </Link>
          </div>
        </section>
      </div>

      <section className="rounded-2xl border border-line bg-surface p-5 shadow-sm">
        <h2 className="text-base font-bold text-plum-900">Hồ sơ giao dịch mô phỏng</h2>
        <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
          <div className="rounded-xl bg-bg p-3">
            <dt className="text-xs text-ink-600">Mức chuyển tiền thông thường</dt>
            <dd className="mt-0.5 font-semibold text-ink-900">
              {new Intl.NumberFormat("vi-VN").format(DEMO_USER_PROFILE.typical_amount_vnd)} VND
            </dd>
          </div>
          <div className="rounded-xl bg-bg p-3">
            <dt className="text-xs text-ink-600">Kênh hay dùng</dt>
            <dd className="mt-0.5 font-semibold text-ink-900">
              {DEMO_USER_PROFILE.preferred_channel}
            </dd>
          </div>
        </dl>

        <h3 className="mt-4 text-xs font-semibold uppercase tracking-wide text-ink-600">
          Người nhận quen (dạng che)
        </h3>
        <ul className="mt-2 divide-y divide-line text-sm">
          {DEMO_USER_PROFILE.trusted_recipients.map((r) => (
            <li key={r.id} className="flex items-center justify-between py-2">
              <span className="text-ink-900">{r.label}</span>
              <span className="font-mono text-xs text-ink-600">{r.value_masked}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
