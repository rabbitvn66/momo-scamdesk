import { AlertTriangle, CheckCircle2, ShieldAlert, XCircle } from "lucide-react";
import { ALERT_GUIDANCE } from "@/lib/alerts/guidance";
import type { SlugCount } from "@/lib/alerts/aggregate";
import { getPublicAlertsAggregate } from "@/lib/db/queries/alerts";

export const revalidate = 60;

const SLUG_LABELS: Record<string, string> = {
  // attack_vector
  call: "Cuộc gọi",
  sms: "Tin nhắn SMS",
  social_chat: "Ứng dụng nhắn tin / Mạng xã hội",
  email: "Email",
  web: "Trang web",
  in_person: "Gặp trực tiếp",
  // payment_channel
  bank_transfer: "Chuyển khoản ngân hàng",
  ewallet: "Ví điện tử",
  qr_payment: "Quét mã QR",
  cryptocurrency: "Tiền mã hóa",
  telecom_scratch_card: "Thẻ cào điện thoại",
  game_card: "Thẻ game",
  pawn_or_loan: "Cầm đồ / Vay tiền",
  // impersonated_role
  police_officer: "Công an",
  investigator: "Điều tra viên",
  prosecutor: "Kiểm sát viên",
  court_official: "Cán bộ tòa án",
  traffic_police: "Cảnh sát giao thông",
  ministry_official: "Cán bộ cơ quan nhà nước",
  recruiter: "Người tuyển dụng",
  customer_support: "Chăm sóc khách hàng",
  financial_expert: "Chuyên gia tài chính",
  investment_broker: "Môi giới đầu tư",
  e_commerce_staff: "Nhân viên thương mại điện tử",
  buyer: "Người mua hàng",
  shipper: "Người giao hàng",
  merchant: "Người bán hàng",
  bank_staff: "Nhân viên ngân hàng",
  telecom_agent: "Nhân viên viễn thông",
  tech_support: "Hỗ trợ kỹ thuật",
  tax_officer: "Cán bộ thuế",
  // requested_action
  transfer_money: "Chuyển tiền",
  pay_deposit: "Đặt cọc",
  pay_fee: "Đóng phí",
  top_up_vip: "Nạp tiền nâng cấp",
  advance_payment: "Ứng trước tiền",
  share_otp: "Cung cấp mã OTP",
  provide_credentials: "Cung cấp mật khẩu / thông tin đăng nhập",
  verify_biometrics: "Xác thực sinh trắc học",
  install_app: "Cài đặt ứng dụng",
  access_link: "Truy cập đường dẫn",
  scan_qr: "Quét mã QR",
  open_file: "Mở tệp đính kèm",
  keep_secret: "Giữ bí mật",
  screen_share: "Chia sẻ màn hình",
  other: "Khác",
};

function formatSlugLabel(slug: string): string {
  return SLUG_LABELS[slug] ?? "Khác";
}

