import React, { Suspense, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useReducedMotion } from 'framer-motion';
import { ArrowUpRight, Compass, RotateCcw } from 'lucide-react';
import ErrorBoundary from '../common/ErrorBoundary';
import MagneticButton from '../common/MagneticButton';
import AnimatedSmokeStageCanvas from './AnimatedSmokeStageCanvas';

const HeroStageCanvas = React.lazy(() => import('../three/HeroStageCanvas'));

function FallbackSmokeStage({ prefersReduced }) {
  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden bg-[#06020C]">
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 85% 65% at 50% 62%, rgba(92, 30, 148, 0.58) 0%, rgba(44, 12, 74, 0.72) 48%, rgba(8, 2, 16, 0.98) 100%)',
        }}
      />
      <AnimatedSmokeStageCanvas prefersReduced={prefersReduced} />
      <p
        aria-hidden="true"
        className="font-display relative z-10 bg-clip-text px-4 text-center text-[clamp(3.15rem,10.5vw,7.25rem)] leading-[0.98] font-extrabold tracking-[-0.02em] text-transparent uppercase select-none"
        style={{
          backgroundImage:
            'linear-gradient(180deg, #FFF9C4 0%, #FFE047 26%, #E6A100 54%, #FFF18A 74%, #B57300 100%)',
          filter:
            'drop-shadow(0 12px 26px rgba(0, 0, 0, 0.85)) drop-shadow(0 0 36px rgba(255, 210, 63, 0.28))',
        }}
      >
        SARVAM &apos;27
      </p>
    </div>
  );
}

