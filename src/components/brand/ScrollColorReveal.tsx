"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/** Each chapter is monochrome unless it is in the reading band or hovered.
 * The reading band uses viewport height in pixels, not percentage root margins.
 * No content is hidden and the active color state is reversible.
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
  const [active, setActive] = useState(false);

  useEffect(() => {
    const element = elementRef.current;
    if (!element) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const { top, bottom } = element.getBoundingClientRect();
      const height = window.innerHeight;
      // The chapter must reach the central reading band, not just enter the bottom edge.
      setActive(top < height * 0.60 && bottom > height * 0.25);
    };
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule, { passive: true });
    return () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <Tag
      ref={(element: HTMLElement | null) => { elementRef.current = element; }}
      data-story-color={active ? "active" : "pending"}
      className={`mori-scroll-color ${className}`}
    >
      {children}
    </Tag>
  );
}
