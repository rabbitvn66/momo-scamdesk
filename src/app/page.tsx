import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { NightScene } from "@/components/brand/NightScene";
import { ClueIllustration } from "@/components/brand/ClueIllustration";
import { getSession } from "@/lib/auth/session";
import { roleHome } from "@/lib/auth/access";
import { SiteChrome } from "@/components/common/SiteChrome";
import seedCases from "../../data/seed/cases.demo.json";

const first = seedCases.find(item => item.id.endsWith("0210"))!;
const second = seedCases.find(item => item.id.endsWith("0211"))!;

export default async function HomePage() {
  const session = await getSession();
  if (session.role !== "anonymous") redirect(roleHome(session.role));
  return (
    <SiteChrome role={session.role}>
      <section className="mori-public-hero mori-dark relative isolate overflow-hidden px-5 py-16 text-white sm:py-24 md:px-8 lg:py-28">
        <NightScene />
        <div className="relative z-10 mx-auto max-w-6xl">
          <div className="mori-hero-reveal max-w-3xl">
            <span className="inline-flex rounded-full border border-primary-100/40 px-3 py-1.5 text-xs font-medium text-primary-50">MoMo Hackathon</span>
            <p className="mt-8 text-sm font-medium text-primary-100">Có những dấu vết chỉ hiện ra khi được đặt cạnh nhau.</p>
            <h1 className="mt-5 max-w-3xl text-balance text-[36px] font-bold leading-[1.2] tracking-tight text-white sm:text-5xl lg:text-[58px]">Lần theo dấu vết, nối các ca lẻ thành một chiến dịch.</h1>
            <p className="mt-6 max-w-xl text-base leading-8 text-primary-50 sm:text-lg">Một cuộc gọi bất thường có thể kết thúc trong vài phút. Nhưng lời kể ấy có thể giúp làm sáng tỏ những điều còn thiếu trong một câu chuyện khác.</p>
            <div className="mt-9 flex flex-wrap gap-3">
              <Link href="#cau-chuyen" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-bold text-primary hover:bg-primary-100">Đọc câu chuyện <ArrowRight aria-hidden="true" className="size-4"/></Link>
              <Link href="/login" className="inline-flex min-h-12 items-center justify-center rounded-full border border-primary-100 px-6 py-3 text-sm font-bold text-white hover:bg-primary-700">Đăng nhập</Link>
            </div>
          </div>
        </div>
      </section>
      <article id="cau-chuyen" aria-labelledby="story-title" className="mx-auto max-w-6xl scroll-mt-8 px-5 py-14 md:px-8 md:py-20">
        <div className="mori-story-reveal max-w-3xl">
          <p className="text-sm font-semibold text-primary">Một câu chuyện giả lập</p>
          <h2 id="story-title" className="mt-3 text-3xl font-bold tracking-tight text-plum-900 sm:text-4xl">Hai cuộc gọi, cùng một lời dặn</h2>
          <p className="mt-5 text-base leading-8 text-ink-600">Hai người không quen nhau. Hai thời điểm khác nhau. Cả hai cùng nghe một cụm từ lạ: “đối chiếu 47”.</p>
        </div>
        <ol className="mori-timeline mt-10 space-y-10">
          <li className="mori-step mori-story-reveal">
            <div className="mori-card grid items-center gap-6 rounded-2xl border border-line bg-surface p-5 sm:p-7 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
              <div><ClueIllustration kind="report"/><p className="mt-4 text-xs font-semibold text-primary">Buổi sáng · lời kể thứ nhất</p></div>
              <div><h3 className="text-xl font-bold text-plum-900">Mỗi báo cáo là một manh mối.</h3><blockquote className="mt-4 border-l-2 border-primary pl-4 text-sm leading-7 text-ink-600">{first.raw_text}</blockquote><p className="mt-4 text-xs text-ink-600">Trích từ hồ sơ giả lập.</p></div>
            </div>
          </li>
          <li className="mori-step mori-story-reveal">
            <div className="mori-card grid items-center gap-6 rounded-2xl border border-line bg-surface p-5 sm:p-7 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
              <div><ClueIllustration kind="compare"/><p className="mt-4 text-xs font-semibold text-primary">Buổi trưa · lời kể thứ hai</p></div>
              <div><h3 className="text-xl font-bold text-plum-900">Một lời dặn xuất hiện lần nữa.</h3><blockquote className="mt-4 border-l-2 border-primary pl-4 text-sm leading-7 text-ink-600">{second.raw_text}</blockquote><p className="mt-4 text-xs text-ink-600">Trích từ hồ sơ giả lập.</p></div>
            </div>
          </li>
          <li className="mori-step mori-story-reveal">
            <div className="mori-card rounded-2xl border border-primary-100 bg-primary-50 p-5 sm:p-7">
              <p className="text-xs font-semibold text-primary">Khi hai lời kể được đặt cạnh nhau</p>
              <h3 className="mt-3 text-2xl font-bold text-plum-900">Manh mối nhỏ, chiến dịch lớn.</h3>
              <p className="mt-4 text-sm leading-7 text-ink-600">Cùng cụm từ hiếm, cùng yêu cầu giữ máy, không hỏi người thân và chuyển tiền vào tài khoản tạm giữ. Những điểm giống nhau tạo nên một nghi vấn đáng để xem xét.</p>
              <p className="mt-3 text-sm leading-7 text-ink-600">Nhưng số tiền và tài khoản khác nhau. Hai lời kể chưa chứng minh có cùng người đứng sau. Mỗi chi tiết vẫn cần được xác nhận.</p>
            </div>
          </li>
          <li className="mori-step mori-story-reveal">
            <div className="mori-card grid items-center gap-6 rounded-2xl border border-line bg-surface p-5 sm:p-7 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
              <div><ClueIllustration kind="review"/></div>
              <div><p className="text-xs font-semibold text-primary">Chương cuối · một quyết định có căn cứ</p><h3 className="mt-3 text-xl font-bold text-plum-900">AI lần dấu, con người quyết định.</h3><p className="mt-4 text-sm leading-7 text-ink-600">Mori giữ lại lời kể và các đoạn trích, đề xuất điểm tương đồng để người xử lý có thể kiểm tra. Chỉ sau khi đối chiếu bằng chứng và cân nhắc khác biệt, nghi vấn mới được xác nhận hoặc bác bỏ.</p></div>
            </div>
          </li>
        </ol>
        <p className="mt-8 max-w-3xl text-xs leading-6 text-ink-600">Câu chuyện dựa trên hai hồ sơ giả lập, không phải sự kiện có thật. Các định danh trong câu chuyện không dùng để giao dịch.</p>
      </article>
      <section className="mori-dark relative isolate overflow-hidden px-5 py-12 text-white md:px-8 md:py-16">
        <NightScene/>
        <div className="relative z-10 mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-6">
          <div className="max-w-xl"><h2 className="text-2xl font-bold tracking-tight sm:text-3xl">Mỗi dấu vết đều đáng được lắng nghe.</h2><p className="mt-3 text-sm leading-7 text-primary-50">Đăng nhập để mở không gian làm việc của bạn.</p></div>
          <Link href="/login" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-bold text-primary hover:bg-primary-100">Đăng nhập <ArrowRight aria-hidden="true" className="size-4"/></Link>
        </div>
      </section>
    </SiteChrome>
  );
}
