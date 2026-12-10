import { useEffect, useRef, useState } from 'react';
import { motion, useInView, useReducedMotion } from 'framer-motion';

export default function SplitText({
  text,
  as: Tag = 'h2',
  className = '',
  mode = 'words', // words | chars
  delay = 0,
  stagger = 0.04,
}) {
  const prefersReduced = useReducedMotion();
  const containerRef = useRef(null);
  const inView = useInView(containerRef, { once: true, amount: 0.05 });
  const [revealed, setRevealed] = useState(Boolean(prefersReduced));

  useEffect(() => {
    if (inView || prefersReduced) {
      setRevealed(true);
      return;
    }
    // Safety check in case programmatic scroll jumps past the heading
    const checkPosition = () => {
      if (!containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      if (rect.top < window.innerHeight * 0.96) {
        setRevealed(true);
      }
    };
    checkPosition();
    window.addEventListener('scroll', checkPosition, { passive: true });
    return () => window.removeEventListener('scroll', checkPosition);
  }, [inView, prefersReduced]);

  if (prefersReduced) {
    return <Tag className={className}>{text}</Tag>;
  }

  const parts = mode === 'chars' ? Array.from(text) : text.split(' ');

  return (
    <Tag ref={containerRef} className={className} aria-label={text}>
      {parts.map((part, idx) => (
        <span key={`${part}-${idx}`} className="inline-block overflow-hidden align-top">
          <motion.span
            className="inline-block"
            initial={{ y: '55%', opacity: 0 }}
            animate={revealed ? { y: '0%', opacity: 1 } : { y: '55%', opacity: 0 }}
            transition={{
              duration: 0.55,
              delay: delay + idx * stagger,
              ease: [0.16, 1, 0.3, 1],
            }}
          >
            {part === ' ' ? '\u00A0' : part}
          </motion.span>
          {mode === 'words' && idx < parts.length - 1 ? '\u00A0' : null}
        </span>
      ))}
    </Tag>
  );
}
