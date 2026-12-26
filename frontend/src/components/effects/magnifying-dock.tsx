"use client";

import React, { useEffect, useRef, useState } from "react";

export type MagnifyingDockItem = {
  /** The accessible name, also shown above the icon. */
  label: string;
  /** The picture: any node, usually an SVG that fills its box. */
  icon: React.ReactNode;
  /** With an address the item is a link; without one it is a button. */
  href?: string;
  /** Called when the item is chosen. */
  onSelect?: () => void;
  /** Marks the item as open, with a dot under it. */
  active?: boolean;
};

export type MagnifyingDockProps = {
  /** The items, left to right. */
  items?: MagnifyingDockItem[];
  /** Icon size at rest, in pixels. Made smaller when the container is too narrow. */
  size?: number;
  /** Icon size under the pointer, in pixels. */
  maxSize?: number;
  /** How far the pointer's pull reaches along the tray, in pixels. */
  reach?: number;
  /** Space between icons, in pixels. */
  gap?: number;
  /** Spring stiffness: higher follows the pointer more tightly. */
  stiffness?: number;
  /** Show each item's label above it when pointed at or focused. */
  labels?: boolean;
  /** Sweep the pull back and forth by itself while nobody is pointing at it. */
  autoplay?: boolean;
  /** Accessible name of the toolbar. */
  label?: string;
  className?: string;
};

const NO_ITEMS: MagnifyingDockItem[] = [];

export function MagnifyingDock({
  items = NO_ITEMS,
  size = 48,
  maxSize = 84,
  reach = 150,
  gap = 8,
  stiffness = 260,
  labels = true,
  autoplay = false,
  label = "Shortcuts",
  className = "",
}: MagnifyingDockProps) {
  const trayRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<(HTMLElement | null)[]>([]);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [focusedIdx, setFocusedIdx] = useState<number | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    if (reducedMotion || items.length === 0) return;
    const tray = trayRef.current;
    if (!tray) return;

    let rafId = 0;
    let isVisible = true;
    let pointerX: number | null = null;
    let lastTime = performance.now();
    let autoPhase = 0;

    const currentSizes = items.map(() => size);
    const velocities = items.map(() => 0);
    const damping = Math.sqrt(stiffness) * 1.6;

    const observer = new IntersectionObserver(
      ([entry]) => {
        isVisible = entry.isIntersecting;
      },
      { threshold: 0.05 }
    );
    observer.observe(tray);

    const onVisibilityChange = () => {
      isVisible = !document.hidden;
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      pointerX = e.clientX;
    };

    const onPointerLeave = () => {
      pointerX = null;
    };

    const tick = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      if (isVisible) {
        let effectiveX = pointerX;

        if (effectiveX === null && focusedIdx !== null) {
          const el = itemRefs.current[focusedIdx];
          if (el) {
            const r = el.getBoundingClientRect();
            effectiveX = r.left + r.width / 2;
          }
        } else if (effectiveX === null && autoplay) {
          const trayRect = tray.getBoundingClientRect();
          autoPhase += dt * 1.4;
          const norm = (Math.sin(autoPhase) + 1) / 2;
          effectiveX = trayRect.left + norm * trayRect.width;
        }

        for (let i = 0; i < items.length; i += 1) {
          const el = itemRefs.current[i];
          if (!el) continue;

          let targetSize = size;
          if (effectiveX !== null) {
            const r = el.getBoundingClientRect();
            const center = r.left + r.width / 2;
            const dist = Math.abs(effectiveX - center);
            if (dist < reach) {
              const influence = Math.cos((dist / reach) * (Math.PI / 2));
              targetSize = size + (maxSize - size) * influence;
            }
          }

          const accel = (targetSize - currentSizes[i]) * stiffness - velocities[i] * damping;
          velocities[i] += accel * dt;
          currentSizes[i] += velocities[i] * dt;

          const clamped = Math.max(size, Math.min(maxSize, currentSizes[i]));
          el.style.width = `${clamped.toFixed(1)}px`;
          el.style.height = `${clamped.toFixed(1)}px`;
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    tray.addEventListener("pointermove", onPointerMove);
    tray.addEventListener("pointerleave", onPointerLeave);

    return () => {
      cancelAnimationFrame(rafId);
      observer.disconnect();
      document.removeEventListener("visibilitychange", onVisibilityChange);
      tray.removeEventListener("pointermove", onPointerMove);
      tray.removeEventListener("pointerleave", onPointerLeave);
    };
  }, [autoplay, focusedIdx, items, maxSize, reach, reducedMotion, size, stiffness]);

  const handleKeyDown = (e: React.KeyboardEvent, idx: number) => {
    if (items.length === 0) return;
    let next = idx;
    if (e.key === "ArrowRight") next = (idx + 1) % items.length;
    else if (e.key === "ArrowLeft") next = (idx - 1 + items.length) % items.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = items.length - 1;
    else return;

    e.preventDefault();
    setActiveIndex(next);
    itemRefs.current[next]?.focus();
  };

  return (
    <div
      ref={trayRef}
      role="toolbar"
      aria-label={label}
      style={{ gap }}
      className={`inline-flex max-w-full items-end rounded-2xl border border-border bg-card px-3 py-2.5 shadow-sm ${className}`}
    >
      {items.map((item, idx) => {
        const showLabel = labels && (hoveredIdx === idx || focusedIdx === idx);
        const commonProps = {
          ref: (el: HTMLElement | null) => {
            itemRefs.current[idx] = el;
          },
          tabIndex: activeIndex === idx ? 0 : -1,
          "aria-label": item.label,
          "aria-current": item.active ? ("page" as const) : undefined,
          onKeyDown: (e: React.KeyboardEvent) => handleKeyDown(e, idx),
          onFocus: () => {
            setActiveIndex(idx);
            setFocusedIdx(idx);
          },
          onBlur: () => setFocusedIdx((prev) => (prev === idx ? null : prev)),
          onMouseEnter: () => setHoveredIdx(idx),
          onMouseLeave: () => setHoveredIdx((prev) => (prev === idx ? null : prev)),
          onClick: () => item.onSelect?.(),
          style: { width: size, height: size },
          className:
            "relative flex shrink-0 items-center justify-center rounded-xl border border-border bg-background text-foreground transition-colors hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        };

        return (
          <div key={`${item.label}-${idx}`} className="relative flex flex-col items-center">
            {showLabel && (
              <span
                role="tooltip"
                className="pointer-events-none absolute -top-8 whitespace-nowrap rounded-md border border-border bg-card px-2 py-0.5 text-xs font-medium text-foreground shadow-sm"
              >
                {item.label}
              </span>
            )}
            {item.href ? (
              <a href={item.href} {...(commonProps as React.AnchorHTMLAttributes<HTMLAnchorElement>)}>
                <span aria-hidden="true" className="flex h-1/2 w-1/2 items-center justify-center">
                  {item.icon}
                </span>
              </a>
            ) : (
              <button
                type="button"
                {...(commonProps as React.ButtonHTMLAttributes<HTMLButtonElement>)}
              >
                <span aria-hidden="true" className="flex h-1/2 w-1/2 items-center justify-center">
                  {item.icon}
                </span>
              </button>
            )}
            {item.active && (
              <span
                aria-hidden="true"
                className="mt-1 h-1.5 w-1.5 rounded-full bg-primary"
              />
            )}
          </div>
        );
      })}
    </div>
  );
}
