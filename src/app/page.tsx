import { redirect } from "next/navigation";
import { NightScene } from "@/components/brand/NightScene";
import { ClueIllustration } from "@/components/brand/ClueIllustration";
import { ScrollColorReveal } from "@/components/brand/ScrollColorReveal";
import { getSession } from "@/lib/auth/session";
import { roleHome } from "@/lib/auth/access";
import { SiteChrome } from "@/components/common/SiteChrome";
import seedCases from "../../data/seed/cases.demo.json";

const first = seedCases.find(item => item.id.endsWith("0210"))!;
const second = seedCases.find(item => item.id.endsWith("0211"))!;

// Highlight the shared literal clue while preserving every character of the seed excerpt.
function ClueExcerpt({ text }: { text: string }) {
  return <>{text.split(/(«đối chiếu 47»)/g).map((part, index) =>
    part === "«đối chiếu 47»" ? <mark key={index} className="mori-clue-mark">{part}</mark> : part
  )}</>;
}

export default async function HomePage() {
  const session = await getSession();
  if (session.role !== "anonymous") redirect(roleHome(session.role));
  return (
    <SiteChrome role={session.role}>
      <section className="mori-dark mori-scene-backdrop mori-home-hero px-5 py-16 text-white sm:py-24 md:px-8 lg:py-28">
        <NightScene/>
        <div className="relative z-10 mx-auto max-w-6xl">
          <div className="mori-hero-reveal mori-readable-copy min-w-0 max-w-[42rem]">
            <p className="text-sm font-medium text-primary-100">Có những dấu vết chỉ hiện ra khi được đặt cạnh nhau.</p>
            <h1 className="mt-5 max-w-3xl text-balance text-[32px] font-bold leading-[1.24] tracking-tight text-white sm:text-[42px] lg:text-[48px]">Lần theo dấu vết, nối các ca lẻ thành một chiến dịch.</h1>
            <p className="mt-6 max-w-xl text-base leading-8 text-primary-50 sm:text-lg">Một cuộc gọi bất thường có thể kết thúc trong vài phút. Nhưng lời kể ấy có thể giúp làm sáng tỏ những điều còn thiếu trong một câu chuyện khác.</p>
          </div>
        </div>
      </section>
      <article id="cau-chuyen" aria-labelledby="story-title" className="mori-story-journey mx-auto max-w-6xl scroll-mt-8 px-5 py-14 md:px-8 md:py-20">
        <ScrollColorReveal className="mori-story-reveal max-w-3xl">
          <p className="text-sm font-semibold text-primary">Một câu chuyện giả lập</p>
          <h2 id="story-title" className="mt-3 text-3xl font-bold tracking-tight text-plum-900 sm:text-4xl">Hai cuộc gọi, cùng một lời dặn</h2>
          <p className="mt-5 text-base leading-8 text-ink-600">Hai người không quen nhau nhận hai cuộc gọi ở hai thời điểm khác nhau. Điểm chung là một cụm từ bất thường xuất hiện trong cả hai lời kể.</p>
          <aside className="mt-5 rounded-xl border border-primary-100 bg-primary-50 p-4 text-sm leading-7 text-ink-600" aria-label="Giải thích manh mối">
            <p className="font-semibold text-plum-900">Manh mối: “đối chiếu 47”</p>
            <p className="mt-1">Đây là tên một thủ tục hư cấu trong câu chuyện giả lập, không phải mã hồ sơ của Mori hay quy trình xác minh chính thức. Cụm từ lặp lại giúp chuyên viên tìm điểm tương đồng giữa hai lời kể, nhưng không đủ để kết luận hai hồ sơ có cùng thủ phạm.</p>
          </aside>
        </ScrollColorReveal>
        <ol className="mori-timeline mt-10 space-y-10">
          <ScrollColorReveal as="li" className="mori-step mori-story-reveal">
            <div className="mori-card grid items-center gap-6 rounded-2xl border border-line bg-surface p-5 sm:p-7 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
              <div><ClueIllustration kind="report"/><p className="mt-4 text-xs font-semibold text-primary">Buổi sáng · lời kể thứ nhất</p></div>
              <div><h3 className="text-xl font-bold text-plum-900">Mỗi báo cáo là một manh mối.</h3><blockquote className="mt-4 border-l-2 border-primary pl-4 text-sm leading-7 text-ink-600"><ClueExcerpt text={first.raw_text}/></blockquote><p className="mt-4 text-xs text-ink-600">Trích từ hồ sơ giả lập.</p></div>
            </div>
          </ScrollColorReveal>
          <ScrollColorReveal as="li" className="mori-step mori-story-reveal">
            <div className="mori-card grid items-center gap-6 rounded-2xl border border-line bg-surface p-5 sm:p-7 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
              <div><ClueIllustration kind="compare"/><p className="mt-4 text-xs font-semibold text-primary">Buổi trưa · lời kể thứ hai</p></div>
              <div><h3 className="text-xl font-bold text-plum-900">Một lời dặn xuất hiện lần nữa.</h3><blockquote className="mt-4 border-l-2 border-primary pl-4 text-sm leading-7 text-ink-600"><ClueExcerpt text={second.raw_text}/></blockquote><p className="mt-4 text-xs text-ink-600">Trích từ hồ sơ giả lập.</p></div>
            </div>
          </ScrollColorReveal>
          <ScrollColorReveal as="li" className="mori-step mori-story-reveal">
            <div className="mori-card rounded-2xl border border-primary-100 bg-primary-50 p-5 sm:p-7">
              <p className="text-xs font-semibold text-primary">Khi hai lời kể được đặt cạnh nhau</p>
              <h3 className="mt-3 text-2xl font-bold text-plum-900">Manh mối nhỏ, chiến dịch lớn.</h3>
              <p className="mt-4 text-sm leading-7 text-ink-600">Cả hai người gọi đều viện dẫn <mark className="mori-clue-mark">“đối chiếu 47”</mark>, yêu cầu giữ máy, không hỏi người thân và chuyển tiền vào tài khoản tạm giữ. Cụm từ tự đặt ấy là một dấu hiệu riêng, không phải bằng chứng kết luận. Những điểm giống nhau tạo nên một nghi vấn đáng để xem xét.</p>
              <p className="mt-3 text-sm leading-7 text-ink-600">Nhưng số tiền và tài khoản khác nhau. Hai lời kể chưa chứng minh có cùng người đứng sau. Mỗi chi tiết vẫn cần được xác nhận.</p>
            </div>
          </ScrollColorReveal>
          <ScrollColorReveal as="li" className="mori-step mori-story-reveal">
            <div className="mori-card grid items-center gap-6 rounded-2xl border border-line bg-surface p-5 sm:p-7 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
              <div><ClueIllustration kind="review"/></div>
              <div><p className="text-xs font-semibold text-primary">Chương cuối · một quyết định có căn cứ</p><h3 className="mt-3 text-xl font-bold text-plum-900">AI lần dấu, con người quyết định.</h3><p className="mt-4 text-sm leading-7 text-ink-600">Mori giữ lại lời kể và các đoạn trích, đề xuất điểm tương đồng để người xử lý có thể kiểm tra. Chỉ sau khi đối chiếu bằng chứng và cân nhắc khác biệt, nghi vấn mới được xác nhận hoặc bác bỏ.</p></div>
            </div>
          </ScrollColorReveal>
        </ol>
        <ScrollColorReveal as="p" className="mt-8 max-w-3xl text-xs leading-6 text-ink-600">Câu chuyện dựa trên hai hồ sơ giả lập, không phải sự kiện có thật. Các định danh trong câu chuyện không dùng để giao dịch.</ScrollColorReveal>
      </article>
      <ScrollColorReveal as="section" className="mori-dark mori-home-closing px-5 py-12 text-white md:px-8 md:py-16">
        <div className="mx-auto flex min-h-24 max-w-6xl items-center">
          <div className="max-w-xl"><h2 className="text-2xl font-bold tracking-tight sm:text-3xl">Mỗi dấu vết đều đáng được lắng nghe.</h2><p className="mt-3 text-sm leading-7 text-primary-50">Khi đã sẵn sàng, chọn Đăng nhập trên thanh đầu trang để mở không gian làm việc của bạn.</p></div>
        </div>
      </ScrollColorReveal>
    </SiteChrome>
  );
}
