"use client";

import React, { useEffect, useRef, useState } from "react";

export type MagneticPullProps = {
  /** How far the control follows the pointer: 0 is not at all, 1 is all the way. */
  strength?: number;
  /** How far outside the control the pull starts, in pixels. */
  reach?: number;
  /** Spring stiffness. Higher is quicker and tighter. */
  stiffness?: number;
  /** Spring damping. Lower overshoots and wobbles more. */
  damping?: number;
  /** Extra travel of the element marked data-pull-inner, as a share of the shell's. */
  inner?: number;
  className?: string;
  children?: React.ReactNode;
};

export function MagneticPull({
  strength = 0.35,
  reach = 60,
  stiffness = 180,
  damping = 14,
  inner = 0.4,
  className = "",
  children,
}: MagneticPullProps) {
  const shellRef = useRef<HTMLDivElement>(null);
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const coarse = window.matchMedia("(pointer: coarse)").matches;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setEnabled(!coarse && !reduced);
  }, []);

  useEffect(() => {
    if (!enabled) return;
    const shell = shellRef.current;
    if (!shell) return;

    let rafId = 0;
    let isVisible = true;
    let targetX = 0;
    let targetY = 0;
    let posX = 0;
    let posY = 0;
    let velX = 0;
    let velY = 0;
    let lastTime = performance.now();

    const observer = new IntersectionObserver(
      ([entry]) => {
        isVisible = entry.isIntersecting;
      },
      { threshold: 0.05 }
    );
    observer.observe(shell);

    const onVisibilityChange = () => {
      isVisible = !document.hidden;
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || !isVisible) return;
      const rect = shell.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;

      const dx = e.clientX - cx;
      const dy = e.clientY - cy;

      const halfW = rect.width / 2 + reach;
      const halfH = rect.height / 2 + reach;

      if (Math.abs(dx) <= halfW && Math.abs(dy) <= halfH) {
        targetX = dx * strength;
        targetY = dy * strength;
      } else {
        targetX = 0;
        targetY = 0;
      }
    };

    const tick = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      if (isVisible) {
        const ax = (targetX - posX) * stiffness - velX * damping;
        const ay = (targetY - posY) * stiffness - velY * damping;

        velX += ax * dt;
        velY += ay * dt;
        posX += velX * dt;
        posY += velY * dt;

        shell.style.transform = `translate3d(${posX.toFixed(2)}px, ${posY.toFixed(2)}px, 0)`;

        const innerEl = shell.querySelector<HTMLElement>("[data-pull-inner]");
        if (innerEl) {
          innerEl.style.transform = `translate3d(${(posX * inner).toFixed(2)}px, ${(
            posY * inner
          ).toFixed(2)}px, 0)`;
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    window.addEventListener("pointermove", onPointerMove);

    return () => {
      cancelAnimationFrame(rafId);
      observer.disconnect();
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("pointermove", onPointerMove);
      shell.style.transform = "";
      const innerEl = shell.querySelector<HTMLElement>("[data-pull-inner]");
      if (innerEl) innerEl.style.transform = "";
    };
  }, [damping, enabled, inner, reach, stiffness, strength]);

  return (
    <div ref={shellRef} className={`inline-block will-change-transform ${className}`}>
      {children}
    </div>
  );
}
