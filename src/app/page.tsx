import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { MoriLogo } from "@/components/brand/MoriLogo";
import { NightScene } from "@/components/brand/NightScene";
import { ClueIllustration } from "@/components/brand/ClueIllustration";
import { getSession } from "@/lib/auth/session";
import { SiteChrome } from "@/components/common/SiteChrome";
import seedCases from "../../data/seed/cases.demo.json";

// The example is read from the same synthetic fixture used by db:seed.
const example = seedCases.find((item) => item.id.endsWith("0210"))!;
const related = seedCases.find((item) => item.id.endsWith("0211"))!;
const capabilities = [
  { kind: "report" as const, title: "Mỗi dữ kiện có nguồn", text: "Đọc báo cáo thành hồ sơ có cấu trúc. Mỗi trường đi cùng đoạn trích để người xử lý kiểm tra lại." },
  { kind: "compare" as const, title: "Nhận ra thủ đoạn lặp lại", text: "Đối chiếu cách tiếp cận, lời dẫn và yêu cầu bất thường, kể cả khi số tài khoản đã thay đổi." },
  { kind: "review" as const, title: "Quyết định có người chịu trách nhiệm", text: "Người xử lý xác nhận hoặc bác bỏ liên kết, ghi lý do và lưu dấu vết trong nhật ký." },
];

