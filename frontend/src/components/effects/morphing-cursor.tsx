"use client";

import React, { useEffect, useRef, useState } from "react";

export type MorphingCursorProps = {
  /** Width of the ring at rest, in pixels. */
  size?: number;
  /** How far the ring trails the pointer: roughly the seconds it takes to catch up. */
  lag?: number;
  /** Colour of the dot, the ring and the labelled disc. Any CSS colour. */
  color?: string;
  /** Colour of the word on the labelled disc. Left out, it is the page or text colour, whichever reads better. */
  labelColor?: string;
  /** "difference" makes the cursor invert whatever is under it. */
  blend?: "normal" | "difference";
  /** Width of the labelled disc, in pixels. */
  labelSize?: number;
  /** While no real pointer is inside, a ghost pointer visits each marked element in turn. */
  tour?: boolean;
  className?: string;
  /** The area the cursor lives in. Mark elements with data-cursor-label="View" or data-cursor="hug". */
  children?: React.ReactNode;
};

type Mode = "idle" | "label" | "hug";

export function MorphingCursor({
  size = 38,
  lag = 0.12,
  color = "var(--ring, currentColor)",
  labelColor,
  blend = "normal",
  labelSize = 96,
  tour = false,
  className = "",
  children,
}: MorphingCursorProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const dotRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);

  const [enabled, setEnabled] = useState(false);
  const [active, setActive] = useState(false);
  const [mode, setMode] = useState<Mode>("idle");
  const [label, setLabel] = useState("");

  useEffect(() => {
    if (typeof window === "undefined") return;
    const coarse = window.matchMedia("(pointer: coarse)").matches;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setEnabled(!coarse && !reduced);
  }, []);

  useEffect(() => {
    if (!enabled) return;
    const container = containerRef.current;
    if (!container) return;

    let rafId = 0;
    let isVisible = true;
    let isInside = false;
    let keyboardSteppedAside = false;

    const target = { x: 0, y: 0, w: size, h: size, r: 9999 };
    const current = { x: 0, y: 0, w: size, h: size, r: 9999 };
    let lastTime = performance.now();

    const updateTargetFromElement = (el: HTMLElement | null) => {
      const rect = container.getBoundingClientRect();
      if (!el) {
        setMode("idle");
        setLabel("");
        target.w = size;
        target.h = size;
        target.r = 9999;
        return;
      }

      const cursorLabel = el.getAttribute("data-cursor-label");
      const cursorType = el.getAttribute("data-cursor");

      if (cursorLabel) {
        setMode("label");
        setLabel(cursorLabel);
        target.w = labelSize;
        target.h = labelSize;
        target.r = 9999;
      } else if (cursorType === "hug") {
        const elRect = el.getBoundingClientRect();
        const computed = window.getComputedStyle(el);
        const br = parseFloat(computed.borderRadius) || 8;
        setMode("hug");
        setLabel("");
        target.x = elRect.left - rect.left + elRect.width / 2;
        target.y = elRect.top - rect.top + elRect.height / 2;
        target.w = elRect.width + 8;
        target.h = elRect.height + 8;
        target.r = br + 4;
      } else {
        setMode("idle");
        setLabel("");
        target.w = size;
        target.h = size;
        target.r = 9999;
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      keyboardSteppedAside = false;
      const rect = container.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;

      if (!isInside) {
        isInside = true;
        current.x = x;
        current.y = y;
        setActive(true);
      }

      target.x = x;
      target.y = y;

      if (dotRef.current) {
        dotRef.current.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%)`;
      }

      const marked = (e.target as HTMLElement | null)?.closest<HTMLElement>(
        "[data-cursor-label], [data-cursor='hug']"
      );
      updateTargetFromElement(marked);
    };

    const onPointerLeave = () => {
      isInside = false;
      setActive(false);
      setMode("idle");
      setLabel("");
    };

    const onKeyDown = () => {
      keyboardSteppedAside = true;
      setActive(false);
    };

    const observer = new IntersectionObserver(
      ([entry]) => {
        isVisible = entry.isIntersecting;
      },
      { threshold: 0.05 }
    );
    observer.observe(container);

    const onVisibilityChange = () => {
      isVisible = !document.hidden;
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    // Optional tour mode when no real pointer is inside
    let tourTimer: number | undefined;
    let tourIndex = 0;
    const runTour = () => {
      if (!tour || isInside || keyboardSteppedAside || !isVisible) return;
      const targets = Array.from(
        container.querySelectorAll<HTMLElement>("[data-cursor-label], [data-cursor='hug']")
      );
      if (targets.length === 0) return;
      const el = targets[tourIndex % targets.length];
      tourIndex += 1;
      const rect = container.getBoundingClientRect();
      const elRect = el.getBoundingClientRect();
      const x = elRect.left - rect.left + elRect.width / 2;
      const y = elRect.top - rect.top + elRect.height / 2;
      target.x = x;
      target.y = y;
      setActive(true);
      if (dotRef.current) {
        dotRef.current.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%)`;
      }
      updateTargetFromElement(el);
    };

    if (tour) {
      tourTimer = window.setInterval(runTour, 1800);
    }

    const tick = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      if (isVisible && (isInside || (tour && !keyboardSteppedAside))) {
        const alpha = 1 - Math.exp(-dt / Math.max(lag, 0.02));
        current.x += (target.x - current.x) * alpha;
        current.y += (target.y - current.y) * alpha;
        current.w += (target.w - current.w) * alpha;
        current.h += (target.h - current.h) * alpha;
        current.r += (target.r - current.r) * alpha;

        if (ringRef.current) {
          ringRef.current.style.transform = `translate3d(${current.x}px, ${current.y}px, 0) translate(-50%, -50%)`;
          ringRef.current.style.width = `${current.w}px`;
          ringRef.current.style.height = `${current.h}px`;
          ringRef.current.style.borderRadius = `${current.r}px`;
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    container.addEventListener("pointermove", onPointerMove);
    container.addEventListener("pointerleave", onPointerLeave);
    window.addEventListener("keydown", onKeyDown);

    return () => {
      cancelAnimationFrame(rafId);
      if (tourTimer) clearInterval(tourTimer);
      observer.disconnect();
      document.removeEventListener("visibilitychange", onVisibilityChange);
      container.removeEventListener("pointermove", onPointerMove);
      container.removeEventListener("pointerleave", onPointerLeave);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [enabled, lag, labelSize, size, tour]);

  const resolvedLabelColor = labelColor || "var(--background, #ffffff)";

  return (
    <div
      ref={containerRef}
      className={`relative ${enabled && active ? "cursor-none" : ""} ${className}`}
    >
      {children}

      {enabled && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 overflow-hidden"
          style={{
            position: "absolute",
            zIndex: 9999,
            mixBlendMode: blend,
            opacity: active ? 1 : 0,
            transition: "opacity 150ms ease",
          }}
        >
          {/* Trailing ring / labelled disc / hug box */}
          <div
            ref={ringRef}
            className="absolute top-0 left-0 flex items-center justify-center text-xs font-semibold tracking-wide select-none"
            style={{
              width: size,
              height: size,
              borderRadius: 9999,
              border: mode === "label" ? "none" : `1.5px solid ${color}`,
              backgroundColor: mode === "label" ? color : "transparent",
              color: resolvedLabelColor,
            }}
          >
            {mode === "label" ? label : null}
          </div>

          {/* Center dot */}
          <div
            ref={dotRef}
            className="absolute top-0 left-0 rounded-full"
            style={{
              width: 6,
              height: 6,
              backgroundColor: color,
              opacity: mode === "label" ? 0 : 1,
            }}
          />
        </div>
      )}
    </div>
  );
}
