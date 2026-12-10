import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowLeft, Compass } from 'lucide-react';
import RouteMeta from '../components/common/RouteMeta';
import PageTransition from '../components/layout/PageTransition';
import MagneticButton from '../components/common/MagneticButton';
import { KolamChakraMotif } from '../components/hero/CulturalChaosMotifs';

export default function NotFoundPage() {
  const prefersReduced = useReducedMotion();

  return (
    <PageTransition>
      <RouteMeta
        title="404 — Stage Not Found"
        description="The requested SARVAM 2027 festival route could not be found."
      />

      <section className="relative z-10 flex min-h-[82vh] flex-col items-center justify-center overflow-hidden px-4 pt-28 pb-16 text-center">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-1/2 -z-10 w-[340px] -translate-x-1/2 -translate-y-1/2 opacity-30 sm:w-[460px]"
        >
          <KolamChakraMotif className="h-full w-full" />
        </div>

        <motion.span
          initial={prefersReduced ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="font-mono-tech bg-[#FF287B] px-3 py-1 text-xs font-bold tracking-widest text-[#09090F] uppercase"
        >
          Backstage Error // Stage Off Air
        </motion.span>

        <motion.h1
          initial={prefersReduced ? false : { scale: 0.9, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
          className="font-display mt-4 text-[clamp(5.5rem,24vw,14rem)] leading-[0.82] font-extrabold tracking-tighter text-gradient-chaos select-none"
        >
          404
        </motion.h1>

        <p className="font-editorial mt-3 text-2xl italic text-[#FFF4E4] sm:text-4xl">
          This spotlight points to an empty stage.
        </p>
        <p className="mt-2 max-w-md text-sm text-[#B6AEBD]">
          The route you tried to reach does not exist in the SARVAM 2027 festival portal.
        </p>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
          <MagneticButton
            as={Link}
            to="/"
            className="inline-flex min-h-[50px] items-center gap-2 bg-[#D7FF3F] px-7 py-3.5 font-display text-xs font-extrabold tracking-wider text-[#09090F] uppercase hover:bg-[#FFF4E4]"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Return To Home</span>
          </MagneticButton>

          <Link
            to="/events"
            className="inline-flex min-h-[50px] items-center gap-2 border border-[#FFF4E4]/25 bg-[#11111B] px-6 py-3.5 font-display text-xs font-bold tracking-wider text-[#FFF4E4] uppercase hover:border-[#D7FF3F] hover:text-[#D7FF3F]"
          >
            <Compass className="h-4 w-4 text-[#D7FF3F]" />
            <span>Browse Events</span>
          </Link>
        </div>
      </section>
    </PageTransition>
  );
}
