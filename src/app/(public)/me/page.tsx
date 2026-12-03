import { getSession } from "@/lib/auth/session";
import { roleHome } from "@/lib/auth/access";
import { redirect } from "next/navigation";
import Link from "next/link";
import { DEMO_USER_PROFILE } from "@/lib/user/demo-profile";
import { RoleHero } from "@/components/brand/RoleHero";
import { ClueIllustration } from "@/components/brand/ClueIllustration";
import { displayLabel } from "@/lib/analyst/labels";

const actions = [
  { href: "/report", kind: "report" as const, title: "Gửi báo cáo", description: "Ghi lại nội dung đáng ngờ và giữ bằng chứng." },
  { href: "/precheck", kind: "check" as const, title: "Kiểm tra trước khi chuyển", description: "Thử đối chiếu dấu hiệu với giao dịch giả lập." },
  { href: "/lookup", kind: "search" as const, title: "Tra cứu", description: "Xem chỉ báo đã được chuyên viên duyệt." },
];

export default async function UserMePage() {
  const session = await getSession();
  if (session.role !== "user") redirect(roleHome(session.role));
  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-5 md:px-6 md:py-8">
    <RoleHero eyebrow="Không gian của bạn" title={`Xin chào, ${DEMO_USER_PROFILE.display_name}`} description="Chia sẻ manh mối, dành thêm một bước kiểm tra trước khi chuyển tiền và tra cứu dấu hiệu nghi vấn."/>
    <div className="grid gap-4 lg:grid-cols-3">
      {actions.map(({href,kind,title,description}) => <Link href={href} key={href} className="mori-card min-w-0 rounded-2xl border border-line bg-surface p-5">
        <ClueIllustration kind={kind}/><h2 className="mt-5 text-lg font-bold text-plum-900">{title}</h2><p className="mt-2 text-sm leading-6 text-ink-600">{description}</p><span className="mt-3 inline-flex min-h-11 items-center font-semibold text-primary">Mở công cụ →</span>
      </Link>)}
    </div>
    <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
      <h2 className="text-base font-bold text-plum-900">Gửi đúng loại báo cáo</h2>
      <p className="mt-2 text-sm text-ink-600">
        Giao dịch đáng ngờ và dấu hiệu lừa đảo được chuyển đến bàn điều tra.
        Nếu phát hiện lỗi bảo mật hoặc sự cố của chính Mori demo, hãy dùng cổng báo cáo sự cố
        để nhóm an ninh hệ thống tiếp nhận.
      </p>
      <Link href="/security-report" className="mt-3 inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4">
        Gửi báo cáo sự cố bảo mật
      </Link>
    </section>
    <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
      <h2 className="text-xl font-bold text-plum-900">Mori hỗ trợ bạn thế nào</h2>
      <ol className="mori-timeline mt-5 space-y-4">
        {[["Ghi lại manh mối", "Giữ nguyên lời kể và bằng chứng trong báo cáo."],["Kiểm tra dấu hiệu", "Đọc dữ kiện và so sánh với thông tin đã có."],["Cân nhắc trước khi quyết định", "Chuyên viên xác nhận kết quả; bạn có thêm thông tin để tự cân nhắc."]].map(([title,text])=><li key={title} className="mori-step pt-3"><h3 className="font-semibold text-plum-900">{title}</h3><p className="mt-1 text-sm text-ink-600">{text}</p></li>)}
      </ol>
      <Link href="/alerts" className="mt-4 inline-flex min-h-11 items-center font-semibold text-primary underline underline-offset-4">Xem cảnh báo mới nhất</Link>
    </section>
      <section className="rounded-2xl border border-line bg-surface p-5 shadow-sm">
        <h2 className="text-base font-bold text-plum-900">Hồ sơ giao dịch mô phỏng</h2>
        <p className="mt-2 text-sm text-ink-600">Dữ liệu minh họa cố định, không lưu vào cơ sở dữ liệu.</p>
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
              {displayLabel(DEMO_USER_PROFILE.preferred_channel)}
            </dd>
          </div>
        </dl>

        <h3 className="mt-4 text-xs font-semibold  text-ink-600">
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
