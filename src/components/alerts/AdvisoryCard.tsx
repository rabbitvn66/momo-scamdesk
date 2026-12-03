import { AdvisoryCover } from "./AdvisoryCover";
import type { AdvisoryContent } from "@/lib/advisories/content";
import { ADVISORY_LEVERS, type AdvisoryLeverSlug } from "@/lib/advisories/levers";
import { isVerifiedNewsSource } from "@/lib/advisories/editorial";

export interface AdvisoryCardItem {
  title: string;
  category: string;
  origin: string;
  content: AdvisoryContent;
  evidence?: { total?: number; window_days?: number } | null;
  sources?: Array<{ name: string; url: string; published_at?: string }> | null;
  published_at: string | null;
}

function formatHHmm(iso: string | null): string {
  if (!iso) return "--:--";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "--:--";
  return new Intl.DateTimeFormat("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(d);
}

export function AdvisoryCard({ item, expanded = false }: { item: AdvisoryCardItem; expanded?: boolean }) {
  const c = item.content;
  const totalCases = Number(item.evidence?.total ?? 0);

  return (
    <article className="rounded-2xl border border-line bg-surface p-5 shadow-sm md:p-6 space-y-4">
      <AdvisoryCover image={c.image} />
      <header className="border-b border-line pb-3">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="rounded-full bg-primary-50 px-2.5 py-0.5 font-semibold text-primary">
            {item.category === "cyber" ? "An ninh mạng" : "Lừa đảo"}
          </span>
          {c.is_composite && (
            <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-amber-900">
              Tình huống tổng hợp từ các ca trong hệ thống, không phải lời kể của một người cụ thể
            </span>
          )}
        </div>
        <dl className="mt-3 grid gap-x-4 gap-y-1 rounded-xl bg-bg p-3 text-xs text-ink-600 sm:grid-cols-2">
          <div><dt className="font-semibold">Loại bản tin</dt><dd>{item.origin === "news" ? "Giáo dục từ báo chí đã đối chiếu" : item.origin === "system_cases" ? "Tổng hợp từ hồ sơ mô phỏng" : item.origin === "system_security" ? "Tổng hợp tín hiệu an ninh" : "Cảnh báo do chuyên viên biên soạn"}</dd></div>
          {item.origin === "news" && <div><dt className="font-semibold">Nguồn báo chí</dt><dd>{item.sources?.map(source => source.name).join(", ") || "Chưa có nguồn"}</dd></div>}
          {item.origin === "news" && <div><dt className="font-semibold">Ngày bài báo</dt><dd>{item.sources?.[0]?.published_at ?? "Chưa rõ"}</dd></div>}
          <div><dt className="font-semibold">Mori xuất bản</dt><dd>{item.published_at && !Number.isNaN(Date.parse(item.published_at)) ? new Intl.DateTimeFormat("vi-VN", {day:"2-digit",month:"2-digit",year:"numeric",timeZone:"Asia/Ho_Chi_Minh"}).format(new Date(item.published_at)) : "Chưa xuất bản"}</dd></div>
        </dl>
        <h2 className="mt-2 text-lg font-bold text-plum-900">{item.title}</h2>
        <p className="mt-1.5 text-sm font-medium text-ink-900">{c.hook}</p>
        {!expanded && <p className="mt-2 line-clamp-3 text-sm leading-6 text-ink-600">{c.story}</p>}
      </header>

      <details open={expanded} className="group">
        <summary className="cursor-pointer rounded-lg bg-primary-50 px-3 py-2 text-sm font-semibold text-primary focus-visible:outline focus-visible:outline-2">
          Đọc đầy đủ nội dung, dấu hiệu và cách phòng tránh
        </summary>
        <div className="mt-4 space-y-4">
      <div>
        <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-600">
          {item.origin === "news" ? "Nội dung nguồn tham khảo" : "Tình huống tổng hợp"}
        </h3>
        <p className="mt-1 text-sm leading-6 text-ink-900">{c.story}</p>
      </div>

      <div>
        <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-600">
          Họ đang đánh vào
        </h3>
        <p className="mt-1 text-sm leading-6 text-ink-900">{c.how_they_manipulate}</p>
        <ul className="mt-2 grid gap-2 sm:grid-cols-2">
          {c.levers.map((slug) => {
            const meta = ADVISORY_LEVERS[slug as AdvisoryLeverSlug];
            if (!meta) return null;
            return (
              <li key={slug} className="rounded-xl border border-line bg-bg p-3 text-xs">
                <div className="font-semibold text-plum-900">{meta.label_vi}</div>
                <div className="mt-0.5 text-ink-600">{meta.feeling_vi}</div>
                <div className="mt-1 font-medium text-primary">{meta.remember_vi}</div>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-600">
            Dấu hiệu nhận ra
          </h3>
          <ul className="mt-1.5 space-y-1 text-sm text-ink-900">
            {c.warning_signs.map((sign) => (
              <li key={sign} className="flex gap-2">
                <span className="text-primary">•</span>
                <span>{sign}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="space-y-3">
          <div className="rounded-xl border border-primary-100 bg-primary-50 p-3">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-primary">
              Khoảnh khắc nên dừng lại
            </h3>
            <p className="mt-1 text-sm font-medium text-plum-900">{c.stop_moment}</p>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-600">
              Câu bạn có thể nói
            </h3>
            <ul className="mt-1 space-y-1 text-sm italic text-ink-900">
              {c.safe_script.map((line) => (
                <li key={line}>&ldquo;{line}&rdquo;</li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-line bg-bg p-3.5 text-sm">
        <p className="font-medium text-plum-900">Nếu lỡ rồi:</p>
        <p className="mt-0.5 text-ink-900">{c.if_happened}</p>
        <p className="mt-1.5 text-xs text-ink-600">{c.reassurance}</p>
      </div>

      <footer className="border-t border-line pt-2.5 text-xs text-ink-600">
        {item.origin === "system_cases" && totalCases >= 3 && (
          <span>
            Dựa trên {totalCases} hồ sơ trong cửa sổ {item.evidence?.window_days ?? 7} ngày tại thời điểm tổng hợp (không phải số đếm trực tiếp hiện tại) · xuất bản lúc {formatHHmm(item.published_at)}
          </span>
        )}
        {item.origin === "news" && Array.isArray(item.sources) && item.sources.length > 0 && (
          <div className="space-y-1">
            {item.sources.map((src) => {
              const verified = isVerifiedNewsSource(src);
              return (
                <div key={src.url}>
                  Nguồn: {src.name} {src.published_at ? `· ${src.published_at}` : ""} · Tóm tắt do
                  nhóm viết lại ·{" "}
                  {verified ? (
                    <a
                      href={src.url}
                      target="_blank"
                      rel="noopener noreferrer nofollow"
                      className="text-primary underline underline-offset-2"
                    >
                      Đọc bài gốc
                    </a>
                  ) : (
                    <span>Chưa xác minh nguồn liên kết</span>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </footer>
        </div>
      </details>
    </article>
  );
}
