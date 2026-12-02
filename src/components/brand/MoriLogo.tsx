import type { SVGProps } from "react";

/** Original mark: a thread passes through the lens and loops into a small knot. */
export function MoriMark(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 48 48" fill="none" aria-hidden="true" focusable="false" {...props}>
      <circle cx="20" cy="20" r="14.5" stroke="currentColor" strokeWidth="3.2" />
      <path d="M31 31L42 42" stroke="currentColor" strokeWidth="5" strokeLinecap="round"/>
      <path d="M6 24C12 24 13 12 21 16C29 21 17 28 18 20C19 13 28 18 34 17" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"/>
      <circle cx="6" cy="24" r="2" fill="currentColor"/><circle cx="34" cy="17" r="2" fill="currentColor"/>
    </svg>
  );
}

export function MoriLogo({ className = "" }: { className?: string }) {
  return <span className={`inline-flex shrink-0 items-center gap-2 font-bold tracking-[-0.06em] ${className}`}><MoriMark className="size-[1.45em] shrink-0"/><span>Mori<span className="sr-only"> – trang chủ</span></span></span>;
}