function formatDateTime(iso: string | null): string {
  if (!iso) return "Chưa có dữ liệu";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Chưa có dữ liệu";
  return new Intl.DateTimeFormat("vi-VN", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(date);
}

function DistributionList({
  label,
  items,
}: {
  label: string;
  items: readonly SlugCount[];
}) {
  return (
    <div>
      <dt className="text-xs font-semibold uppercase tracking-wide text-ink-600">
        {label}
      </dt>
      <dd className="mt-1">
        {items.length === 0 ? (
          <span className="text-xs text-ink-600">Chưa có dữ liệu</span>
        ) : (
          <ul className="flex flex-wrap gap-1.5">
            {items.map((item) => (
              <li
                key={item.slug}
                className="inline-flex items-center gap-1 rounded-full border border-line bg-bg px-2.5 py-0.5 text-xs text-ink-900"
              >
                <span>{formatSlugLabel(item.slug)}</span>
                <span className="font-semibold text-primary">{item.count}</span>
              </li>
            ))}
          </ul>
        )}
      </dd>
    </div>
  );
}

export default async function AlertsPage() {
  const result = await getPublicAlertsAggregate();
  const data = result.ok ? result.data : null;

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 md:px-6 md:py-10">
      <header className="rounded-2xl border border-primary-100 bg-primary-50 p-5 md:p-6">
        <div className="flex items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-surface text-primary shadow-sm">
            <ShieldAlert aria-hidden="true" className="size-5" />
          </span>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-plum-900 md:text-3xl">
              Cảnh báo thủ đoạn lừa đảo
            </h1>
            <p className="mt-1.5 text-sm leading-6 text-ink-600">
              Tổng hợp các thủ đoạn phổ biến, dấu hiệu nhận biết và khuyến cáo an toàn. Trang chỉ
              hiển thị số liệu tổng hợp, không công khai thông tin cá nhân hay định danh vụ việc.
            </p>
          </div>
        </div>

        <ul className="mt-4 grid gap-2 rounded-xl border border-primary-100 bg-surface p-3.5 text-xs leading-5 text-ink-600 md:grid-cols-3">
          <li>• Dữ liệu trong bản demo là synthetic.</li>
          <li>
            • Số liệu chỉ đếm các ca được chuyên viên xác nhận trong hệ thống, không phản ánh quy
            mô lừa đảo thực tế.
          </li>
          <li>• Chưa thấy cảnh báo không đồng nghĩa an toàn.</li>
        </ul>
      </header>

      <section className="mt-6 grid gap-5">
        {ALERT_GUIDANCE.map((item) => {
          const stats = data ? data.families[item.family] : null;

          return (
            <article
              key={item.family}
              className="rounded-2xl border border-line bg-surface p-5 shadow-sm md:p-6"
            >
              <div className="border-b border-line pb-4">
                <h2 className="text-xl font-bold text-plum-900">{item.title}</h2>
                <p className="mt-1.5 text-sm leading-6 text-ink-600">{item.shortDescription}</p>
              </div>

              <div className="mt-4 grid gap-5 md:grid-cols-3">
                <div>
                  <h3 className="flex items-center gap-1.5 text-sm font-semibold text-plum-900">
                    <AlertTriangle aria-hidden="true" className="size-4 text-amber-600" />
                    Dấu hiệu nhận biết
                  </h3>
                  <ul className="mt-2 space-y-1.5 text-sm leading-5 text-ink-600">
                    {item.signs.map((sign) => (
                      <li key={sign} className="flex gap-2">
                        <span aria-hidden="true" className="text-primary">
                          •
                        </span>
                        <span>{sign}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div>
                  <h3 className="flex items-center gap-1.5 text-sm font-semibold text-plum-900">
                    <CheckCircle2 aria-hidden="true" className="size-4 text-emerald-600" />
                    Nên làm
                  </h3>
                  <ul className="mt-2 space-y-1.5 text-sm leading-5 text-ink-600">
                    {item.dos.map((doItem) => (
                      <li key={doItem} className="flex gap-2">
                        <span aria-hidden="true" className="text-emerald-600">
                          •
                        </span>
                        <span>{doItem}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div>
                  <h3 className="flex items-center gap-1.5 text-sm font-semibold text-plum-900">
                    <XCircle aria-hidden="true" className="size-4 text-rose-600" />
                    Không nên làm
                  </h3>
                  <ul className="mt-2 space-y-1.5 text-sm leading-5 text-ink-600">
                    {item.donts.map((dontItem) => (
                      <li key={dontItem} className="flex gap-2">
                        <span aria-hidden="true" className="text-rose-600">
                          •
                        </span>
                        <span>{dontItem}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="mt-5 rounded-xl border border-line bg-bg p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
                  <span className="text-sm font-semibold text-plum-900">
                    Số liệu tổng hợp trong hệ thống
                  </span>
                  {!result.ok || !stats ? (
                    <span className="text-xs font-medium text-ink-600">
                      Tạm thời không khả dụng
                    </span>
                  ) : stats.confirmedCount === 0 ? (
                    <span className="text-xs font-medium text-ink-600">Chưa có dữ liệu</span>
                  ) : (
                    <div className="flex flex-wrap items-center gap-3 text-xs text-ink-600">
                      <span>
                        Số ca đã xác nhận:{" "}
                        <strong className="text-sm font-bold text-primary">
                          {stats.confirmedCount}
                        </strong>
                      </span>
                      <span>Cập nhật gần nhất: {formatDateTime(stats.latestUpdatedAt)}</span>
                    </div>
                  )}
                </div>

                {result.ok && stats && stats.confirmedCount > 0 && (
                  <dl className="mt-3 grid gap-3 sm:grid-cols-2">
                    <DistributionList
                      label="Kênh tiếp cận"
                      items={stats.distributions.attack_vector}
                    />
                    <DistributionList
                      label="Kênh thanh toán"
                      items={stats.distributions.payment_channel}
                    />
                    <DistributionList
                      label="Vai giả danh"
                      items={stats.distributions.impersonated_role}
                    />
                    <DistributionList
                      label="Hành động bị yêu cầu"
                      items={stats.distributions.requested_action}
                    />
                  </dl>
                )}
              </div>
            </article>
          );
        })}
      </section>
    </div>
  );
}
