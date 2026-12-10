import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useReducedMotion } from 'framer-motion';
import { ArrowDown, ArrowUpRight, CalendarClock, Compass, MapPin, Sparkles } from 'lucide-react';
import { festivalConfig } from '../../config/festivalConfig';
import MagneticButton from '../common/MagneticButton';
import AnimatedStagePaperCanvas from './AnimatedStagePaperCanvas';
import heroStageBg from '../../assets/images/hero-stage-bg.webp';

gsap.registerPlugin(ScrollTrigger);

function getCountdownSnapshot(isoDate) {
  if (!isoDate) {
    return { mode: 'tba', days: '--', hours: '--', minutes: '--', seconds: '--' };
  }
  const target = new Date(isoDate).getTime();
  if (Number.isNaN(target)) {
    return { mode: 'tba', days: '--', hours: '--', minutes: '--', seconds: '--' };
  }
  const diff = target - Date.now();
  if (diff <= 0) {
    return { mode: 'live', days: '00', hours: '00', minutes: '00', seconds: '00' };
  }
  return {
    mode: 'active',
    days: String(Math.floor(diff / 86400000)).padStart(2, '0'),
    hours: String(Math.floor((diff / 3600000) % 24)).padStart(2, '0'),
    minutes: String(Math.floor((diff / 60000) % 60)).padStart(2, '0'),
    seconds: String(Math.floor((diff / 1000) % 60)).padStart(2, '0'),
  };
}

const SARVAM_LETTERS = ['S', 'A', 'R', 'V', 'A', 'M'];

