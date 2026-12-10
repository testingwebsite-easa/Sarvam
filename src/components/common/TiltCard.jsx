import { useRef, useState } from 'react';
import { useReducedMotion } from 'framer-motion';

export default function TiltCard({ children, className = '', maxTilt = 7, ...props }) {
  const ref = useRef(null);
  const prefersReduced = useReducedMotion();
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, gx: 50, gy: 50, hovering: false });

  const handlePointerMove = (e) => {
    if (prefersReduced || !ref.current) return;
    if (!window.matchMedia('(hover: hover)').matches) return;
    const rect = ref.current.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    const ry = (px - 0.5) * maxTilt * 2;
    const rx = -(py - 0.5) * maxTilt * 2;
    setTilt({
      rx,
      ry,
      gx: px * 100,
      gy: py * 100,
      hovering: true,
    });
  };

  const handlePointerLeave = () => {
    setTilt({ rx: 0, ry: 0, gx: 50, gy: 50, hovering: false });
  };

  return (
    <div
      ref={ref}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      style={{
        transform: prefersReduced
          ? undefined
          : `perspective(1000px) rotateX(${tilt.rx.toFixed(2)}deg) rotateY(${tilt.ry.toFixed(2)}deg)`,
        transition: tilt.hovering ? 'transform 0.1s ease-out' : 'transform 0.5s cubic-bezier(0.22, 1, 0.36, 1)',
      }}
      className={`relative overflow-hidden ${className}`}
      {...props}
    >
      {!prefersReduced && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-10 transition-opacity duration-300"
          style={{
            opacity: tilt.hovering ? 1 : 0,
            background: `radial-gradient(circle 280px at ${tilt.gx}% ${tilt.gy}%, rgba(255,255,255,0.11), transparent 72%)`,
          }}
        />
      )}
      {children}
    </div>
  );
}
