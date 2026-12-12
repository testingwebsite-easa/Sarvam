import React, { Suspense, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import gsap from 'gsap';
import { useReducedMotion } from 'framer-motion';
import { ArrowUpRight, Compass, RotateCcw } from 'lucide-react';
import ErrorBoundary from '../common/ErrorBoundary';
import MagneticButton from '../common/MagneticButton';
import AnimatedSmokeStageCanvas from './AnimatedSmokeStageCanvas';

const HeroStageCanvas = React.lazy(() => import('../three/HeroStageCanvas'));

const TITLE_TOKENS = ['S', 'A', 'R', 'V', 'A', 'M', ' ', "'", '2', '7'];

function FallbackSmokeStage({ prefersReduced }) {
  return (
    <div className="relative h-full w-full overflow-hidden bg-[#06020C]">
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 85% 65% at 50% 62%, rgba(92, 30, 148, 0.58) 0%, rgba(44, 12, 74, 0.72) 48%, rgba(8, 2, 16, 0.98) 100%)',
        }}
      />
      <AnimatedSmokeStageCanvas prefersReduced={prefersReduced} />
    </div>
  );
}

function GoldenTitleDisplay({ tokens, isReflection = false }) {
  return tokens.map((ch, idx) =>
    ch === ' ' ? (
      <span key={`sp-${idx}`} className="inline-block w-[0.26em]" />
    ) : (
      <span
        key={`${isReflection ? 'ref' : 'lit'}-${idx}`}
        className={`${isReflection ? '' : 'mass-letter '}relative inline-block`}
      >
        {!isReflection && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 translate-y-[4px] select-none sm:translate-y-[6px]"
            style={{
              color: '#5C3100',
              textShadow:
                '0 2px 0 #7C4400, 0 4px 0 #472300, 0 12px 28px rgba(0, 0, 0, 0.92)',
            }}
          >
            {ch}
          </span>
        )}
        <span
          className="relative inline-block bg-clip-text text-transparent"
          style={{
            backgroundImage: isReflection
              ? 'linear-gradient(180deg, rgba(255,213,61,0.55) 0%, rgba(217,119,6,0.12) 70%, transparent 100%)'
              : 'linear-gradient(180deg, #FFFDE4 0%, #FFE24A 26%, #F59E0B 54%, #FFF39C 74%, #B45309 100%)',
          }}
        >
          {ch}
        </span>
      </span>
    )
  );
}

