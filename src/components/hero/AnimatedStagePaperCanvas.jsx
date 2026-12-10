import { useEffect, useRef } from 'react';

const PAPER_PALETTE = [
  { base: [255, 232, 152], shadow: [176, 120, 42], glint: [255, 250, 224] }, // Champagne gold
  { base: [248, 198, 72], shadow: [152, 92, 34], glint: [255, 244, 196] },   // Warm foil gold
  { base: [232, 162, 54], shadow: [118, 64, 48], glint: [255, 228, 158] },   // Amber bronze
  { base: [255, 214, 118], shadow: [132, 82, 116], glint: [255, 248, 220] }, // Purple-reflected gold
  { base: [214, 146, 255], shadow: [86, 44, 148], glint: [248, 224, 255] },  // Stage-violet rimmed foil
];

function computeSpotlightFactor(nx, ny) {
  // Matches the 3 warm overhead spotlights at ~42%, ~50%, ~60% & ~76% in the hero stage photo
  const coneWidth = 0.11 + ny * 0.24;
  const beam1 = Math.exp(-Math.pow((nx - 0.42) / coneWidth, 2));
  const beam2 = Math.exp(-Math.pow((nx - 0.52) / coneWidth, 2));
  const beam3 = Math.exp(-Math.pow((nx - 0.62) / coneWidth, 2));
  const beam4 = 0.72 * Math.exp(-Math.pow((nx - 0.78) / (coneWidth * 1.1), 2));
  const combined = Math.min(1, Math.max(beam1, beam2, beam3, beam4));
  const verticalAttenuation = 1 - ny * 0.28;
  return 0.48 + 0.52 * combined * verticalAttenuation;
}

function createPaperPiece(width, height, randomY = true) {
  const roll = Math.random();
  const layer = roll < 0.48 ? 'far' : roll < 0.88 ? 'mid' : 'near';

  let w;
  let h;
  let speedY;
  let alpha;

  if (layer === 'far') {
    w = 3 + Math.random() * 4.5;
    h = 2 + Math.random() * 3.5;
    speedY = 18 + Math.random() * 20;
    alpha = 0.36 + Math.random() * 0.32;
  } else if (layer === 'mid') {
    w = 6 + Math.random() * 8;
    h = 3.5 + Math.random() * 5;
    speedY = 30 + Math.random() * 28;
    alpha = 0.56 + Math.random() * 0.34;
  } else {
    // Near foreground ribbons — biased toward outer edges like the photo's foreground confetti
    w = 12 + Math.random() * 12;
    h = 5.5 + Math.random() * 6.5;
    speedY = 48 + Math.random() * 34;
    alpha = 0.44 + Math.random() * 0.28;
  }

  let x = Math.random() * width;
  if (layer === 'near' && Math.random() < 0.72) {
    x = Math.random() < 0.5 ? Math.random() * width * 0.16 : width * (0.84 + Math.random() * 0.16);
  }

  const paletteIdx = Math.random() < 0.88
    ? Math.floor(Math.random() * 4)
    : 4;

  return {
    layer,
    x,
    y: randomY ? Math.random() * height : -24 - Math.random() * 60,
    w,
    h,
    speedY,
    vx: (Math.random() - 0.5) * 14,
    swayPhase: Math.random() * Math.PI * 2,
    swaySpeed: 1.1 + Math.random() * 1.6,
    swayAmp: (layer === 'far' ? 10 : layer === 'mid' ? 20 : 28) + Math.random() * 14,
    tilt: Math.random() * Math.PI * 2,
    tiltSpeed: (Math.random() > 0.5 ? 1 : -1) * (1.8 + Math.random() * 2.8),
    spin: Math.random() * Math.PI * 2,
    spinSpeed: (Math.random() - 0.5) * 1.8,
    curl: (Math.random() - 0.5) * 0.38,
    palette: PAPER_PALETTE[paletteIdx],
    alpha,
  };
}

