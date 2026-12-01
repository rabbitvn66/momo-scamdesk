import Link from "next/link";
import { ShieldCheck, Users } from "lucide-react";
import { SyntheticBanner } from "@/components/common/SyntheticBanner";
import { primaryButton, secondaryButton } from "@/components/ui/button-styles";

const staffValues = [
  "Nối các báo cáo rời rạc thành chiến dịch có bằng chứng.",
  "Chỉ đưa chỉ báo vào danh sách tra cứu khi đủ điều kiện và có lý do.",
  "Phát hiện tín hiệu tấn công vào chính hệ thống để staff xử lý.",
];

const steps = [
  "1. Người dùng gửi báo cáo hoặc kiểm tra giao dịch mô phỏng.",
  "2. AI trích xuất hồ sơ thủ đoạn và giải thích (AI đề xuất).",
  "3. Staff đối soát chiến dịch, duyệt chỉ báo và xử lý cảnh báo bảo mật (con người quyết định).",
  "4. Chỉ báo đủ điều kiện quay lại hỗ trợ cảnh báo sớm ở Precheck & Tra cứu.",
];

export default function HomePage() {
  return (
    <>
      <SyntheticBanner />
      <main id="main-content" className="flex-1">
        <section className="border-b border-primary-100 bg-primary-50 px-4 py-10 text-center md:py-16">
          <div className="mx-auto max-w-5xl">
            <p className="inline-flex items-center rounded-full bg-surface px-3 py-1 text-xs font-semibold text-primary shadow-sm">
              AI đề xuất, con người quyết định
            </p>
            <h1 className="mt-3 text-balance text-[28px] font-bold leading-tight tracking-tight text-plum-900 md:text-5xl">
              Trung Tâm Vận Hành Chống Lừa Đảo &amp; An Ninh Mạng
            </h1>
            <p className="mx-auto mt-3 max-w-3xl text-[15px] leading-6 text-ink-600 md:mt-4 md:text-base">
              ScamDesk hỗ trợ đội Risk, CSKH và Security tiếp nhận báo cáo, liên kết chiến dịch
              thủ đoạn, kiểm duyệt chỉ báo và theo dõi tín hiệu tấn công hệ thống.
            </p>

            <ul className="mx-auto mt-6 grid max-w-4xl gap-2 text-left text-sm text-plum-900 md:grid-cols-3">
              {staffValues.map((val) => (
                <li
                  key={val}
                  className="rounded-xl border border-primary-100 bg-surface p-3.5 shadow-sm"
                >
                  {val}
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="mx-auto max-w-5xl px-4 py-8 md:px-6 md:py-10">
          <div className="grid gap-5 md:grid-cols-5">
            <div className="rounded-2xl border-2 border-primary bg-surface p-6 shadow-md md:col-span-3">
              <div className="flex items-center gap-2 text-primary">
                <ShieldCheck aria-hidden="true" className="size-6" />
                <h2 className="text-xl font-bold text-plum-900">Dành cho nhân viên</h2>
              </div>
              <p className="mt-2 text-sm text-ink-600">
                Truy cập Trung tâm vận hành, hàng đợi ca lừa đảo, hàng đợi bảo mật hệ thống, nhật
                ký audit và chế độ luyện tập.
              </p>
              <div className="mt-5 flex flex-wrap gap-3">
                <Link href="/analyst/login" className={primaryButton}>
                  Đăng nhập nhân viên
                </Link>
                <Link href="/practice" className={secondaryButton}>
                  Luyện tập
                </Link>
              </div>
            </div>

            <div className="rounded-2xl border border-line bg-surface p-6 shadow-sm md:col-span-2">
              <div className="flex items-center gap-2 text-ink-900">
                <Users aria-hidden="true" className="size-5" />
                <h2 className="text-lg font-bold text-plum-900">Dành cho người dùng</h2>
              </div>
              <p className="mt-2 text-sm text-ink-600">
                Gửi báo cáo lừa đảo, kiểm tra mô phỏng trước khi chuyển tiền hoặc tra cứu chỉ báo.
              </p>
              <div className="mt-5 flex flex-col gap-2">
                <Link href="/login" className={secondaryButton}>
                  Đăng nhập người dùng
                </Link>
                <div className="flex flex-wrap gap-3 pt-1 text-xs font-medium text-primary">
                  <Link href="/report" className="underline underline-offset-2">
                    Dùng thử không cần đăng nhập (/report)
                  </Link>
                  <Link href="/precheck" className="underline underline-offset-2">
                    Kiểm tra mô phỏng (/precheck)
                  </Link>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-8 rounded-2xl border border-line bg-surface p-5 md:p-6">
            <h2 className="text-base font-bold text-plum-900">Cách hoạt động</h2>
            <ol className="mt-3 grid gap-2 text-sm text-ink-600 md:grid-cols-2">
              {steps.map((s) => (
                <li key={s} className="rounded-lg bg-bg p-3">
                  {s}
                </li>
              ))}
            </ol>
            <p className="mt-3 text-xs text-ink-600">
              Lưu ý: Dữ liệu demo là 100% synthetic và tính năng Precheck là mô phỏng.
            </p>
          </div>
        </section>
      </main>
    </>
  );
}
