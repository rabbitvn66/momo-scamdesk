"use client";

import { useEffect, useRef, useState } from "react";

/** Reveal each decorative illustration once it enters the viewport, including on touch devices. */
export function ClueIllustration({ kind }: { kind: "report" | "compare" | "review" | "check" | "search" }) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    if (typeof IntersectionObserver === "undefined") {
      setRevealed(true);
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      if (entries.some(entry => entry.isIntersecting && entry.intersectionRatio >= 0.3)) {
        setRevealed(true);
        observer.disconnect();
      }
    }, { threshold: 0.3 });
    observer.observe(svg);
    return () => observer.disconnect();
  }, []);

  return <svg ref={svgRef} data-color-revealed={revealed} aria-hidden="true" focusable="false" viewBox="0 0 280 128" className="mori-art h-auto w-full rounded-xl" fill="none">
    <rect width="280" height="128" rx="12" fill="var(--brand-50)"/>
    <g stroke="var(--line)" strokeWidth="1.5"><path d="M0 32H280M0 64H280M0 96H280M35 0V128M70 0V128M105 0V128M140 0V128M175 0V128M210 0V128M245 0V128"/></g>
    {kind === "report" ? <g stroke="var(--plum-900)" strokeWidth="2">
      <path d="M80 24h94l22 22v61H80z" fill="var(--surface)"/><path d="M174 24v22h22M98 52h56M98 66h74M98 80h44" strokeLinecap="round"/>
      <rect x="98" y="88" width="50" height="7" rx="3.5" fill="var(--brand-500)" stroke="none"/>
      <circle cx="200" cy="87" r="14" fill="var(--brand-100)" stroke="var(--brand-600)"/><path d="M200 80v14M193 87h14" stroke="var(--brand-600)" strokeLinecap="round"/>
    </g> : kind === "compare" ? <g>
      <path d="M54 86C100 86 102 38 144 38S187 95 231 95M144 38L203 26M144 38L120 104" stroke="var(--brand-500)" strokeWidth="3" strokeLinecap="round"/>
      {[[54,86],[144,38],[231,95],[203,26],[120,104]].map(([x,y])=><circle key={x} cx={x} cy={y} r="9" fill="var(--surface)" stroke="var(--plum-900)" strokeWidth="2"/>)}
      <circle cx="144" cy="38" r="4" fill="var(--brand-600)"/><circle cx="55" cy="29" r="6" stroke="var(--ink-400)" strokeDasharray="2 3"/>
    </g> : kind === "review" ? <g strokeWidth="2" stroke="var(--plum-900)">
      <rect x="77" y="24" width="121" height="80" rx="9" fill="var(--surface)"/>
      <path d="M93 42h58M93 57h86M93 72h43M93 87h28" strokeLinecap="round"/>
      <circle cx="190" cy="84" r="24" fill="var(--brand-100)" stroke="var(--brand-600)"/><path d="M178 84l8 8 15-17" stroke="var(--brand-600)" strokeWidth="3" strokeLinecap="round"/>
    </g> : kind === "check" ? <g stroke="var(--plum-900)" strokeWidth="2">
      <rect x="59" y="30" width="162" height="75" rx="12" fill="var(--surface)"/><path d="M59 52h162M78 77h52M78 89h30" strokeLinecap="round"/>
      <circle cx="188" cy="78" r="17" fill="var(--brand-100)" stroke="var(--brand-600)"/><path d="M188 68v12M188 87h.1" stroke="var(--brand-600)" strokeWidth="3" strokeLinecap="round"/>
    </g> : <g stroke="var(--plum-900)" strokeWidth="3">
      <circle cx="130" cy="57" r="36" fill="var(--surface)"/><path d="M157 84l28 28" strokeWidth="9" strokeLinecap="round"/>
      <path d="M104 62c16 0 15-23 33-12 16 10-9 22-11 9-2-13 15-10 29-10" stroke="var(--brand-600)" strokeWidth="2.5" strokeLinecap="round"/>
    </g>}
  </svg>;
}
