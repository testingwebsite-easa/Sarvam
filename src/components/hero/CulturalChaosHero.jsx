import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useReducedMotion } from 'framer-motion';
import { ArrowUpRight, Compass } from 'lucide-react';
import MagneticButton from '../common/MagneticButton';
import AnimatedSmokeStageCanvas from './AnimatedSmokeStageCanvas';

gsap.registerPlugin(ScrollTrigger);

export default function CulturalChaosHero() {
  const prefersReduced = useReducedMotion();
  const sectionRef = useRef(null);
  const titleWrapRef = useRef(null);

  useEffect(() => {
    if (prefersReduced || !sectionRef.current) return undefined;

    const ctx = gsap.context(() => {
      const tl = gsap.timeline({ defaults: { ease: 'power3.out' } });

      tl.fromTo(
        '.hero-stage-reveal',
        { y: 20, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.75, stagger: 0.1 }
      );

      gsap.to(titleWrapRef.current, {
        yPercent: -10,
        ease: 'none',
        scrollTrigger: {
          trigger: sectionRef.current,
          start: 'top top',
          end: 'bottom top',
          scrub: 0.5,
        },
      });
    }, sectionRef);

    return () => ctx.revert();
  }, [prefersReduced]);

  return (
    <section
      ref={sectionRef}
      aria-label="SARVAM '27 Hero"
      className="relative z-10 flex min-h-screen flex-col justify-between overflow-hidden bg-[#080210] pt-28 pb-6 sm:pt-32 sm:pb-8"
    >
      {/* Atmospheric Deep Violet Stage Backdrop + Animated Smoke Plumes */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0 overflow-hidden"
      >
        {/* Base Royal-Violet Radial Gradient */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 85% 65% at 50% 62%, rgba(92, 30, 148, 0.58) 0%, rgba(44, 12, 74, 0.72) 48%, rgba(8, 2, 16, 0.98) 100%)',
          }}
        />

        {/* Soft Center Stage Spotlight Haze Behind Title */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 52% 38% at 50% 50%, rgba(168, 92, 232, 0.24) 0%, transparent 72%)',
          }}
        />

        {/* Billowing Translucent Violet Stage Smoke */}
        <AnimatedSmokeStageCanvas prefersReduced={Boolean(prefersReduced)} />

        {/* Subtle Top/Edge Vignette for Crisp Contrast */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(6, 2, 12, 0.72) 0%, transparent 26%, transparent 78%, rgba(8, 3, 14, 0.85) 100%)',
          }}
        />

        <div className="noise-grain absolute inset-0" />
      </div>

      {/* Top Spacer to Balance Center Stage */}
      <div className="h-4 sm:h-6" aria-hidden="true" />

      {/* Centered Monumental Stage Typography & Pill CTAs */}
      <div
        ref={titleWrapRef}
        className="relative z-10 mx-auto flex w-full max-w-[1120px] flex-col items-center px-4 text-center sm:px-8"
      >
        <p className="hero-stage-reveal font-sans text-[10px] font-semibold tracking-[0.28em] text-[#E4D7F5]/85 uppercase sm:text-xs">
          EASA COLLEGE OF ENGINEERING AND TECHNOLOGY (AUTONOMOUS) PRESENTS
        </p>

        <h1
          className="hero-stage-reveal font-display mt-3 bg-clip-text text-[clamp(3.15rem,10.5vw,7.25rem)] leading-[0.98] font-extrabold tracking-[-0.02em] text-transparent uppercase select-none"
          style={{
            backgroundImage:
              'linear-gradient(180deg, #FFF8D2 0%, #FFE07A 26%, #E2A230 52%, #FFF0A8 72%, #BA7812 100%)',
            filter:
              'drop-shadow(0 12px 26px rgba(0, 0, 0, 0.78)) drop-shadow(0 0 36px rgba(242, 194, 78, 0.22))',
          }}
        >
          SARVAM &apos;27
          <span className="sr-only">
            {' '}
            — Intercollegiate Cultural Festival at EASA College of Engineering and Technology
            (Autonomous), Navakkarai, Coimbatore, Tamil Nadu
          </span>
        </h1>

        <p className="hero-stage-reveal mt-3 text-sm font-medium tracking-[0.3em] text-[#F5EEFC] uppercase sm:text-lg">
          THE STAGE IS OURS.
        </p>

        {/* Centered Dual Rounded-Full Pill CTAs */}
        <div className="hero-stage-reveal mt-8 flex flex-wrap items-center justify-center gap-3.5 sm:gap-4">
          <MagneticButton
            as={Link}
            to="/registration"
            data-cursor="JOIN"
            className="group inline-flex min-h-[48px] items-center gap-2 rounded-full bg-white px-7 py-3 text-xs font-bold tracking-wide text-[#0B0414] shadow-[0_10px_30px_rgba(255,255,255,0.2)] transition-all hover:bg-[#F3E8FF] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFE07A] sm:text-sm"
          >
            <span>Register Now</span>
            <ArrowUpRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </MagneticButton>

          <MagneticButton
            as={Link}
            to="/events"
            data-cursor="EXPLORE"
            className="group inline-flex min-h-[48px] items-center gap-2 rounded-full border border-white/20 bg-white/8 px-7 py-3 text-xs font-semibold tracking-wide text-white/95 backdrop-blur-md transition-all hover:border-white/35 hover:bg-white/14 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFE07A] sm:text-sm"
          >
            <Compass className="h-4 w-4 text-[#D8B4FE]" />
            <span>Explore Events</span>
          </MagneticButton>
        </div>
      </div>

      {/* Centered Bottom Scroll Cue */}
      <div className="hero-stage-reveal relative z-10 flex flex-col items-center gap-2 pt-4">
        <span className="font-mono-tech text-[10px] tracking-[0.34em] text-white/60 uppercase">
          SCROLL
        </span>
        <span
          aria-hidden="true"
          className="h-6 w-px bg-gradient-to-b from-white/55 to-transparent"
        />
      </div>
    </section>
  );
}