export default function CulturalChaosHero() {
  const prefersReduced = useReducedMotion();
  const sectionRef = useRef(null);
  const pointerRef = useRef({ x: 0, y: 0 });
  const [introStartMs, setIntroStartMs] = useState(() =>
    prefersReduced ? performance.now() - 12000 : performance.now()
  );
  const [hudVisible, setHudVisible] = useState(() => Boolean(prefersReduced));

  useEffect(() => {
    if (prefersReduced) {
      setHudVisible(true);
      return undefined;
    }
    const timer = setTimeout(() => {
      setHudVisible(true);
    }, 5000);
    return () => clearTimeout(timer);
  }, [introStartMs, prefersReduced]);

  useEffect(() => {
    if (prefersReduced) return undefined;
    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    if (!finePointer) return undefined;

    const onMove = (e) => {
      pointerRef.current.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointerRef.current.y = -((e.clientY / window.innerHeight) * 2 - 1);
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, [prefersReduced]);

  const handleSkipIntro = () => {
    setIntroStartMs(performance.now() - 11000);
    setHudVisible(true);
  };

  const handleReplayIntro = () => {
    setHudVisible(false);
    setIntroStartMs(performance.now());
  };

  return (
    <section
      ref={sectionRef}
      aria-label="SARVAM '27 Hero"
      className="relative z-10 flex min-h-screen flex-col justify-between overflow-hidden bg-[#05020A] pt-24 pb-6 sm:pt-28 sm:pb-8"
    >
      <h1 className="sr-only">
        SARVAM &apos;27 — THE STAGE IS OURS. Intercollegiate Cultural Festival at EASA College of
        Engineering and Technology (Autonomous), Navakkarai, Coimbatore, Tamil Nadu.
      </h1>

      {/* Fullscreen 3D Volumetric Tamil Cinema Mass Title Stage */}
      <div className="absolute inset-0 z-0">
        <ErrorBoundary fallback={<FallbackSmokeStage prefersReduced={Boolean(prefersReduced)} />}>
          <Suspense fallback={<FallbackSmokeStage prefersReduced={Boolean(prefersReduced)} />}>
            <HeroStageCanvas
              pointerRef={pointerRef}
              startTimeMs={introStartMs}
              prefersReduced={Boolean(prefersReduced)}
            />
          </Suspense>
        </ErrorBoundary>

        {/* Subtle Edge Vignette for Text & Nav Contrast */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(5, 2, 10, 0.65) 0%, transparent 24%, transparent 72%, rgba(5, 2, 10, 0.85) 100%)',
          }}
        />
      </div>

      {/* Widescreen Cinema Letterbox Bars During Mass Intro Reveal */}
      {!prefersReduced && (
        <>
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute top-0 right-0 left-0 z-20 h-12 bg-black transition-transform duration-700 ease-out sm:h-16 ${
              hudVisible ? '-translate-y-full' : 'translate-y-0'
            }`}
          />
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute right-0 bottom-0 left-0 z-20 h-12 bg-black transition-transform duration-700 ease-out sm:h-16 ${
              hudVisible ? 'translate-y-full' : 'translate-y-0'
            }`}
          />
        </>
      )}

      {/* Top Institutional Presenter Eyebrow (Aligned Above Golden 3D SARVAM '27 Monolith) */}
      <div
        className={`relative z-10 mx-auto mt-10 px-4 text-center transition-all duration-700 sm:mt-14 ${
          hudVisible ? 'translate-y-0 scale-100 opacity-100' : '-translate-y-3 scale-95 opacity-0'
        }`}
      >
        <p className="font-sans text-[10px] font-semibold tracking-[0.28em] text-[#FDE68A]/90 uppercase drop-shadow-[0_2px_10px_rgba(0,0,0,0.85)] sm:text-xs">
          EASA COLLEGE OF ENGINEERING AND TECHNOLOGY (AUTONOMOUS) PRESENTS
        </p>
      </div>

      {/* Middle Spacer Leaving Center Stage Clear for the Golden 3D SARVAM '27 Monolith */}
      <div className="min-h-[34vh] sm:min-h-[40vh]" aria-hidden="true" />

      {/* Lower Tagline, Dual Pill CTAs & Bottom Scroll Indicator */}
      <div className="relative z-10 mx-auto flex w-full max-w-[1120px] flex-col items-center px-4 text-center sm:px-8">
        <div
          className={`flex flex-col items-center transition-all duration-700 ${
            hudVisible
              ? 'translate-y-0 scale-100 opacity-100'
              : 'pointer-events-none translate-y-5 scale-95 opacity-0'
          }`}
        >
          <p className="text-sm font-semibold tracking-[0.32em] text-[#FFF4CC] uppercase drop-shadow-[0_4px_14px_rgba(0,0,0,0.9)] sm:text-lg">
            THE STAGE IS OURS.
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3.5 sm:gap-4">
            <MagneticButton
              as={Link}
              to="/registration"
              data-cursor="JOIN"
              className="group inline-flex min-h-[48px] items-center gap-2 rounded-full bg-[#FFD53D] px-7 py-3 text-xs font-extrabold tracking-wide text-[#0B0414] shadow-[0_10px_30px_rgba(255,213,61,0.32)] transition-all hover:bg-[#FFF08A] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD53D] sm:text-sm"
            >
              <span>Register Now</span>
              <ArrowUpRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </MagneticButton>

            <MagneticButton
              as={Link}
              to="/events"
              data-cursor="EXPLORE"
              className="group inline-flex min-h-[48px] items-center gap-2 rounded-full border border-white/25 bg-white/10 px-7 py-3 text-xs font-semibold tracking-wide text-white/95 backdrop-blur-md transition-all hover:border-[#FFD53D]/60 hover:bg-white/16 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD53D] sm:text-sm"
            >
              <Compass className="h-4 w-4 text-[#FFD53D]" />
              <span>Explore Events</span>
            </MagneticButton>
          </div>
        </div>

        {/* Bottom Scroll Cue */}
        <div className="mt-7 flex w-full items-end justify-center">
          <div
            className={`flex flex-col items-center gap-2 transition-opacity duration-700 ${
              hudVisible ? 'opacity-100' : 'opacity-0'
            }`}
          >
            <span className="font-mono-tech text-[10px] tracking-[0.34em] text-white/60 uppercase">
              SCROLL
            </span>
            <span
              aria-hidden="true"
              className="h-6 w-px bg-gradient-to-b from-white/55 to-transparent"
            />
          </div>
        </div>
      </div>

      {/* Subtle Corner Intro Control (Skip during intro / Replay after) */}
      {!prefersReduced && (
        <div className="absolute right-4 bottom-5 z-30 sm:right-8">
          {!hudVisible ? (
            <button
              type="button"
              onClick={handleSkipIntro}
              className="rounded-full border border-[#FFD53D]/40 bg-black/55 px-3.5 py-1.5 font-mono-tech text-[10px] tracking-widest text-[#FFE066] uppercase backdrop-blur-md transition-colors hover:border-[#FFD53D] hover:text-white"
            >
              Skip Intro →
            </button>
          ) : (
            <button
              type="button"
              onClick={handleReplayIntro}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/35 px-3 py-1.5 font-mono-tech text-[10px] tracking-widest text-white/65 uppercase backdrop-blur-md transition-colors hover:border-[#FFD53D]/50 hover:text-[#FFE066]"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Replay Intro</span>
            </button>
          )}
        </div>
      )}
    </section>
  );
}
