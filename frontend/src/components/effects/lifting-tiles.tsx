"use client";

import React, { useEffect, useRef, useState } from "react";

export type LiftingTile = { label: string; icon: React.ReactNode };

export type LiftingTilesProps = {
  /** The tiles: a name and a drawing for each. Two to five read best. */
  items?: LiftingTile[];
  /** Width of a tile, in pixels. */
  size?: number;
  /** Seconds a tile stays lifted. */
  hold?: number;
  /** Seconds between one tile coming down and the next going up. */
  rest?: number;
  /** How far a tile rises, in pixels. */
  lift?: number;
  /** How far a lifted tile tips back, in degrees. */
  tilt?: number;
  /** Seconds the light takes to run its route. */
  run?: number;
  /** Show each tile's name under it. */
  labels?: boolean;
  /** Colour of the lifted tile's border and of the second travelling light. Any CSS colour. */
  color?: string;
  /** Colour of the travelling light and the lamp on the lifted tile. */
  signalColor?: string;
  className?: string;
};

const DEFAULT_ITEMS: LiftingTile[] = [
  {
    label: "Ingest",
    icon: (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M12 3v12m0 0l-4-4m4 4l4-4M4 17v2a2 2 0 002 2h12a2 2 0 002-2v-2" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
  },
  {
    label: "Cluster",
    icon: (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <circle cx="8" cy="8" r="3" stroke="currentColor" strokeWidth="1.75" />
        <circle cx="16" cy="8" r="3" stroke="currentColor" strokeWidth="1.75" />
        <circle cx="12" cy="16" r="3" stroke="currentColor" strokeWidth="1.75" />
      </svg>
    ),
  },
  {
    label: "Verify",
    icon: (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
  },
  {
    label: "Advise",
    icon: (
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M12 9v4m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
  },
];

export function LiftingTiles({
  items = DEFAULT_ITEMS,
  size = 108,
  hold = 1.2,
  rest = 0.7,
  lift = 10,
  tilt = 12,
  run = 3.5,
  labels = true,
  color = "var(--primary)",
  signalColor = "var(--ring)",
  className = "",
}: LiftingTilesProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const pulse1Ref = useRef<SVGPathElement>(null);
  const pulse2Ref = useRef<SVGPathElement>(null);

  const [reducedMotion, setReducedMotion] = useState(false);
  const [activeIndex, setActiveIndex] = useState<number | null>(0);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    const count = items.length;
    if (count === 0) return;

    if (reducedMotion) {
      setActiveIndex(Math.floor(count / 2));
      return;
    }

    const root = rootRef.current;
    if (!root) return;

    let isVisible = true;
    let rafId = 0;
    let holdTimer: number | undefined;
    let restTimer: number | undefined;
    let currentIdx = 0;
    let lastTime = performance.now();
    let dashOffset = 0;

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

    const cycleTile = () => {
      if (!isVisible) {
        restTimer = window.setTimeout(cycleTile, 250);
        return;
      }
      setActiveIndex(currentIdx);
      holdTimer = window.setTimeout(() => {
        setActiveIndex(null);
        currentIdx = (currentIdx + 1) % count;
        restTimer = window.setTimeout(cycleTile, Math.max(rest, 0.1) * 1000);
      }, Math.max(hold, 0.2) * 1000);
    };

    cycleTile();

    const tick = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      if (isVisible) {
        const pathLen = 1000;
        const pxPerSec = pathLen / Math.max(run, 0.5);
        dashOffset = (dashOffset - pxPerSec * dt) % pathLen;

        if (pulse1Ref.current) {
          pulse1Ref.current.style.strokeDashoffset = `${dashOffset}`;
        }
        if (pulse2Ref.current) {
          pulse2Ref.current.style.strokeDashoffset = `${dashOffset - pathLen / 2}`;
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      if (holdTimer) clearTimeout(holdTimer);
      if (restTimer) clearTimeout(restTimer);
      observer.disconnect();
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [hold, items.length, reducedMotion, rest, run]);

  const effectiveActive = reducedMotion ? Math.floor(items.length / 2) : activeIndex;

  return (
    <div
      ref={rootRef}
      className={`relative flex w-full max-w-full items-center justify-center overflow-hidden py-8 ${className}`}
    >
      {/* Routed SVG line behind tiles */}
      <svg
        aria-hidden="true"
        viewBox="0 0 1000 120"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-x-0 top-1/2 h-24 w-full -translate-y-1/2"
      >
        <path
          d="M 0 60 L 180 60 L 220 35 L 780 35 L 820 60 L 1000 60"
          fill="none"
          stroke="var(--border)"
          strokeWidth="2"
        />
        {!reducedMotion && (
          <>
            <path
              ref={pulse1Ref}
              d="M 0 60 L 180 60 L 220 35 L 780 35 L 820 60 L 1000 60"
              fill="none"
              stroke={signalColor}
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeDasharray="90 910"
            />
            <path
              ref={pulse2Ref}
              d="M 0 60 L 180 60 L 220 35 L 780 35 L 820 60 L 1000 60"
              fill="none"
              stroke={color}
              strokeWidth="2"
              strokeLinecap="round"
              strokeDasharray="60 940"
            />
          </>
        )}
      </svg>

      {/* Tile list */}
      <ul className="relative z-10 flex flex-wrap items-center justify-center gap-4 px-4">
        {items.map((item, idx) => {
          const isLit = effectiveActive === idx;
          return (
            <li key={`${item.label}-${idx}`} className="flex flex-col items-center gap-2">
              <div
                style={{
                  width: size,
                  height: size,
                  borderColor: isLit ? color : "var(--border)",
                  transform: isLit
                    ? `perspective(600px) translateY(-${lift}px) rotateX(${tilt}deg)`
                    : "perspective(600px) translateY(0px) rotateX(0deg)",
                  transition: reducedMotion
                    ? "none"
                    : "transform 280ms cubic-bezier(0.22, 1, 0.36, 1), border-color 220ms ease",
                }}
                className="relative flex items-center justify-center rounded-xl border bg-card text-foreground shadow-sm"
              >
                <span
                  aria-hidden="true"
                  style={{
                    backgroundColor: isLit ? signalColor : "var(--input)",
                  }}
                  className="absolute top-2.5 right-2.5 h-2 w-2 rounded-full transition-colors duration-200"
                />
                <span aria-hidden="true" className="text-foreground">
                  {item.icon}
                </span>
              </div>
              <span
                className={
                  labels
                    ? "text-xs font-medium text-muted-foreground"
                    : "sr-only"
                }
              >
                {item.label}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
