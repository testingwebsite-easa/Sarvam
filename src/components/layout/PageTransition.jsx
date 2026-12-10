import { motion, useReducedMotion } from 'framer-motion';

export default function PageTransition({ children }) {
  const prefersReduced = useReducedMotion();

  if (prefersReduced) {
    return <div className="w-full">{children}</div>;
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -10 }}
      transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
      className="relative w-full"
    >
      {/* Brisk gradient curtain accent sweep */}
      <motion.div
        aria-hidden="true"
        initial={{ scaleX: 1 }}
        animate={{ scaleX: 0 }}
        exit={{ scaleX: 1 }}
        transition={{ duration: 0.4, ease: [0.76, 0, 0.24, 1] }}
        style={{ transformOrigin: 'right center' }}
        className="pointer-events-none fixed top-0 right-0 left-0 z-[150] h-1 bg-gradient-to-r from-[#7938FF] via-[#FF287B] to-[#D7FF3F]"
      />
      {children}
    </motion.div>
  );
}