export default function CulturalChaosHero() {
  const prefersReduced = useReducedMotion();
  const sectionRef = useRef(null);
  const stageShakeRef = useRef(null);
  const flareRef = useRef(null);
  const shockwaveRef = useRef(null);
  const pointerRef = useRef({ x: 0, y: 0 });
  const [introStartMs, setIntroStartMs] = useState(() => performance.now());
  const [replayNonce, setReplayNonce] = useState(0);
  const [hudVisible, setHudVisible] = useState(() => Boolean(prefersReduced));

  useEffect(() => {
    if (prefersReduced || !stageShakeRef.current) {
      setHudVisible(true);
      return undefined;
    }

    setHudVisible(false);

    const ctx = gsap.context(() => {
      const tl = gsap.timeline();

      // 0.7s -> 2.5s: Tamil cinema mass letter-by-letter 3D perspective slam
      tl.fromTo(
        '.mass-letter',
        {
          scale: 2.6,
          y: -36,
          opacity: 0,
          filter: 'brightness(2.2) blur(6px)',
        },
        {
          scale: 1,
          y: 0,
          opacity: 1,
          filter: 'brightness(1) blur(0px)',
          duration: 0.34,
          stagger: 0.14,
          ease: 'expo.in',
        },
        0.7
      );

      // 2.65s: Heavy bass impact micro camera shake + golden shockwave
      tl.to(
        stageShakeRef.current,
        {
          keyframes: [
            { x: -7, y: 7, duration: 0.045 },
            { x: 6, y: -6, duration: 0.045 },
            { x: -4, y: 4, duration: 0.05 },
            { x: 3, y: -3, duration: 0.05 },
            { x: 0, y: 0, duration: 0.08 },
          ],
          ease: 'power2.out',
        },
        2.55
      );

      if (shockwaveRef.current) {
        tl.fromTo(
          shockwaveRef.current,
          { scale: 0.25, opacity: 0.9 },
          { scale: 2.35, opacity: 0, duration: 0.95, ease: 'power3.out' },
          2.55
        );
      }

      // 2.85s -> 4.15s: Blazing golden-white anamorphic horizontal lens flare sweep
      if (flareRef.current) {
        tl.fromTo(
          flareRef.current,
          { xPercent: -85, opacity: 0, scaleX: 0.6 },
          {
            keyframes: [
              { xPercent: -15, opacity: 1, scaleX: 1.15, duration: 0.55, ease: 'power2.in' },
              { xPercent: 85, opacity: 0, scaleX: 0.8, duration: 0.65, ease: 'power2.out' },
            ],
          },
          2.85
        );
      }

      tl.call(() => setHudVisible(true), [], 3.35);
    }, sectionRef);

    return () => ctx.revert();
  }, [replayNonce, prefersReduced]);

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
    gsap.globalTimeline.progress(1);
    setHudVisible(true);
  };

  const handleReplayIntro = () => {
    setIntroStartMs(performance.now());
    setReplayNonce((n) => n + 1);
  };

  return (
    <section
      ref={sectionRef}
      aria-label="SARVAM '27 Hero"
      className="relative z-10 flex min-h-screen flex-col justify-between overflow-hidden bg-[#05020A] pt-24 pb-6 sm:pt-28 sm:pb-8"
    >
      {/* GLSL Volumetric Storm Smoke + God-Rays + Golden Embers */}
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

        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(5, 2, 10, 0.58) 0%, transparent 24%, transparent 76%, rgba(5, 2, 10, 0.85) 100%)',
          }}
        />
      </div>

      {/* Widescreen Cinema Letterbox Bars During Mass Intro Reveal */}
      {!prefersReduced && (
        <>
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute top-0 right-0 left-0 z-20 h-11 bg-black transition-transform duration-700 ease-out sm:h-14 ${
              hudVisible ? '-translate-y-full' : 'translate-y-0'
            }`}
          />
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute right-0 bottom-0 left-0 z-20 h-11 bg-black transition-transform duration-700 ease-out sm:h-14 ${
              hudVisible ? 'translate-y-full' : 'translate-y-0'
            }`}
          />
        </>
      )}

      {/* Top Spacer */}
      <div className="h-2 sm:h-4" aria-hidden="true" />

      {/* Center Cinema Title Stage (Shakes on Impact) */}
      <div
        ref={stageShakeRef}
        className="relative z-10 mx-auto flex w-full max-w-[1360px] flex-col items-center px-3 text-center sm:px-8"
      >
        <p
          className={`font-sans text-[10px] font-semibold tracking-[0.28em] text-[#FDE68A]/90 uppercase drop-shadow-[0_2px_10px_rgba(0,0,0,0.85)] transition-all duration-700 sm:text-xs ${
            hudVisible ? 'translate-y-0 opacity-100' : '-translate-y-3 opacity-0'
          }`}
        >
          EASA COLLEGE OF ENGINEERING AND TECHNOLOGY (AUTONOMOUS) PRESENTS
        </p>

        {/* Blazing Golden-Yellow 3D Display Typography + Shockwave + Lens Flare + Floor Reflection */}
        <div className="relative mt-4 flex flex-col items-center">
          {/* Expanding Golden Shockwave Halo */}
          <div
            ref={shockwaveRef}
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-1/2 h-36 w-72 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#FFD53D]/80 opacity-0 shadow-[0_0_50px_rgba(255,213,61,0.65)] sm:h-48 sm:w-[32rem]"
          />

          <h1
            className="font-display relative z-10 whitespace-nowrap text-[clamp(2rem,8vw,6.2rem)] leading-[0.96] font-extrabold tracking-[-0.02em] uppercase select-none"
            style={{
              filter: 'drop-shadow(0 0 38px rgba(255, 200, 40, 0.34))',
            }}
          >
            <GoldenTitleDisplay tokens={TITLE_TOKENS} />
            <span className="sr-only">
              {' '}
              — THE STAGE IS OURS. Intercollegiate Cultural Festival at EASA College of Engineering
              and Technology (Autonomous), Navakkarai, Coimbatore, Tamil Nadu.
            </span>
          </h1>

          {/* Horizontal Anamorphic Lens Flare Streak */}
          <div
            ref={flareRef}
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-1 left-1/2 z-20 h-10 w-[85%] -translate-x-1/2 opacity-0"
            style={{
              background:
                'radial-gradient(ellipse 50% 50% at 50% 50%, rgba(255,255,240,0.95) 0%, rgba(255,213,61,0.72) 28%, rgba(168,85,247,0.22) 60%, transparent 100%)',
              filter: 'blur(2px)',
            }}
          />

          {/* Wet Stage Floor Mirrored Golden Reflection */}
          <div
            aria-hidden="true"
            className={`font-display pointer-events-none -mt-2 origin-top scale-y-[-0.58] whitespace-nowrap text-[clamp(2rem,8vw,6.2rem)] leading-[0.96] font-extrabold tracking-[-0.02em] uppercase opacity-35 blur-[1.2px] select-none transition-opacity duration-700 ${
              hudVisible ? 'opacity-35' : 'opacity-20'
            }`}
            style={{
              maskImage: 'linear-gradient(to bottom, rgba(0,0,0,0.75) 0%, transparent 72%)',
              WebkitMaskImage: 'linear-gradient(to bottom, rgba(0,0,0,0.75) 0%, transparent 72%)',
            }}
          >
            <GoldenTitleDisplay tokens={TITLE_TOKENS} isReflection />
          </div>
        </div>

        {/* Tagline & Pill CTAs */}
        <div
          className={`-mt-4 flex flex-col items-center transition-all duration-700 sm:-mt-6 ${
            hudVisible
              ? 'translate-y-0 scale-100 opacity-100'
              : 'pointer-events-none translate-y-4 scale-95 opacity-0'
          }`}
        >
          <p className="text-sm font-semibold tracking-[0.32em] text-[#FFF4CC] uppercase drop-shadow-[0_4px_14px_rgba(0,0,0,0.9)] sm:text-lg">
            THE STAGE IS OURS.
          </p>

          <div className="mt-7 flex flex-wrap items-center justify-center gap-3.5 sm:gap-4">
            <MagneticButton
              as={Link}
              to="/registration"
              data-cursor="JOIN"
              className="group inline-flex min-h-[48px] items-center gap-2 rounded-full bg-[#FFD53D] px-7 py-3 text-xs font-extrabold tracking-wide text-[#0B0414] shadow-[0_10px_30px_rgba(255,213,61,0.34)] transition-all hover:bg-[#FFF08A] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFD53D] sm:text-sm"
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
      </div>

      {/* Bottom Scroll Cue */}
      <div
        className={`relative z-10 flex flex-col items-center gap-2 pt-4 transition-opacity duration-700 ${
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

      {/* Corner Skip / Replay Intro Control */}
      {!prefersReduced && (
        <div className="absolute right-4 bottom-5 z-30 sm:right-8">
          {!hudVisible ? (
            <button
              type="button"
              onClick={handleSkipIntro}
              className="rounded-full border border-[#FFD53D]/45 bg-black/55 px-3.5 py-1.5 font-mono-tech text-[10px] tracking-widest text-[#FFE066] uppercase backdrop-blur-md transition-colors hover:border-[#FFD53D] hover:text-white"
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
