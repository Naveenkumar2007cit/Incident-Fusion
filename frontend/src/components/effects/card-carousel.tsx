"use client";

import React, { useEffect, useRef, useState } from "react";

export type CardCarouselProps = {
  /** Your own cards, one per face. Leave out to get drawn sample cards. */
  items?: React.ReactNode[];
  /** How many sample cards to draw when `items` is not given. */
  count?: number;
  /** Degrees a second the ring turns by itself. 0 keeps it still. */
  speed?: number;
  /** Which way it turns by itself. */
  direction?: "left" | "right";
  /** Widest a card gets, in pixels. It shrinks to fit narrow containers. */
  cardWidth?: number;
  /** Space between neighbouring cards, in pixels. */
  gap?: number;
  /** How far the ring leans towards you, in degrees. */
  tilt?: number;
  /** Show the previous and next buttons. */
  controls?: boolean;
  /** First colour of the sample cards. */
  color?: string;
  /** Second colour of the sample cards. */
  colorTo?: string;
  className?: string;
};

export function CardCarousel({
  items,
  count = 12,
  speed = 14,
  direction = "left",
  cardWidth = 170,
  gap = 16,
  tilt = 6,
  controls = true,
  color = "var(--primary)",
  colorTo = "var(--ring)",
  className = "",
}: CardCarouselProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);

  const [reducedMotion, setReducedMotion] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);

  const total = items ? items.length : Math.max(5, Math.min(18, count));
  const stepAngle = 360 / Math.max(1, total);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    const root = rootRef.current;
    const ring = ringRef.current;
    if (!root || !ring) return;

    if (reducedMotion) {
      ring.style.transform = `rotateX(${-tilt}deg) rotateY(${-stepIndex * stepAngle}deg)`;
      return;
    }

    let rafId = 0;
    let isVisible = true;
    let angle = -stepIndex * stepAngle;
    let velocity = 0;
    let dragging = false;
    let lastX = 0;
    let lastTime = performance.now();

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

    const onPointerDown = (e: PointerEvent) => {
      dragging = true;
      lastX = e.clientX;
      velocity = 0;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!dragging) return;
      const dx = e.clientX - lastX;
      lastX = e.clientX;
      angle += dx * 0.35;
      velocity = dx * 12;
    };

    const onPointerUp = () => {
      dragging = false;
    };

    const tick = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      if (isVisible && !dragging) {
        const autoDir = direction === "left" ? -1 : 1;
        angle += (autoDir * speed + velocity) * dt;
        velocity *= Math.pow(0.05, dt);
      }

      ring.style.transform = `rotateX(${-tilt}deg) rotateY(${angle.toFixed(2)}deg)`;
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    root.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);

    return () => {
      cancelAnimationFrame(rafId);
      observer.disconnect();
      document.removeEventListener("visibilitychange", onVisibilityChange);
      root.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
    };
  }, [direction, reducedMotion, speed, stepAngle, stepIndex, tilt]);

  const radius = Math.max(
    180,
    Math.round(((cardWidth + gap) * total) / (2 * Math.PI))
  );

  const cards = items
    ? items
    : Array.from({ length: total }, (_, idx) => (
        <div
          key={idx}
          aria-hidden="true"
          style={{
            background: `linear-gradient(135deg, ${color}, ${colorTo})`,
          }}
          className="flex h-full w-full items-end rounded-xl border border-border p-3 text-xs font-semibold text-primary-foreground shadow-sm"
        >
          <span>Card {idx + 1}</span>
        </div>
      ));

  return (
    <div
      ref={rootRef}
      role="group"
      aria-label="Card carousel"
      className={`relative flex w-full max-w-full flex-col items-center justify-center overflow-hidden py-10 select-none ${className}`}
    >
      <div
        className="relative flex h-64 w-full items-center justify-center"
        style={{ perspective: "1100px" }}
      >
        <div
          ref={ringRef}
          className="relative h-52 w-full"
          style={{ transformStyle: "preserve-3d" }}
        >
          {cards.map((card, idx) => (
            <div
              key={idx}
              style={{
                width: cardWidth,
                height: 200,
                left: "50%",
                top: "50%",
                marginLeft: -cardWidth / 2,
                marginTop: -100,
                transform: `rotateY(${idx * stepAngle}deg) translateZ(${radius}px)`,
                backfaceVisibility: "hidden",
              }}
              className="absolute"
            >
              {card}
            </div>
          ))}
        </div>
      </div>

      {controls && (
        <div className="mt-4 flex items-center gap-3">
          <button
            type="button"
            onClick={() => setStepIndex((i) => (i - 1 + total) % total)}
            className="rounded-md border border-border bg-card px-3 py-1.5 text-xs font-medium text-foreground hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            Previous
          </button>
          <span aria-live="polite" className="text-xs text-muted-foreground">
            {stepIndex + 1} / {total}
          </span>
          <button
            type="button"
            onClick={() => setStepIndex((i) => (i + 1) % total)}
            className="rounded-md border border-border bg-card px-3 py-1.5 text-xs font-medium text-foreground hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}
