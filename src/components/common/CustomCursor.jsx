import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'framer-motion';

export default function CustomCursor() {
  const prefersReduced = useReducedMotion();
  const [enabled, setEnabled] = useState(false);
  const [cursorLabel, setCursorLabel] = useState('');
  const [variant, setVariant] = useState('default');
  const [visible, setVisible] = useState(false);

  const ringRef = useRef(null);
  const dotRef = useRef(null);
  const pos = useRef({ x: -100, y: -100, tx: -100, ty: -100 });

  useEffect(() => {
    if (prefersReduced) return;
    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
    if (!finePointer.matches) return;

    setEnabled(true);
    document.body.classList.add('custom-cursor-active');

    let rafId = 0;

    const handleMove = (e) => {
      pos.current.tx = e.clientX;
      pos.current.ty = e.clientY;
      setVisible(true);

      const target = e.target?.closest?.('[data-cursor], a, button, [role="button"], input, select, textarea');
      if (target) {
        const customText = target.getAttribute('data-cursor');
        if (customText) {
          setCursorLabel(customText);
          setVariant('label');
        } else {
          setCursorLabel('');
          setVariant('pointer');
        }
      } else {
        setCursorLabel('');
        setVariant('default');
      }
    };

    const handleLeave = () => setVisible(false);

    const tick = () => {
      pos.current.x += (pos.current.tx - pos.current.x) * 0.18;
      pos.current.y += (pos.current.ty - pos.current.y) * 0.18;

      if (ringRef.current) {
        ringRef.current.style.transform = `translate3d(${pos.current.x}px, ${pos.current.y}px, 0) translate(-50%, -50%)`;
      }
      if (dotRef.current) {
        dotRef.current.style.transform = `translate3d(${pos.current.tx}px, ${pos.current.ty}px, 0) translate(-50%, -50%)`;
      }
      rafId = requestAnimationFrame(tick);
    };

    window.addEventListener('pointermove', handleMove, { passive: true });
    document.addEventListener('mouseleave', handleLeave);
    rafId = requestAnimationFrame(tick);

    return () => {
      document.body.classList.remove('custom-cursor-active');
      window.removeEventListener('pointermove', handleMove);
      document.removeEventListener('mouseleave', handleLeave);
      cancelAnimationFrame(rafId);
    };
  }, [prefersReduced]);

  if (!enabled) return null;

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none fixed inset-0 z-[9990] transition-opacity duration-200 ${
        visible ? 'opacity-100' : 'opacity-0'
      }`}
    >
      <div
        ref={ringRef}
        className={`fixed top-0 left-0 flex items-center justify-center rounded-full transition-[width,height,background-color,border-color] duration-200 will-change-transform ${
          variant === 'label'
            ? 'h-16 w-16 border border-[#D7FF3F] bg-[#09090F]/90 backdrop-blur-md'
            : variant === 'pointer'
            ? 'h-11 w-11 border border-[#FF287B] bg-[#FF287B]/15'
            : 'h-8 w-8 border border-[#FFF4E4]/45 bg-transparent'
        }`}
      >
        {variant === 'label' && cursorLabel ? (
          <span className="font-mono-tech text-[10px] font-bold tracking-wider text-[#D7FF3F] uppercase">
            {cursorLabel}
          </span>
        ) : null}
      </div>
      <div
        ref={dotRef}
        className={`fixed top-0 left-0 h-1.5 w-1.5 rounded-full bg-[#D7FF3F] transition-transform duration-100 will-change-transform ${
          variant === 'label' ? 'scale-0' : 'scale-100'
        }`}
      />
    </div>
  );
}
