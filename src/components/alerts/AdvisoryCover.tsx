"use client";
import Image from "next/image";
import { useState } from "react";
import type { AdvisoryContent } from "@/lib/advisories/content";
import { IMAGE_LICENSE_URLS, isApprovedAdvisoryImage } from "@/lib/advisories/editorial";

export function AdvisoryCover({ image, compact = false }: { image?: AdvisoryContent["image"]; compact?: boolean }) {
  const [failedPath, setFailedPath] = useState<string | null>(null);
  if (!image || !isApprovedAdvisoryImage(image) || failedPath === image.path) return compact ? <div className="flex h-16 w-24 items-center justify-center rounded-xl border border-line bg-bg p-2 text-center text-xs text-ink-600">Chưa có ảnh</div> : null;
  return <figure className={compact ? "w-24" : "w-full"}>
    <div className={`${compact ? "h-16 w-24" : "aspect-[16/9] w-full"} relative overflow-hidden rounded-xl bg-bg`}>
      <Image src={image.path} alt={image.alt} fill sizes={compact ? "96px" : "(max-width:768px) 100vw, 750px"} className="object-contain" onError={()=>setFailedPath(image.path)} />
    </div>
    {!compact && <figcaption className="mt-1 text-xs text-ink-600">
      Ảnh tư liệu minh họa (không phải ảnh vụ việc): {image.caption} · Tác giả: {image.author} · <a className="underline" href={image.source_url} target="_blank" rel="noopener noreferrer">Nguồn ảnh</a> · <a className="underline" href={IMAGE_LICENSE_URLS[image.license]} target="_blank" rel="noopener noreferrer">{image.license}</a> · Thay đổi: {image.changes}
    </figcaption>}
  </figure>;
}