export default async function HomePage() {
  const session = await getSession();
  return (
    <SiteChrome role={session.role}>
      <section className="mori-public-hero mori-dark relative isolate overflow-hidden px-5 py-14 text-white sm:py-20 md:px-8 lg:py-24">
        <NightScene />
        <div className="relative z-10 mx-auto grid max-w-7xl items-end gap-10 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,.85fr)] lg:gap-16">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-4"><MoriLogo className="text-4xl text-primary-50"/><span className="rounded-full border border-primary-100/40 px-3 py-1 text-xs font-medium text-primary-50">MoMo Hackathon</span></div>
            <h1 className="mt-9 max-w-3xl text-balance text-[34px] font-bold leading-[1.18] tracking-tight text-white sm:text-5xl lg:text-[56px]">Lần theo dấu vết, nối các ca lẻ thành một chiến dịch.</h1>
            <p className="mt-5 max-w-xl text-base leading-7 text-primary-50 sm:text-lg">Đọc báo cáo, đối chiếu thủ đoạn và đưa bằng chứng đến người có trách nhiệm xác nhận.</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/report" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-white px-5 py-3 text-sm font-bold text-primary hover:bg-primary-100">Gửi thử một báo cáo <ArrowRight aria-hidden="true" className="size-4" /></Link>
              <Link href="/login" className="inline-flex min-h-12 items-center justify-center rounded-full border border-primary-100 px-5 py-3 text-sm font-bold text-white hover:bg-primary-700">Đăng nhập</Link>
            </div>
          </div>
          <div className="mori-card min-w-0 rounded-2xl border border-primary-100 bg-surface p-5 text-ink-900 sm:p-6">
            <ClueIllustration kind="compare"/>
            <p className="mt-4 text-xs font-semibold text-primary">Dấu hiệu từ hồ sơ giả lập</p>
            <p className="mt-2 text-2xl font-bold leading-snug text-plum-900">“đối chiếu 47”</p>
            <p className="mt-3 text-sm leading-6 text-ink-600">Hai tài khoản nhận khác nhau. Cùng lời dẫn giữ máy, giấu người nhà và chuyển tiền vào tài khoản tạm giữ.</p>
            <p className="mt-4 inline-flex rounded-full bg-primary-100 px-3 py-2 text-xs font-semibold text-plum-900">Nghi liên quan · chờ xác nhận</p>
          </div>
        </div>
      </section>
      <section aria-labelledby="how-it-works" className="mx-auto max-w-7xl px-5 py-14 md:px-8 md:py-20">
        <div className="max-w-2xl"><p className="text-xs font-semibold tracking-normal text-primary">Theo dấu một báo cáo</p><h2 id="how-it-works" className="mt-3 text-3xl font-bold tracking-tight text-plum-900 sm:text-4xl">Cơ chế hoạt động</h2><p className="mt-4 leading-7 text-ink-600">Một ví dụ xuyên suốt, lấy từ các ca giả lập trong ứng dụng. Mọi kết luận đều có chỗ để kiểm tra và phản biện.</p></div>
        <ol className="mori-timeline mt-10 grid gap-5">
          <li className="mori-step"><div className="mori-card rounded-2xl border border-line bg-surface p-5 sm:p-7">
            <p className="text-xs font-semibold text-primary">01 · Manh mối</p><h3 className="mt-3 text-xl font-bold text-plum-900">Mỗi báo cáo là một manh mối.</h3>
            <blockquote className="mt-5 border-l-2 border-primary pl-4 text-sm leading-7 text-ink-600">{example.raw_text}</blockquote>
            <p className="mt-4 text-xs text-ink-600">Dữ liệu giả lập · Các định danh DEMO không dùng để giao dịch.</p>
          </div></li>
          <li className="mori-step"><div className="mori-card rounded-2xl border border-line bg-surface p-5 sm:p-7">
            <p className="text-xs font-semibold text-primary">02 · AI đọc</p><h3 className="mt-3 text-xl font-bold text-plum-900">Tách dữ kiện, giữ nguyên lời kể</h3>
            <dl className="mt-5 divide-y divide-line text-sm">
              <div className="py-3"><dt className="font-semibold text-plum-900">Dấu hiệu riêng</dt><dd className="mt-1 text-ink-600">Cụm “đối chiếu 47”, gây sức ép giữ bí mật.</dd><dd className="mt-2 rounded-lg bg-bg p-3 leading-6">“Họ gọi đây là «đối chiếu 47», dặn giữ máy, không hỏi người nhà rồi chuyển 2.350.000đ vào tài khoản tạm giữ.”</dd></div>
              <div className="py-3"><dt className="font-semibold text-plum-900">Hành động bị yêu cầu</dt><dd className="mt-1 text-ink-600">Chuyển tiền để được “kiểm tra”.</dd><dd className="mt-2 text-xs text-ink-600">Nguồn: lời người báo cáo; cần đối chiếu trước khi kết luận.</dd></div>
            </dl>
          </div></li>
          <li className="mori-step"><div className="mori-card rounded-2xl border border-line bg-surface p-5 sm:p-7">
            <p className="text-xs font-semibold text-primary">03 · Nối dấu</p><h3 className="mt-3 text-xl font-bold text-plum-900">Manh mối nhỏ, chiến dịch lớn.</h3>
            <p className="mt-4 text-sm text-ink-600">Báo cáo thứ hai: {related.summary}</p>
            <blockquote className="mt-3 rounded-lg bg-bg p-3 text-sm leading-6">“Tin nhắn Zalo ghi «đối chiếu 47»: giữ cuộc gọi, không trao đổi với người nhà, chuyển khoản tạm giữ để kiểm tra.”</blockquote>
            <p className="mt-4 text-sm leading-6"><strong>Lý do đề xuất:</strong> cùng cụm từ hiếm, cùng cách cô lập và yêu cầu chuyển khoản tạm giữ.</p>
            <p className="mt-3 rounded-lg bg-warning-bg p-3 text-sm leading-6 text-warning"><strong>Vì sao có thể không liên quan:</strong> tài khoản và số tiền khác nhau; lời kể chưa chứng minh cùng người đứng sau.</p>
          </div></li>
          <li className="mori-step"><div className="mori-card rounded-2xl border border-primary-100 bg-primary-50 p-5 sm:p-7">
            <p className="text-xs font-semibold text-primary">04 · Người quyết định</p><h3 className="mt-3 text-xl font-bold text-plum-900">AI lần dấu, con người quyết định.</h3>
            <p className="mt-5 text-sm leading-7 text-ink-600">Chuyên viên đọc báo cáo gốc, so bằng chứng của từng trường và cân nhắc khác biệt. Liên kết chỉ được xác nhận sau thao tác duyệt.</p>
            <ul className="mt-5 space-y-3 text-sm text-plum-900"><li className="border-b border-primary-100 pb-3">Xác nhận hoặc từ chối, kèm lý do.</li><li className="border-b border-primary-100 pb-3">Lưu người quyết định và thời điểm trong nhật ký.</li><li>Chỉ báo chỉ được đưa vào tra cứu khi đủ điều kiện.</li></ul>
            <p className="mt-5 text-xs text-ink-600">Đây là minh họa quy trình; không phải quyết định tự động.</p>
          </div></li>
        </ol>
      </section>
      <section aria-labelledby="core-capabilities" className="border-y border-line bg-surface px-5 py-14 md:px-8 md:py-16">
        <div className="mx-auto max-w-7xl"><h2 id="core-capabilities" className="text-2xl font-bold text-plum-900 sm:text-3xl">Điểm tựa cho người xử lý</h2><div className="mt-8 grid gap-8 md:grid-cols-3">{capabilities.map(({ kind, title, text }) => <article key={title} className="mori-card rounded-2xl border border-line bg-surface p-5"><ClueIllustration kind={kind} /><h3 className="mt-4 text-lg font-bold text-plum-900">{title}</h3><p className="mt-3 text-sm leading-7 text-ink-600">{text}</p></article>)}</div></div>
      </section>
      <section aria-labelledby="user-tools" className="mx-auto max-w-7xl px-5 py-14 md:px-8 md:py-20">
        <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]"><div><p className="text-xs font-semibold text-primary">Trước một quyết định chuyển tiền</p><h2 id="user-tools" className="mt-3 text-3xl font-bold text-plum-900">Thêm một bước kiểm tra.</h2><p className="mt-4 text-sm leading-7 text-ink-600">Hai công cụ dùng thử với dữ liệu giả lập. Không có kết quả cảnh báo không đồng nghĩa an toàn.</p></div><div className="grid gap-4 sm:grid-cols-2">
          <Link href="/precheck" className="mori-card group rounded-2xl border border-primary-100 bg-primary-50 p-5"><ClueIllustration kind="check" /><h3 className="mt-5 text-lg font-bold text-plum-900">Mô phỏng chuyển tiền</h3><p className="mt-3 text-sm leading-6 text-ink-600">Thử một tình huống để xem các dấu hiệu cần dừng lại kiểm tra.</p><span className="mt-6 inline-flex min-h-11 items-center text-sm font-semibold text-primary group-hover:underline">Mở công cụ →</span></Link>
          <Link href="/lookup" className="mori-card group rounded-2xl border border-line bg-surface p-5"><ClueIllustration kind="search" /><h3 className="mt-5 text-lg font-bold text-plum-900">Tra cứu định danh</h3><p className="mt-3 text-sm leading-6 text-ink-600">Đối chiếu với những chỉ báo đã được duyệt trong kho giả lập.</p><span className="mt-6 inline-flex min-h-11 items-center text-sm font-semibold text-primary group-hover:underline">Mở tra cứu →</span></Link>
        </div></div>
      </section>
    </SiteChrome>
  );
}
