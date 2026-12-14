"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

type MarqueeElement = "span" | "p" | "h3" | "h4" | "div";

interface MarqueeTextProps {
  children: React.ReactNode;
  as?: MarqueeElement;
  className?: string;
  style?: React.CSSProperties;
  title?: string;
  /** Scroll speed in pixels per second (default: 28px/s for smooth readability). */
  speedPxPerSec?: number;
}

/**
 * Smooth continuous right-to-left scrolling text when content overflows its container.
 * Renders as clean static single-line text whenever it fits without overflowing.
 */
export function MarqueeText({
  children,
  as = "span",
  className,
  style,
  title,
  speedPxPerSec = 28,
}: MarqueeTextProps) {
  const containerRef = useRef<HTMLElement | null>(null);
  const textRef = useRef<HTMLSpanElement | null>(null);
  const [scrollState, setScrollState] = useState<{
    overflows: boolean;
    durationSec: number;
  }>({ overflows: false, durationSec: 10 });

  const measure = useCallback(() => {
    const container = containerRef.current;
    const textEl = textRef.current;
    if (!container || !textEl) return;

    const availableWidth = container.clientWidth;
    const contentWidth = Math.ceil(textEl.getBoundingClientRect().width);
    const overflows = availableWidth > 0 && contentWidth > availableWidth + 2;

    if (!overflows) {
      setScrollState((prev) => (prev.overflows ? { overflows: false, durationSec: 10 } : prev));
      return;
    }

    // pr-10 = 40px gap between seamless duplicate copies; 10% start pause at 0%
    const cyclePx = contentWidth + 40;
    const rawDuration = cyclePx / Math.max(12, speedPxPerSec) / 0.9;
    const durationSec = Math.max(7, Number(rawDuration.toFixed(2)));

    setScrollState((prev) =>
      prev.overflows && Math.abs(prev.durationSec - durationSec) < 0.25
        ? prev
        : { overflows: true, durationSec }
    );
  }, [speedPxPerSec]);

  useEffect(() => {
    measure();

    const container = containerRef.current;
    const textEl = textRef.current;
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    if (ro && container) ro.observe(container);
    if (ro && textEl) ro.observe(textEl);

    let active = true;
    if (typeof document !== "undefined" && document.fonts?.ready) {
      document.fonts.ready.then(() => {
        if (active) measure();
      });
    }

    return () => {
      active = false;
      ro?.disconnect();
    };
  }, [measure, children]);

  const Tag = as;
  const resolvedTitle = title ?? (typeof children === "string" ? children : undefined);

  return (
    <Tag
      ref={containerRef as React.RefObject<never>}
      title={resolvedTitle}
      style={style}
      className={cn(
        "block min-w-0 max-w-full overflow-hidden whitespace-nowrap leading-snug",
        scrollState.overflows && "marquee-mask-rtl",
        className
      )}
    >
      <span
        className={cn(
          "inline-flex items-center whitespace-nowrap will-change-transform",
          scrollState.overflows &&
            "animate-marquee-rtl group-hover:[animation-play-state:paused] hover:[animation-play-state:paused]"
        )}
        style={
          scrollState.overflows
            ? ({ "--marquee-duration": `${scrollState.durationSec}s` } as React.CSSProperties)
            : undefined
        }
      >
        <span className={cn("inline-flex items-center shrink-0 pl-[1px]", scrollState.overflows && "pr-10")}>
          <span ref={textRef} className="inline-block shrink-0 whitespace-nowrap">
            {children}
          </span>
        </span>
        {scrollState.overflows && (
          <span aria-hidden="true" className="inline-flex items-center shrink-0 pl-[1px] pr-10 whitespace-nowrap">
            {children}
          </span>
        )}
      </span>
    </Tag>
  );
}
