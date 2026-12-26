"use client";

import React, { useEffect, useRef, useState } from "react";

export type MeteorShowerProps = {
  /** How many meteors are in the cycle. */
  count?: number;
  /** Direction of travel, in degrees: 0 is to the right, 90 is straight down. */
  angle?: number;
  /** How fast they fall. 1 crosses the element in two to seven seconds. */
  speed?: number;
  /** Length of the tail of the nearest meteors, in pixels. */
  tail?: number;
  /** Thickness of the nearest meteors, in pixels. */
  size?: number;
  /** Colour of the tail. Any CSS colour. */
  color?: string;
  /** Colour of the head and its glow. */
  headColor?: string;
  className?: string;
  children?: React.ReactNode;
};

function resolveColor(el: HTMLElement, val: string): string {
  const probe = document.createElement("span");
  probe.style.color = val;
  probe.style.display = "none";
  el.appendChild(probe);
  const c = window.getComputedStyle(probe).color;
  el.removeChild(probe);
  return c || "currentColor";
}

export function MeteorShower({
  count = 20,
  angle = 145,
  speed = 1,
  tail = 180,
  size = 2,
  color = "var(--primary)",
  headColor = "var(--ring)",
  className = "",
  children,
}: MeteorShowerProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [reducedMotion, setReducedMotion] = useState(false);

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
    const canvas = canvasRef.current;
    if (!root || !canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    let isVisible = true;
    let lastTime = performance.now();

    const tailCol = resolveColor(root, color);
    const headCol = resolveColor(root, headColor);

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = root.getBoundingClientRect();
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    // Deterministic placement so SSR and client agree
    const meteors = Array.from({ length: count }, (_, i) => {
      const seed = (i * 9301 + 49297) % 233280;
      const r1 = seed / 233280;
      const r2 = ((i * 4391 + 12345) % 233280) / 233280;
      const depth = 0.4 + r1 * 0.6;
      return {
        x: r1,
        y: r2,
        depth,
      };
    });

    const rad = (angle * Math.PI) / 180;
    const dx = Math.cos(rad);
    const dy = Math.sin(rad);

    const drawFrame = (dt: number) => {
      const rect = root.getBoundingClientRect();
      const w = rect.width;
      const h = rect.height;
      ctx.clearRect(0, 0, w, h);

      for (const m of meteors) {
        if (!reducedMotion && dt > 0) {
          const vel = (180 * speed * m.depth) / Math.max(1, w);
          m.x = (m.x + dx * vel * dt + 1.2) % 1.2;
          m.y = (m.y + dy * vel * dt + 1.2) % 1.2;
        }

        const hx = m.x * w;
        const hy = m.y * h;
        const len = tail * m.depth;
        const tx = hx - dx * len;
        const ty = hy - dy * len;

        const grad = ctx.createLinearGradient(tx, ty, hx, hy);
        grad.addColorStop(0, "transparent");
        grad.addColorStop(1, tailCol);

        ctx.strokeStyle = grad;
        ctx.lineWidth = Math.max(0.75, size * m.depth);
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(hx, hy);
        ctx.stroke();

        ctx.fillStyle = headCol;
        ctx.beginPath();
        ctx.arc(hx, hy, Math.max(1, size * m.depth * 0.9), 0, Math.PI * 2);
        ctx.fill();
      }
    };

    if (reducedMotion) {
      drawFrame(0);
      return;
    }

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
      if (isVisible) drawFrame(dt);
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    window.addEventListener("resize", resize);

    return () => {
      cancelAnimationFrame(rafId);
      observer.disconnect();
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("resize", resize);
    };
  }, [angle, color, count, headColor, reducedMotion, size, speed, tail]);

  return (
    <div
      ref={rootRef}
      className={`relative overflow-hidden bg-background text-foreground ${className}`}
    >
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full"
      />
      <div className="relative z-10">{children}</div>
    </div>
  );
}
