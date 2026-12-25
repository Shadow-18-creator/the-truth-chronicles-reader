import { useEffect, useRef } from "react";

type Mote = {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  alpha: number;
  phase: number;
};

const MOTE_COUNT = 34;

/**
 * Lazy-loaded Astral Mode backdrop:
 * - Layered drifting blue/indigo nebulas (pure CSS GPU transform/opacity)
 * - Subtle rotating arcane compass ring (inline SVG)
 * - Lightweight gold dust motes (<canvas>, auto-pauses when tab is hidden)
 */
export function AstralAtmosphere() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let rafId = 0;
    let running = document.visibilityState === "visible";

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();

    const motes: Mote[] = Array.from({ length: MOTE_COUNT }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      r: Math.random() * 1.9 + 0.6,
      vx: (Math.random() - 0.5) * 0.22,
      vy: -(Math.random() * 0.28 + 0.08),
      alpha: Math.random() * 0.45 + 0.2,
      phase: Math.random() * Math.PI * 2,
    }));

    const draw = (t: number) => {
      if (!running) return;
      ctx.clearRect(0, 0, width, height);

      for (const m of motes) {
        m.x += m.vx + Math.sin(t * 0.0005 + m.phase) * 0.08;
        m.y += m.vy;

        if (m.y < -10) {
          m.y = height + 10;
          m.x = Math.random() * width;
        }
        if (m.x < -10) m.x = width + 10;
        if (m.x > width + 10) m.x = -10;

        const twinkle = 0.65 + 0.35 * Math.sin(t * 0.0018 + m.phase);
        const a = m.alpha * twinkle;

        const grad = ctx.createRadialGradient(m.x, m.y, 0, m.x, m.y, m.r * 3.5);
        grad.addColorStop(0, `rgba(244, 208, 111, ${a})`);
        grad.addColorStop(0.5, `rgba(218, 173, 76, ${a * 0.35})`);
        grad.addColorStop(1, "rgba(218, 173, 76, 0)");

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.r * 3.5, 0, Math.PI * 2);
        ctx.fill();
      }

      rafId = window.requestAnimationFrame(draw);
    };

    const onVisibility = () => {
      running = document.visibilityState === "visible";
      if (running) {
        rafId = window.requestAnimationFrame(draw);
      } else {
        window.cancelAnimationFrame(rafId);
      }
    };

    window.addEventListener("resize", resize);
    document.addEventListener("visibilitychange", onVisibility);
    if (running) rafId = window.requestAnimationFrame(draw);

    return () => {
      running = false;
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden select-none"
    >
      {/* Drifting deep-blue & gold nebula washes */}
      <div className="astral-nebula astral-nebula-1" />
      <div className="astral-nebula astral-nebula-2" />
      <div className="astral-nebula astral-nebula-3" />

      {/* Subtle rotating arcane astrolabe watermark */}
      <svg
        viewBox="0 0 400 400"
        className="astral-astrolabe absolute -right-28 top-1/4 h-[520px] w-[520px] opacity-[0.07]"
        fill="none"
      >
        <circle cx="200" cy="200" r="185" stroke="currentColor" strokeWidth="0.7" />
        <circle
          cx="200"
          cy="200"
          r="150"
          stroke="currentColor"
          strokeWidth="0.6"
          strokeDasharray="4 6"
        />
        <circle cx="200" cy="200" r="105" stroke="currentColor" strokeWidth="0.7" />
        <line x1="200" y1="5" x2="200" y2="395" stroke="currentColor" strokeWidth="0.4" />
        <line x1="5" y1="200" x2="395" y2="200" stroke="currentColor" strokeWidth="0.4" />
        <polygon points="200,25 225,200 200,375 175,200" stroke="currentColor" strokeWidth="0.6" />
        <polygon points="25,200 200,175 375,200 200,225" stroke="currentColor" strokeWidth="0.6" />
      </svg>

      {/* Gold dust motes */}
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
    </div>
  );
}
export default AstralAtmosphere;