export default function AnimatedStagePaperCanvas({ prefersReduced = false }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return undefined;

    let width = 0;
    let height = 0;
    let dpr = 1;
    let pieces = [];
    let rafId = 0;
    let lastTime = performance.now();
    let isVisible = true;
    let isInViewport = true;

    const pointer = { x: -9999, y: -9999, vx: 0, vy: 0, active: false };

    const syncSize = () => {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      width = rect.width;
      height = rect.height;
      dpr = Math.min(window.devicePixelRatio || 1, 1.75);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const targetCount = width < 640 ? 48 : width < 1024 ? 72 : 96;
      if (pieces.length === 0) {
        pieces = Array.from({ length: targetCount }, () => createPaperPiece(width, height, true));
      } else if (pieces.length !== targetCount) {
        while (pieces.length < targetCount) {
          pieces.push(createPaperPiece(width, height, true));
        }
        if (pieces.length > targetCount) {
          pieces.length = targetCount;
        }
      }
    };

    const drawFrame = (dt, elapsedSec) => {
      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < pieces.length; i++) {
        const p = pieces[i];

        if (!prefersReduced) {
          p.swayPhase += p.swaySpeed * dt;
          p.tilt += p.tiltSpeed * dt;
          p.spin += p.spinSpeed * dt;

          const swayVx = Math.cos(p.swayPhase) * p.swayAmp;
          p.x += (p.vx + swayVx) * dt;
          p.y += p.speedY * dt;

          // Subtle cursor air-current deflection on fine pointer devices
          if (pointer.active) {
            const dx = p.x - pointer.x;
            const dy = p.y - pointer.y;
            const distSq = dx * dx + dy * dy;
            if (distSq < 18000 && distSq > 1) {
              const influence = (1 - distSq / 18000) * (p.layer === 'near' ? 1.4 : 0.8);
              p.x += (pointer.vx * 0.14 + (dx / Math.sqrt(distSq)) * 24) * influence * dt;
              p.y += pointer.vy * 0.08 * influence * dt;
            }
          }

          if (p.y > height + 28) {
            pieces[i] = createPaperPiece(width, height, false);
            continue;
          }
          if (p.x < -36) p.x = width + 32;
          else if (p.x > width + 36) p.x = -32;
        }

        const nx = Math.max(0, Math.min(1, p.x / (width || 1)));
        const ny = Math.max(0, Math.min(1, p.y / (height || 1)));

        // Smoothly fade near the bottom edge so paper settles naturally into the glittering floor
        const bottomFade = ny > 0.78 ? Math.max(0, 1 - (ny - 0.78) / 0.22) : 1;
        const topFade = ny < 0.04 ? ny / 0.04 : 1;
        const spot = computeSpotlightFactor(nx, ny);

        // 3D paper flip projection
        const flipCos = Math.cos(p.tilt);
        const absFlip = Math.abs(flipCos);
        const scaleY = 0.16 + 0.84 * absFlip;

        // Specular flash when foil catches the stage spotlight
        const specular = absFlip > 0.78 ? ((absFlip - 0.78) / 0.22) * spot : 0;
        const [br, bg, bb] = flipCos >= 0 ? p.palette.base : p.palette.shadow;
        const [gr, gg, gb] = p.palette.glint;

        const r = Math.round((br * spot) + (gr - br * spot) * specular * 0.75);
        const g = Math.round((bg * spot) + (gg - bg * spot) * specular * 0.75);
        const b = Math.round((bb * spot) + (gb - bb * spot) * specular * 0.75);

        const finalAlpha = Math.min(0.95, p.alpha * (0.62 + 0.45 * spot) * bottomFade * topFade);
        if (finalAlpha <= 0.01) continue;

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.spin + Math.sin(elapsedSec * 0.6 + p.swayPhase) * 0.12);
        ctx.scale(1, scaleY);

        if (p.layer === 'near') {
          ctx.shadowColor = `rgba(${gr}, ${gg}, ${gb}, ${0.35 * spot})`;
          ctx.shadowBlur = 8;
        } else if (specular > 0.45) {
          ctx.shadowColor = `rgba(${gr}, ${gg}, ${gb}, ${0.42 * specular})`;
          ctx.shadowBlur = 6;
        }

        ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${finalAlpha.toFixed(3)})`;

        // Curved ribbon-like paper rectangle (subtle twist silhouette)
        const hw = p.w * 0.5;
        const hh = p.h * 0.5;
        const twistOffset = p.curl * p.h;
        ctx.beginPath();
        ctx.moveTo(-hw, -hh);
        ctx.quadraticCurveTo(0, -hh + twistOffset, hw, -hh * 0.9);
        ctx.lineTo(hw * 0.94, hh);
        ctx.quadraticCurveTo(0, hh + twistOffset, -hw * 0.94, hh * 0.9);
        ctx.closePath();
        ctx.fill();

        ctx.restore();
      }

      // Gently decay pointer velocity
      pointer.vx *= 0.88;
      pointer.vy *= 0.88;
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

    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    const onPointerMove = (e) => {
      const rect = canvas.getBoundingClientRect();
      const nx = e.clientX - rect.left;
      const ny = e.clientY - rect.top;
      if (pointer.active) {
        pointer.vx = Math.max(-180, Math.min(180, (nx - pointer.x) * 4));
        pointer.vy = Math.max(-180, Math.min(180, (ny - pointer.y) * 4));
      }
      pointer.x = nx;
      pointer.y = ny;
      pointer.active = nx >= 0 && nx <= rect.width && ny >= 0 && ny <= rect.height;
    };
    if (finePointer) {
      window.addEventListener('pointermove', onPointerMove, { passive: true });
    }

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
      if (finePointer) {
        window.removeEventListener('pointermove', onPointerMove);
      }
    };
  }, [prefersReduced]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full mix-blend-screen"
    />
  );
}
