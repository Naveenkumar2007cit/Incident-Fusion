"use client";

import React, { useEffect, useRef, useState } from "react";

export type Glyph = "grid" | "pulse" | "node" | "prism" | "arc" | "stack";

export type Wordmark = { name: string; glyph: Glyph; style: string };

export const TIDELINE_CUSTOMERS: Wordmark[] = [
  { name: "Northstar", glyph: "prism", style: "tracking-tight font-semibold" },
  { name: "RelayGrid", glyph: "grid", style: "tracking-normal font-bold" },
  { name: "PulseOps", glyph: "pulse", style: "tracking-wide font-medium" },
  { name: "SignalBay", glyph: "arc", style: "tracking-tight font-semibold" },
  { name: "Clearway", glyph: "node", style: "tracking-normal font-semibold" },
  { name: "Harborline", glyph: "stack", style: "tracking-tight font-bold" },
];

export type PerspectiveMarqueeProps = {
  /** The companies, in order. */
  marks?: Wordmark[];
  /** How far the plane leans back, in degrees. */
  tilt?: number;
  /** Speed of the rows, in pixels a second. */
  speed?: number;
  /** Rows of wordmarks, 2 or 3. */
  rows?: number;
  /** Width of the fade at each side, in percent of the width. */
  fade?: number;
  /** Stop the row under the pointer instead of only slowing it. */
  pauseOnHover?: boolean;
  heading?: string;
  note?: string;
  className?: string;
};

function DrawnGlyph({ glyph }: { glyph: Glyph }) {
  switch (glyph) {
    case "grid":
      return (
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <rect x="2" y="2" width="5" height="5" stroke="currentColor" strokeWidth="1.5" />
          <rect x="9" y="2" width="5" height="5" stroke="currentColor" strokeWidth="1.5" />
          <rect x="2" y="9" width="5" height="5" stroke="currentColor" strokeWidth="1.5" />
          <rect x="9" y="9" width="5" height="5" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      );
    case "pulse":
      return (
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path d="M1.5 8H4.5L6.5 3.5L9.5 12.5L11.5 8H14.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "node":
      return (
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <circle cx="8" cy="8" r="5" stroke="currentColor" strokeWidth="1.5" />
          <circle cx="8" cy="8" r="1.5" fill="currentColor" />
        </svg>
      );
    case "prism":
      return (
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <polygon points="8,2 14,13 2,13" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
        </svg>
      );
    case "arc":
      return (
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path d="M3 12C3 7.5 6.5 4 11 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          <path d="M6 12C6 9.2 8.2 7 11 7" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );
    case "stack":
      return (
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path d="M3 5H13M3 8H13M3 11H13" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );
  }
}

export function PerspectiveMarquee({
  marks = TIDELINE_CUSTOMERS,
  tilt = 22,
  speed = 45,
  rows = 3,
  fade = 15,
  pauseOnHover = true,
  heading = "Trusted by teams at",
  note = "2,400 engineering teams run on-call with Tideline.",
  className = "",
}: PerspectiveMarqueeProps) {
  const rootRef = useRef<HTMLElement>(null);
  const trackRefs = useRef<(HTMLDivElement | null)[]>([]);
  const [hoveredRow, setHoveredRow] = useState<number | null>(null);
  const [reducedMotion, setReducedMotion] = useState(false);

  const rowCount = Math.min(3, Math.max(2, Math.round(rows)));

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    if (reducedMotion) return;
    const root = rootRef.current;
    if (!root) return;

    let rafId = 0;
    let isVisible = true;
    let lastTime = performance.now();
    const offsets = Array.from({ length: rowCount }, () => 0);

    const observer = new IntersectionObserver(
      ([entry]) => {
        isVisible = entry.isIntersecting;
      },
      { threshold: 0.05 }
    );
    observer.observe(root);

    const onVisibilityChange = () => {
      isVisible = !document.hidden;
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    const tick = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      if (isVisible) {
        for (let i = 0; i < rowCount; i += 1) {
          const track = trackRefs.current[i];
          if (!track) continue;

          const halfWidth = track.scrollWidth / 2;
          if (halfWidth <= 0) continue;

          const dir = i % 2 === 0 ? -1 : 1;
          const isHovered = hoveredRow === i;
          const factor = isHovered ? (pauseOnHover ? 0 : 0.25) : 1;

          offsets[i] += dir * speed * factor * dt;

          if (offsets[i] <= -halfWidth) {
            offsets[i] += halfWidth;
          } else if (offsets[i] >= 0) {
            offsets[i] -= halfWidth;
          }

          track.style.transform = `translate3d(${offsets[i]}px, 0, 0)`;
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      observer.disconnect();
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [hoveredRow, pauseOnHover, reducedMotion, rowCount, speed]);

  const maskStyle =
    fade > 0
      ? {
          maskImage: `linear-gradient(to right, transparent 0%, black ${fade}%, black ${
            100 - fade
          }%, transparent 100%)`,
          WebkitMaskImage: `linear-gradient(to right, transparent 0%, black ${fade}%, black ${
            100 - fade
          }%, transparent 100%)`,
        }
      : undefined;

  return (
    <section
      ref={rootRef}
      className={`w-full max-w-full overflow-hidden py-8 bg-background text-foreground ${className}`}
    >
      <div className="mx-auto max-w-6xl px-4 text-center">
        <p className="text-sm font-medium text-muted-foreground">{heading}</p>
        {note ? <p className="mt-1 text-xs text-muted-foreground">{note}</p> : null}
      </div>

      {/* Screen-reader-only single list */}
      <ul className="sr-only">
        {marks.map((m) => (
          <li key={m.name}>{m.name}</li>
        ))}
      </ul>

      {/* Tilted perspective plane */}
      <div
        aria-hidden="true"
        className="mt-6 overflow-hidden"
        style={{
          perspective: "900px",
          ...maskStyle,
        }}
      >
        <div
          className="flex flex-col gap-3"
          style={{
            transform: `rotateX(${tilt}deg)`,
            transformOrigin: "center center",
          }}
        >
          {Array.from({ length: rowCount }).map((_, rowIdx) => (
            <div
              key={rowIdx}
              className="overflow-hidden"
              onMouseEnter={() => setHoveredRow(rowIdx)}
              onMouseLeave={() => setHoveredRow(null)}
            >
              <div
                ref={(el) => {
                  trackRefs.current[rowIdx] = el;
                }}
                className="flex w-max items-center gap-4 will-change-transform"
              >
                {[...marks, ...marks].map((mark, idx) => (
                  <div
                    key={`${rowIdx}-${mark.name}-${idx}`}
                    className="flex items-center gap-2 rounded-lg border border-border bg-background px-4 py-2 text-sm text-foreground transition-all duration-200 hover:-translate-y-0.5 hover:text-primary"
                  >
                    <DrawnGlyph glyph={mark.glyph} />
                    <span className={mark.style}>{mark.name}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
