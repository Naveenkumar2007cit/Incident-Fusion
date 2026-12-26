"use client";

import React, { useEffect, useRef, useState } from "react";

export type HalftoneTideProps = {
  /** Distance between dot centres, in pixels. */
  pitch?: number;
  /** Angle of the dot grid, in degrees. */
  angle?: number;
  /** Size of the bands of light. 1 puts two or three across a hero. */
  waveScale?: number;
  /** How fast the light moves. 1 is a slow tide; 0 holds it still. */
  speed?: number;
  /** How hard the light and dark separate. 1 is soft, 2 is stark. */
  contrast?: number;
  /** Dot colour in the shadows. Any CSS colour. */
  color?: string;
  /** Dot colour at the crest. */
  crestColor?: string;
  /** 1 for a single screen, 2 for a second plate at another angle. */
  screens?: 1 | 2;
  /** Whether the pointer raises a swell under it. */
  pointerSwell?: boolean;
  /** How much the dots shrink behind the centre, where words go, 0 to 1. */
  calm?: number;
  className?: string;
  children?: React.ReactNode;
};

function resolveCssColor(el: HTMLElement, value: string): string {
  const probe = document.createElement("span");
  probe.style.color = value;
  probe.style.display = "none";
  el.appendChild(probe);
  const computed = window.getComputedStyle(probe).color;
  el.removeChild(probe);
  return computed || "currentColor";
}

export function HalftoneTide({
  pitch = 14,
  angle = 28,
  waveScale = 1,
  speed = 1,
  contrast = 1.1,
  color = "var(--primary)",
  crestColor = "var(--ring)",
  screens = 1,
  pointerSwell = true,
  calm = 0.5,
  className = "",
  children,
}: HalftoneTideProps) {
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
    let phase = 0;
    let lastTime = performance.now();
    let pointerX = -9999;
    let pointerY = -9999;

    const shadowCol = resolveCssColor(root, color);
    const crestCol = resolveCssColor(root, crestColor);

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = root.getBoundingClientRect();
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const drawPlate = (
      width: number,
      height: number,
      deg: number,
      t: number,
      plateColor: string,
      alphaScale: number
    ) => {
      const rad = (deg * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      const cx = width / 2;
      const cy = height / 2;
      const diag = Math.hypot(width, height);
      const step = Math.max(6, pitch);
      const maxR = step * 0.44;
      const freq = (0.012 / Math.max(0.2, waveScale));

      ctx.fillStyle = plateColor;

      for (let gx = -diag / 2; gx <= diag / 2; gx += step) {
        for (let gy = -diag / 2; gy <= diag / 2; gy += step) {
          const x = cx + gx * cos - gy * sin;
          const y = cy + gx * sin + gy * cos;

          if (x < -step || x > width + step || y < -step || y > height + step) continue;

          const wave = Math.sin((x * 0.7 + y * 0.7) * freq + t) * 0.5 + 0.5;
          let level = Math.pow(wave, contrast);

          if (pointerSwell && !reducedMotion && pointerX > -1000) {
            const dist = Math.hypot(x - pointerX, y - pointerY);
            if (dist < 140) {
              level = Math.min(1, level + (1 - dist / 140) * 0.55);
            }
          }

          if (calm > 0) {
            const distCenter = Math.hypot((x - cx) / Math.max(1, cx), (y - cy) / Math.max(1, cy));
            const centerMask = Math.min(1, Math.max(0, distCenter * 1.15));
            level *= 1 - calm * (1 - centerMask);
          }

          const r = Math.max(0.4, level * maxR);
          ctx.globalAlpha = (0.18 + level * 0.55) * alphaScale;
          ctx.beginPath();
          ctx.arc(x, y, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    };

    const renderFrame = (t: number) => {
      const rect = root.getBoundingClientRect();
      ctx.clearRect(0, 0, rect.width, rect.height);
      drawPlate(rect.width, rect.height, angle, t, shadowCol, 1);
      if (screens === 2) {
        drawPlate(rect.width, rect.height, angle + 37, t * 0.85 + 1.2, crestCol, 0.75);
      }
    };

    if (reducedMotion || speed === 0) {
      renderFrame(0);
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

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const rect = root.getBoundingClientRect();
      pointerX = e.clientX - rect.left;
      pointerY = e.clientY - rect.top;
    };

    const onPointerLeave = () => {
      pointerX = -9999;
      pointerY = -9999;
    };

    const tick = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      if (isVisible) {
        phase += dt * speed * 1.1;
        renderFrame(phase);
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    window.addEventListener("resize", resize);
    root.addEventListener("pointermove", onPointerMove);
    root.addEventListener("pointerleave", onPointerLeave);

    return () => {
      cancelAnimationFrame(rafId);
      observer.disconnect();
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("resize", resize);
      root.removeEventListener("pointermove", onPointerMove);
      root.removeEventListener("pointerleave", onPointerLeave);
    };
  }, [angle, calm, color, contrast, crestColor, pitch, pointerSwell, reducedMotion, screens, speed, waveScale]);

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
