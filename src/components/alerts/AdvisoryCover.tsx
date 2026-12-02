import Image from "next/image";
import type { AdvisoryContent } from "@/lib/advisories/content";

/** One vetted local photograph or an honest no-photo fallback, shared across roles. */
export function AdvisoryCover({ image, compact = false }: {
  image?: AdvisoryContent["image"];
  compact?: boolean;
}) {
  const shape = compact ? "h-16 w-24" : "aspect-[16/9] w-full";
  if (!image && !compact) return null;
  if (!image) {
    return (
      <div className={`${shape} flex items-center justify-center rounded-xl border border-line bg-bg p-2 text-center text-xs text-ink-600`} role="img" aria-label="Bản tin chưa có ảnh được cấp quyền sử dụng">
        {compact ? "Chưa có ảnh" : "Ảnh tư liệu chưa được xác minh quyền sử dụng"}
      </div>
    );
  }
  return (
    <figure className={compact ? "w-24" : "w-full"}>
      <div className={`${shape} relative overflow-hidden rounded-xl bg-bg`}>
        <Image src={image.path} alt={image.alt} fill sizes={compact ? "96px" : "(max-width: 768px) 100vw, 750px"} className="object-cover" />
      </div>
      {!compact && (
        <figcaption className="mt-1 text-xs text-ink-600">
          {image.caption} · {image.license} · Nguồn ảnh: {image.source_url}
        </figcaption>
      )}
    </figure>
  );
}
