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
  /** Scroll speed in pixels per second (default: 32px/s). */
  speedPxPerSec?: number;
}

/**
 * Smooth ping-pong horizontal scroll when text overflows its container:
 * scrolls right-to-left only by (hidden overflow + ~5% cushion), pauses briefly,
 * then glides smoothly back to the start. Static single-line when it fits.
 */
export function MarqueeText({
  children,
  as = "span",
  className,
  style,
  title,
  speedPxPerSec = 32,
}: MarqueeTextProps) {
  const containerRef = useRef<HTMLElement | null>(null);
  const textRef = useRef<HTMLSpanElement | null>(null);
  const [scrollState, setScrollState] = useState<{
    overflows: boolean;
    distancePx: number;
    durationSec: number;
  }>({ overflows: false, distancePx: 0, durationSec: 5 });

  const measure = useCallback(() => {
    const container = containerRef.current;
    const textEl = textRef.current;
    if (!container || !textEl) return;

    const availableWidth = container.clientWidth;
    const contentWidth = Math.ceil(textEl.getBoundingClientRect().width);
    const hiddenPx = contentWidth - availableWidth;

    if (availableWidth <= 0 || hiddenPx <= 2) {
      setScrollState((prev) =>
        prev.overflows ? { overflows: false, distancePx: 0, durationSec: 5 } : prev
      );
      return;
    }

    // Travel hidden overflow + ~5% extra edge breathing space (min 14px clear of right fade)
    const cushionPx = Math.max(14, Math.round(availableWidth * 0.05));
    const distancePx = -(hiddenPx + cushionPx);

    // Forward leg takes 32% of keyframe cycle (14% -> 46%); reverse takes another 32% (60% -> 92%)
    const oneWaySec = Math.abs(distancePx) / Math.max(16, speedPxPerSec);
    const durationSec = Math.max(4.5, Number((oneWaySec / 0.32).toFixed(2)));

    setScrollState((prev) =>
      prev.overflows &&
      Math.abs(prev.distancePx - distancePx) <= 2 &&
      Math.abs(prev.durationSec - durationSec) < 0.25
        ? prev
        : { overflows: true, distancePx, durationSec }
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
        ref={textRef}
        className={cn(
          "inline-block whitespace-nowrap pl-[1px] will-change-transform",
          scrollState.overflows &&
            "animate-marquee-rtl group-hover:[animation-play-state:paused] hover:[animation-play-state:paused]"
        )}
        style={
          scrollState.overflows
            ? ({
                "--marquee-distance": `${scrollState.distancePx}px`,
                "--marquee-duration": `${scrollState.durationSec}s`,
              } as React.CSSProperties)
            : undefined
        }
      >
        {children}
      </span>
    </Tag>
  );
}
