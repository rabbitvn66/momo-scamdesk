"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/** A complete chapter becomes colorful when it reaches the reader's viewport.
 * The semantic element and the story's readable content are never hidden.
 */
export function ScrollColorReveal({
  as: Tag = "div",
  className = "",
  children,
}: {
  as?: "div" | "li" | "p" | "section";
  className?: string;
  children: ReactNode;
}) {
  const elementRef = useRef<HTMLElement | null>(null);
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    const element = elementRef.current;
    if (!element) return;
    if (typeof IntersectionObserver === "undefined") {
      setRevealed(true);
      return;
    }
    // Trigger just inside the viewport, even for chapters taller than the screen.
    const observer = new IntersectionObserver((entries) => {
      if (entries.some(entry => entry.isIntersecting && entry.intersectionRatio > 0)) {
        setRevealed(true);
        observer.disconnect();
      }
    }, { rootMargin: "0px 0px -14% 0px", threshold: 0.01 });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <Tag
      ref={(element: HTMLElement | null) => { elementRef.current = element; }}
      data-story-color={revealed ? "revealed" : "pending"}
      className={`mori-scroll-color ${className}`}
    >
      {children}
    </Tag>
  );
}