export default function CulturalChaosHero() {
  const prefersReduced = useReducedMotion();
  const sectionRef = useRef(null);
  const bgMaskRef = useRef(null);
  const spotlightRef = useRef(null);
  const sarvamRowRef = useRef(null);
  const yearRef = useRef(null);

  const confirmedDate = festivalConfig.countdown.confirmedEventDate;
  const [countdown, setCountdown] = useState(() => getCountdownSnapshot(confirmedDate));

  useEffect(() => {
    if (!confirmedDate) return;
    setCountdown(getCountdownSnapshot(confirmedDate));
    const timer = setInterval(() => {
      setCountdown(getCountdownSnapshot(confirmedDate));
    }, 1000);
    return () => clearInterval(timer);
  }, [confirmedDate]);

  // Preserve GSAP entrance choreography & ScrollTrigger parallax
  useEffect(() => {
    if (prefersReduced || !sectionRef.current) return;

    const ctx = gsap.context(() => {
      const tl = gsap.timeline({ defaults: { ease: 'power3.out' } });

      // 0-1s: Cinematic background mask reveal
      tl.fromTo(
        bgMaskRef.current,
        { clipPath: 'inset(10% 8% 10% 8% round 24px)', opacity: 0.35 },
        { clipPath: 'inset(0% 0% 0% 0% round 0px)', opacity: 1, duration: 1.0, ease: 'expo.inOut' },
        0
      );

      // 1-2s: Reveal SARVAM typography letter by letter
      tl.fromTo(
        '.hero-letter',
        { yPercent: 110, rotateZ: 6, opacity: 0 },
        {
          yPercent: 0,
          rotateZ: 0,
          opacity: 1,
          duration: 0.72,
          stagger: 0.08,
          ease: 'back.out(1.25)',
        },
        1.0
      );

      // 2-3s: Animate oversized overlapping 2027 numerals into position
      tl.fromTo(
        yearRef.current,
        { x: 90, y: 40, scale: 1.16, opacity: 0 },
        { x: 0, y: 0, scale: 1, opacity: 1, duration: 0.95, ease: 'expo.out' },
        2.0
      );

      // 3-4s: Soft aurora ambiance swell behind headline
      tl.fromTo(
        '.hero-aurora-swell',
        { opacity: 0.35, scale: 0.94 },
        { opacity: 1, scale: 1, duration: 1.0, stagger: 0.15, ease: 'sine.out' },
        3.0
      );

      // 4-5s: Reveal tagline, metadata badges, magnetic CTAs, countdown & scroll indicator
      tl.fromTo(
        '.hero-content-reveal',
        { y: 26, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.75, stagger: 0.09, ease: 'power3.out' },
        4.0
      );

      // Scroll-linked typography displacement
      gsap.to(sarvamRowRef.current, {
        xPercent: -6,
        yPercent: 14,
        ease: 'none',
        scrollTrigger: {
          trigger: sectionRef.current,
          start: 'top top',
          end: 'bottom top',
          scrub: 0.6,
        },
      });

      gsap.to(yearRef.current, {
        xPercent: 8,
        yPercent: -10,
        ease: 'none',
        scrollTrigger: {
          trigger: sectionRef.current,
          start: 'top top',
          end: 'bottom top',
          scrub: 0.6,
        },
      });
    }, sectionRef);

    return () => ctx.revert();
  }, [prefersReduced]);

  // Subtle interactive cursor lighting & typography parallax on desktop
  useEffect(() => {
    if (prefersReduced || !sectionRef.current) return;
    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    if (!finePointer) return;

    const el = sectionRef.current;
    const parallaxNodes = el.querySelectorAll('[data-depth]');
    const setters = Array.from(parallaxNodes).map((node) => ({
      depth: Number(node.getAttribute('data-depth') || 16),
      xTo: gsap.quickTo(node, 'x', { duration: 0.7, ease: 'power3.out' }),
      yTo: gsap.quickTo(node, 'y', { duration: 0.7, ease: 'power3.out' }),
    }));

    const spotX = spotlightRef.current
      ? gsap.quickTo(spotlightRef.current, 'x', { duration: 0.5, ease: 'power2.out' })
      : null;
    const spotY = spotlightRef.current
      ? gsap.quickTo(spotlightRef.current, 'y', { duration: 0.5, ease: 'power2.out' })
      : null;

    const onMove = (e) => {
      const nx = (e.clientX / window.innerWidth) * 2 - 1;
      const ny = (e.clientY / window.innerHeight) * 2 - 1;

      for (const item of setters) {
        item.xTo(nx * item.depth);
        item.yTo(ny * item.depth);
      }

      if (spotX && spotY) {
        spotX(e.clientX);
        spotY(e.clientY);
      }
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, [prefersReduced]);

  const countdownUnits = useMemo(
    () => [
      { label: 'Days', value: countdown.days },
      { label: 'Hrs', value: countdown.hours },
      { label: 'Min', value: countdown.minutes },
      { label: 'Sec', value: countdown.seconds },
    ],
    [countdown]
  );

  return (
    <section
      ref={sectionRef}
      aria-label="SARVAM 2027 Hero"
      className="relative z-10 flex min-h-screen flex-col justify-between overflow-hidden bg-[#0D0A1A] pt-24 pb-6 sm:pt-28 sm:pb-8"
    >
      {/* Stage Photo Background + Animated Paper Merge */}
      <div
        ref={bgMaskRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0 overflow-hidden bg-[#0D0A1A]"
      >
        {/* Uploaded Stage Spotlight & Confetti Photograph (with subtle pointer parallax & slow breath) */}
        <div data-depth="6" className="absolute -inset-4">
          <img
            src={heroStageBg}
            alt=""
            decoding="async"
            fetchPriority="high"
            className="hero-stage-bg-breathe h-full w-full object-cover object-center opacity-90 select-none"
          />
        </div>

        {/* Soft Stage Spotlight & Color-Harmony Merge Overlays */}
        <div
          className="hero-aurora-swell absolute inset-0"
          style={{
            backgroundImage:
              'radial-gradient(ellipse 68% 55% at 52% 0%, rgba(255, 224, 148, 0.20), transparent 68%), radial-gradient(ellipse 80% 65% at 15% 24%, rgba(121, 56, 255, 0.24), transparent 66%), radial-gradient(ellipse 75% 65% at 88% 28%, rgba(255, 40, 123, 0.16), transparent 66%)',
          }}
        />

        {/* Animated Falling & 3D-Tumbling Golden Stage Paper Merged with Photo Lighting */}
        <AnimatedStagePaperCanvas prefersReduced={Boolean(prefersReduced)} />

        {/* Subtle Top/Bottom Edge Vignettes & Center Contrast Cushion for Crisp Typography */}
        <div
          className="hero-aurora-swell absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 66% 52% at 50% 44%, rgba(11, 8, 22, 0.48) 0%, rgba(11, 8, 22, 0.18) 62%, transparent 100%), linear-gradient(180deg, rgba(9, 9, 15, 0.42) 0%, transparent 24%, transparent 66%, rgba(9, 9, 15, 0.88) 100%)',
          }}
        />

        {/* Cursor Stage Glow */}
        <div
          ref={spotlightRef}
          className="hidden md:block absolute top-0 left-0 h-[440px] w-[440px] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-35 blur-[105px]"
          style={{
            background:
              'radial-gradient(circle, rgba(255, 222, 118, 0.32), rgba(168, 85, 247, 0.26) 48%, transparent 75%)',
          }}
        />

        {/* Subtle Film Grain Texture (blends photo seamlessly across viewports) */}
        <div className="noise-grain absolute inset-0" />
      </div>

      {/* Main Content Foreground */}
      <div className="relative z-10 mx-auto flex w-full max-w-[1440px] flex-1 flex-col justify-between px-4 sm:px-8 lg:px-14">
        {/* Top Institutional Presenter Row */}
        <div className="hero-content-reveal flex flex-wrap items-center justify-between gap-3 pt-2">
          <div className="inline-flex items-center gap-2.5 border-l-2 border-[#D7FF3F] bg-[#11111B]/85 px-3.5 py-2">
            <Sparkles className="h-4 w-4 shrink-0 text-[#D7FF3F]" />
            <span className="font-mono-tech text-[11px] font-medium tracking-[0.14em] text-[#FFF4E4] uppercase sm:text-xs">
              {festivalConfig.brand.heroIntro}
            </span>
          </div>

          <span className="font-mono-tech inline-flex items-center gap-2 border border-[#FF287B]/50 bg-[#FF287B]/12 px-3 py-1.5 text-[10px] font-semibold tracking-[0.16em] text-[#FFF4E4] uppercase">
            <MapPin className="h-3.5 w-3.5 text-[#D7FF3F]" />
            <span>Intercollegiate Cultural Festival · Coimbatore, Tamil Nadu</span>
          </span>
        </div>

        {/* Monumental Overlapping Typography (Unclipped All 6 Letters) */}
        <div className="relative my-auto py-4 sm:py-6">
          <h1 className="sr-only">
            SARVAM 2027 — Intercollegiate Cultural Festival at EASA College of Engineering and Technology (Autonomous), Navakkarai, Coimbatore, Tamil Nadu. THE STAGE IS YOURS. A Celebration of Culture, Creativity & Talent.
          </h1>

          {/* Massive SARVAM Letter-by-Letter Row (Luminous Stage-Lit Chromatic Gradient across all 6 letters) */}
          <div
            ref={sarvamRowRef}
            data-depth="12"
            aria-hidden="true"
            className="font-display flex w-full select-none items-baseline justify-between px-0.5 text-[clamp(2.4rem,12.2vw,11rem)] leading-[0.88] font-extrabold tracking-[-0.03em] uppercase drop-shadow-[0_10px_28px_rgba(9,6,18,0.88)] sm:px-1"
            style={{
              filter: 'drop-shadow(0 0 38px rgba(255, 132, 92, 0.28))',
            }}
          >
            {SARVAM_LETTERS.map((char, idx) => (
              <span key={idx} className="inline-block overflow-y-clip px-[0.02em]">
                <span
                  className="hero-letter inline-block bg-clip-text text-transparent"
                  style={{
                    backgroundImage:
                      'linear-gradient(105deg, #FFF9EB 0%, #FFE07D 16%, #FF8A3D 36%, #FF337B 56%, #E86BFF 76%, #FFD27D 90%, #FFF7E0 100%)',
                    backgroundSize: '600% 100%',
                    backgroundPosition: `${idx * 20}% 50%`,
                  }}
                >
                  {char}
                </span>
              </span>
            ))}
          </div>

          {/* Oversized 2027 Numerals Partially Overlapping SARVAM (2-3s reveal) */}
          <div
            ref={yearRef}
            data-depth="-18"
            aria-hidden="true"
            className="relative z-20 -mt-2 ml-auto flex w-fit items-center gap-3 pr-1 select-none sm:-mt-8 sm:pr-4 md:-mt-12"
          >
            <span className="font-editorial hidden text-2xl italic tracking-wide text-[#FFE9A8]/95 drop-shadow-[0_4px_14px_rgba(9,6,18,0.85)] sm:inline md:text-4xl">
              Edition
            </span>
            <span
              className="font-display bg-clip-text text-[clamp(3rem,11vw,9rem)] leading-[0.86] font-extrabold tracking-[-0.04em] text-transparent drop-shadow-[0_12px_32px_rgba(9,9,15,0.94)]"
              style={{
                backgroundImage:
                  'linear-gradient(180deg, #FFFDF2 0%, #FFE58A 26%, #FFB938 62%, #FF7838 100%)',
                filter: 'drop-shadow(0 0 26px rgba(255, 198, 76, 0.34))',
              }}
            >
              2027
            </span>
          </div>
        </div>

        {/* Lower Asymmetric Spread: Editorial Headline & CTAs Left, Configurable Countdown Right (4-5s reveal) */}
        <div className="grid grid-cols-1 items-end gap-6 lg:grid-cols-12 lg:gap-8">
          <div className="hero-content-reveal lg:col-span-7">
            <p className="font-display text-2xl leading-[1.05] font-extrabold tracking-tight text-[#FFF4E4] uppercase sm:text-4xl">
              THE STAGE IS YOURS.
            </p>
            <p className="font-editorial mt-1.5 bg-gradient-to-r from-[#FFE787] via-[#FFF4E4] to-[#FF8DC7] bg-clip-text text-xl italic text-transparent sm:text-3xl">
              {festivalConfig.brand.heroSubline}
            </p>
            <p className="mt-2 font-mono-tech text-[11px] tracking-[0.12em] text-[#FFF4E4]/80 uppercase">
              Navakkarai · NH-47 Palakkad Main Road · Coimbatore 641105 · 13 Cultural &amp; Tech Arenas
            </p>

            {/* Primary Magnetic Action Buttons */}
            <div className="mt-6 flex flex-wrap items-center gap-3.5 sm:gap-4">
              <MagneticButton
                as={Link}
                to="/events"
                data-cursor="EXPLORE"
                className="group inline-flex min-h-[50px] items-center gap-2.5 bg-[#D7FF3F] px-7 py-3.5 font-display text-sm font-extrabold tracking-wider text-[#09090F] uppercase transition-transform hover:bg-[#FFF4E4] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FF287B]"
              >
                <Compass className="h-4 w-4" />
                <span>Explore Events</span>
              </MagneticButton>

              <MagneticButton
                as={Link}
                to="/registration"
                data-cursor="JOIN"
                className="group inline-flex min-h-[50px] items-center gap-2.5 border border-[#FF287B] bg-gradient-to-r from-[#7938FF] via-[#FF287B] to-[#FF641E] px-7 py-3.5 font-display text-sm font-extrabold tracking-wider text-[#FFF4E4] uppercase shadow-[0_10px_30px_rgba(255,40,123,0.32)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D7FF3F]"
              >
                <span>Register Now</span>
                <ArrowUpRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </MagneticButton>
            </div>
          </div>

          {/* Configurable Animated Countdown Console */}
          <div className="hero-content-reveal lg:col-span-5">
            <div className="poster-card p-4 sm:p-5">
              <div className="mb-3 flex items-center justify-between border-b border-[#FFF4E4]/12 pb-2.5">
                <div className="flex items-center gap-2">
                  <CalendarClock className="h-4 w-4 text-[#D7FF3F]" />
                  <span className="font-mono-tech text-[11px] font-semibold tracking-[0.16em] text-[#FFF4E4] uppercase">
                    {countdown.mode === 'active'
                      ? 'Festival Kickoff Countdown'
                      : countdown.mode === 'live'
                      ? 'SARVAM 2027 Is Live'
                      : festivalConfig.countdown.tbaHeadline}
                  </span>
                </div>
                <span className="font-mono-tech bg-[#FF287B]/20 px-2 py-0.5 text-[10px] font-semibold text-[#FF287B] uppercase">
                  {countdown.mode === 'active' ? 'Live' : 'TBA'}
                </span>
              </div>

              <div className="grid grid-cols-4 gap-2">
                {countdownUnits.map((unit) => (
                  <div
                    key={unit.label}
                    className="border border-[#FFF4E4]/10 bg-[#09090F] px-2 py-2.5 text-center"
                  >
                    <span className="font-mono-tech block text-xl font-bold text-[#FFF4E4] tabular-nums sm:text-2xl">
                      {unit.value}
                    </span>
                    <span className="font-mono-tech mt-0.5 block text-[9px] tracking-[0.18em] text-[#B6AEBD] uppercase">
                      {unit.label}
                    </span>
                  </div>
                ))}
              </div>

              <p className="mt-2.5 text-[11px] text-[#B6AEBD]">
                {countdown.mode === 'active'
                  ? `Kickoff Date: ${new Date(confirmedDate).toLocaleDateString('en-IN', {
                      day: 'numeric',
                      month: 'long',
                      year: 'numeric',
                    })}`
                  : festivalConfig.countdown.tbaSubtext}
              </p>
            </div>
          </div>
        </div>

        {/* Scroll Discovery Indicator */}
        <div className="hero-content-reveal mt-5 flex items-center justify-between border-t border-[#FFF4E4]/10 pt-3">
          <div className="inline-flex items-center gap-2.5 font-mono-tech text-[11px] tracking-[0.2em] text-[#B6AEBD] uppercase">
            <ArrowDown className="h-3.5 w-3.5 text-[#D7FF3F]" />
            <span>Scroll to Explore Preview</span>
          </div>
          <span className="font-mono-tech hidden text-[11px] tracking-[0.18em] text-[#B6AEBD] uppercase sm:inline">
            Navakkarai · Coimbatore · Tamil Nadu
          </span>
        </div>
      </div>
    </section>
  );
}
