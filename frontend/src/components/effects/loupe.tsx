"use client";

import React, { useEffect, useRef, useState } from "react";

export type LoupeProps = {
  /** What is magnified. It is rendered twice, so give it no ids. */
  children?: React.ReactNode;
  /** How much the glass enlarges: 1.6 is 160 percent. */
  zoom?: number;
  /** Diameter of the glass, in pixels. */
  size?: number;
  /** Wander slowly when no pointer is over it. Off, the glass shows only on hover and focus. */
  idle?: boolean;
  /** How much the glass lags behind the pointer, 0 to 1. */
  smoothing?: number;
  /** Colour of the rim. Any CSS colour. */
  rimColor?: string;
  /** What screen readers call the region. */
  label?: string;
  className?: string;
};

export function Loupe({
  children,
  zoom = 1.6,
  size = 170,
  idle = true,
  smoothing = 0.5,
  rimColor = "var(--ring)",
  label = "Magnified view. Arrow keys move the glass.",
  className = "",
}: LoupeProps) {
  const regionRef = useRef<HTMLDivElement>(null);
  const glassRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);

  const [reducedMotion, setReducedMotion] = useState(false);
  const [visible, setVisible] = useState(idle);
  const posRef = useRef({ x: 140, y: 100 });
  const targetRef = useRef({ x: 140, y: 100 });

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    const region = regionRef.current;
    const glass = glassRef.current;
    const inner = innerRef.current;
    if (!region || !glass || !inner) return;

    let rafId = 0;
    let isVisible = true;
    let hovering = false;
    let phase = 0;
    let lastTime = performance.now();

    const observer = new IntersectionObserver(
      ([entry]) => {
        isVisible = entry.isIntersecting;
      },
      { threshold: 0.05 }
    );
    observer.observe(region);

    const onVisibilityChange = () => {
      isVisible = !document.hidden;
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    const onPointerMove = (e: PointerEvent) => {
      if (reducedMotion || e.pointerType !== "mouse") return;
      const rect = region.getBoundingClientRect();
      hovering = true;
      setVisible(true);
      targetRef.current.x = e.clientX - rect.left;
      targetRef.current.y = e.clientY - rect.top;
    };

    const onPointerLeave = () => {
      hovering = false;
      if (!idle) setVisible(false);
    };

    const tick = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      if (isVisible) {
        if (!hovering && idle && !reducedMotion) {
          const rect = region.getBoundingClientRect();
          phase += dt * 0.8;
          targetRef.current.x = rect.width * (0.5 + 0.25 * Math.sin(phase));
          targetRef.current.y = rect.height * (0.5 + 0.22 * Math.cos(phase * 0.85));
        }

        const factor = reducedMotion ? 1 : Math.max(0.05, 1 - smoothing * 0.85);
        posRef.current.x += (targetRef.current.x - posRef.current.x) * factor;
        posRef.current.y += (targetRef.current.y - posRef.current.y) * factor;

        const gx = posRef.current.x - size / 2;
        const gy = posRef.current.y - size / 2;

        glass.style.transform = `translate3d(${gx.toFixed(1)}px, ${gy.toFixed(1)}px, 0)`;
        inner.style.transform = `translate3d(${(-posRef.current.x * zoom + size / 2).toFixed(1)}px, ${(
          -posRef.current.y * zoom +
          size / 2
        ).toFixed(1)}px, 0) scale(${zoom})`;
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    region.addEventListener("pointermove", onPointerMove);
    region.addEventListener("pointerleave", onPointerLeave);

    return () => {
      cancelAnimationFrame(rafId);
      observer.disconnect();
      document.removeEventListener("visibilitychange", onVisibilityChange);
      region.removeEventListener("pointermove", onPointerMove);
      region.removeEventListener("pointerleave", onPointerLeave);
    };
  }, [idle, reducedMotion, size, smoothing, zoom]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    const step = 18;
    if (e.key === "ArrowRight") targetRef.current.x += step;
    else if (e.key === "ArrowLeft") targetRef.current.x -= step;
    else if (e.key === "ArrowDown") targetRef.current.y += step;
    else if (e.key === "ArrowUp") targetRef.current.y -= step;
    else if (e.key === "Escape") {
      setVisible(false);
      return;
    } else return;

    e.preventDefault();
    setVisible(true);
  };

  return (
    <div
      ref={regionRef}
      tabIndex={0}
      role="region"
      aria-label={label}
      onKeyDown={handleKeyDown}
      className={`relative overflow-hidden bg-background text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${className}`}
    >
      <div>{children}</div>

      <div
        ref={glassRef}
        aria-hidden="true"
        style={{
          width: size,
          height: size,
          borderColor: rimColor,
          opacity: visible ? 1 : 0,
          transition: "opacity 150ms ease",
        }}
        className="pointer-events-none absolute top-0 left-0 overflow-hidden rounded-full border-2 bg-background shadow-md"
      >
        <div
          ref={innerRef}
          style={{
            transformOrigin: "top left",
            width: "100%",
          }}
        >
          {children}
        </div>
      </div>
    </div>
  );
}
