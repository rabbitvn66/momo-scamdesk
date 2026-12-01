import Link from "next/link";
import { ClipboardCheck, FileText, ScanText } from "lucide-react";
import { colorTransition, controlFocus, primaryButton, secondaryButton } from "@/components/ui/button-styles";

const workflow = [
  {
    title: "Báo cáo",
    Icon: FileText,
    description: (
      <>
        <Link
          href="/report"
          className={`rounded-sm font-medium text-primary underline underline-offset-2 hover:text-primary-700 ${colorTransition} ${controlFocus}`}
        >
          Gửi báo cáo lừa đảo
        </Link>{" "}
        bằng văn bản hoặc ảnh.
      </>
    ),
  },
  {
    title: "AI đọc",
    Icon: ScanText,
    description: "AI trích xuất thông tin để bạn xem lại và xác nhận.",
  },
  {
    title: "Đối soát",
    Icon: ClipboardCheck,
    description: "Analyst đối chiếu các vụ việc và duyệt đề nghị xử lý.",
  },
];

export default function HomePage() {
  return (
    <>
      <section className="border-b border-primary-100 bg-primary-50 px-4 py-9 text-center md:py-16">
        <div className="mx-auto max-w-5xl">
          <h1 className="text-balance text-[28px] font-bold leading-tight tracking-tight text-plum-900 md:text-5xl">
            AI Workspace Phòng Chống Lừa Đảo Số
          </h1>
          <p className="mx-auto mt-3 max-w-3xl text-[15px] leading-6 text-ink-600 md:mt-4 md:text-base">
            ScamDesk giúp đội Risk và CSKH tiếp nhận, đối soát và xử lý báo cáo lừa đảo.
          </p>
          <div className="mt-6 flex flex-col justify-center gap-2 sm:flex-row sm:gap-3">
            <Link href="/report" className={primaryButton}>
              Gửi báo cáo
            </Link>
            <Link href="/analyst" className={secondaryButton}>
              Analyst Workspace
            </Link>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-5xl px-4 py-6 md:px-6 md:py-10">
        <ol className="grid gap-3 md:grid-cols-3 md:gap-4">
          {workflow.map(({ title, Icon, description }) => (
            <li
              key={title}
              className="flex items-start gap-3 rounded-2xl border border-line bg-surface p-4 shadow-sm md:flex-col md:p-6"
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary">
                <Icon aria-hidden="true" className="size-5" />
              </span>
              <div>
                <h2 className="text-lg font-semibold leading-6 text-plum-900">{title}</h2>
                <p className="mt-1 text-sm leading-5 text-ink-600">{description}</p>
              </div>
            </li>
          ))}
        </ol>
        <div className="mt-3 flex justify-center gap-4 md:mt-4">
          <Link
            href="/precheck"
            className={`inline-flex min-h-11 items-center rounded-lg px-2 text-sm font-medium text-ink-600 underline underline-offset-4 hover:text-primary ${colorTransition} ${controlFocus}`}
          >
            Mô phỏng chuyển tiền
          </Link>
          <Link
            href="/alerts"
            className={`inline-flex min-h-11 items-center rounded-lg px-2 text-sm font-medium text-ink-600 underline underline-offset-4 hover:text-primary ${colorTransition} ${controlFocus}`}
          >
            Cảnh báo lừa đảo
          </Link>
          <Link
            href="/practice"
            className={`inline-flex min-h-11 items-center rounded-lg px-2 text-sm font-medium text-ink-600 underline underline-offset-4 hover:text-primary ${colorTransition} ${controlFocus}`}
          >
            Thử luyện tập
          </Link>
        </div>
      </div>
    </>
  );
}
