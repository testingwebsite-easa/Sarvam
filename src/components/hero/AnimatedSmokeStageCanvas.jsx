import { useEffect, useRef } from 'react';

function createSmokePuff(width, height, initial = true) {
  const fromCenter = Math.random() < 0.55;
  const x = fromCenter
    ? width * (0.2 + Math.random() * 0.6)
    : Math.random() < 0.5
    ? width * (0.04 + Math.random() * 0.28)
    : width * (0.68 + Math.random() * 0.28);

  const radius = Math.max(width, height) * (0.14 + Math.random() * 0.2);
  const y = initial
    ? height * (0.25 + Math.random() * 0.85)
    : height + radius * 0.45 + Math.random() * 60;

  return {
    x,
    y,
    radius,
    vx: (Math.random() - 0.5) * 14,
    vy: -(10 + Math.random() * 18),
    driftPhase: Math.random() * Math.PI * 2,
    driftSpeed: 0.3 + Math.random() * 0.45,
    driftAmp: 8 + Math.random() * 16,
    scalePhase: Math.random() * Math.PI * 2,
    baseAlpha: 0.055 + Math.random() * 0.065,
    hueShift: Math.random(),
  };
}

function createWispStrand(width, height, idx, total) {
  const side = idx % 2 === 0 ? -1 : 1;
  const spread = (idx / Math.max(1, total - 1)) * 0.88 + 0.06;
  return {
    baseX: width * spread,
    side,
    amp: 26 + Math.random() * 44,
    freq: 0.004 + Math.random() * 0.004,
    speed: 0.35 + Math.random() * 0.45,
    phase: Math.random() * Math.PI * 2,
    thickness: 16 + Math.random() * 28,
    alpha: 0.04 + Math.random() * 0.045,
    heightFactor: 0.45 + Math.random() * 0.45,
  };
}

export default function AnimatedSmokeStageCanvas({ prefersReduced = false }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return undefined;

    let width = 0;
    let height = 0;
    let dpr = 1;
    let puffs = [];
    let wisps = [];
    let rafId = 0;
    let lastTime = performance.now();
    let isVisible = true;
    let isInViewport = true;

    const syncSize = () => {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      width = rect.width;
      height = rect.height;
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const puffCount = width < 640 ? 18 : 28;
      const wispCount = width < 640 ? 8 : 14;
      puffs = Array.from({ length: puffCount }, () => createSmokePuff(width, height, true));
      wisps = Array.from({ length: wispCount }, (_, i) =>
        createWispStrand(width, height, i, wispCount)
      );
    };

    const drawFrame = (dt, elapsedSec) => {
      ctx.clearRect(0, 0, width, height);
      ctx.globalCompositeOperation = 'screen';

      // Soft rising volumetric smoke clouds
      for (let i = 0; i < puffs.length; i++) {
        const p = puffs[i];
        if (!prefersReduced) {
          p.driftPhase += p.driftSpeed * dt;
          p.scalePhase += dt * 0.35;
          p.x += (p.vx + Math.sin(p.driftPhase) * p.driftAmp) * dt;
          p.y += p.vy * dt;

          if (p.y < -p.radius * 0.9) {
            puffs[i] = createSmokePuff(width, height, false);
            continue;
          }
        }

        const ny = Math.max(0, Math.min(1, p.y / (height || 1)));
        const verticalFade =
          ny < 0.18 ? ny / 0.18 : ny > 0.92 ? Math.max(0, (1 - ny) / 0.08) : 1;
        const alpha = p.baseAlpha * verticalFade;
        if (alpha <= 0.003) continue;

        const r = p.radius * (1 + Math.sin(p.scalePhase) * 0.08);
        const grad = ctx.createRadialGradient(p.x, p.y, r * 0.05, p.x, p.y, r);
        const tint =
          p.hueShift > 0.55
            ? `rgba(176, 118, 232, ${alpha.toFixed(3)})`
            : `rgba(136, 78, 198, ${alpha.toFixed(3)})`;
        grad.addColorStop(0, tint);
        grad.addColorStop(0.45, `rgba(98, 44, 152, ${(alpha * 0.52).toFixed(3)})`);
        grad.addColorStop(1, 'rgba(20, 6, 36, 0)');

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Silky curling stage-smoke ribbons rising from the bottom floor
      for (let i = 0; i < wisps.length; i++) {
        const w = wisps[i];
        const phase = prefersReduced ? w.phase : w.phase + elapsedSec * w.speed;
        const startY = height * 1.02;
        const endY = height * (1 - w.heightFactor);
        const steps = 14;

        ctx.save();
        ctx.beginPath();
        for (let s = 0; s <= steps; s++) {
          const t = s / steps;
          const y = startY + (endY - startY) * t;
          const sway =
            Math.sin(t * 5.2 + phase) * w.amp * (0.4 + t * 0.9) +
            Math.cos(t * 2.4 - phase * 0.7) * (w.amp * 0.35);
          const x = w.baseX + sway * w.side;
          if (s === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }

        const ribbonGrad = ctx.createLinearGradient(0, startY, 0, endY);
        ribbonGrad.addColorStop(0, `rgba(218, 184, 255, ${(w.alpha * 1.45).toFixed(3)})`);
        ribbonGrad.addColorStop(0.5, `rgba(154, 96, 218, ${w.alpha.toFixed(3)})`);
        ribbonGrad.addColorStop(1, 'rgba(60, 20, 110, 0)');

        ctx.strokeStyle = ribbonGrad;
        ctx.lineWidth = w.thickness;
        ctx.lineCap = 'round';
        ctx.filter = 'blur(12px)';
        ctx.stroke();
        ctx.restore();
      }

      ctx.globalCompositeOperation = 'source-over';
    };

    syncSize();

    if (prefersReduced) {
      drawFrame(0, 0);
      return undefined;
    }

    const resizeObserver = new ResizeObserver(syncSize);
    resizeObserver.observe(canvas);

    const intersectionObserver = new IntersectionObserver(
      (entries) => {
        isInViewport = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.02 }
    );
    intersectionObserver.observe(canvas);

    const onVisibilityChange = () => {
      isVisible = !document.hidden;
      lastTime = performance.now();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    const loop = (now) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      if (isVisible && isInViewport && width > 0 && height > 0) {
        drawFrame(dt, now / 1000);
      }
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [prefersReduced]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full"
    />
  );
}
