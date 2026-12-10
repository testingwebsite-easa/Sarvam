import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowUpRight, Calendar, Compass, Image as ImageIcon, MapPin, ShieldCheck, Sparkles } from 'lucide-react';
import { festivalConfig } from '../config/festivalConfig';
import { useFestivalData } from '../context/FestivalDataContext';
import RouteMeta from '../components/common/RouteMeta';
import PageTransition from '../components/layout/PageTransition';
import CulturalChaosHero from '../components/hero/CulturalChaosHero';
import SplitText from '../components/common/SplitText';
import TiltCard from '../components/common/TiltCard';
import MagneticButton from '../components/common/MagneticButton';
import aboutFestivalImg from '../assets/images/about-festival.webp';

const FEATURED_SLUGS = ['group-dance', 'battle-of-bands', 'fashion-show', 'technical-events'];

const MARQUEE_PHRASES = [
  'SARVAM 2027',
  'THE STAGE IS YOURS',
  'EASA AUTONOMOUS',
  '13 CREATIVE ARENAS',
  'CULTURE · CREATIVITY · TALENT',
  'COIMBATORE EDITION',
];

export default function HomePage() {
  const prefersReduced = useReducedMotion();
  const { events } = useFestivalData();
  const featuredEvents = FEATURED_SLUGS.map((slug) =>
    events.find((e) => e.slug === slug)
  ).filter(Boolean);

  const homeSchema = {
    '@context': 'https://schema.org',
    '@type': 'Festival',
    name: 'SARVAM 2027 — Intercollegiate Cultural Festival',
    description:
      'Flagship intercollegiate cultural festival at EASA College of Engineering and Technology (Autonomous), Navakkarai, Coimbatore, Tamil Nadu featuring 13 dance, music, theatre, film, gaming, and technical arenas.',
    organizer: {
      '@type': 'CollegeOrUniversity',
      name: festivalConfig.brand.institution,
      url: festivalConfig.contact.officialWebsite,
    },
    location: {
      '@type': 'Place',
      name: festivalConfig.brand.institution,
      address: {
        '@type': 'PostalAddress',
        streetAddress: festivalConfig.seo.geo.streetAddress,
        addressLocality: festivalConfig.seo.geo.locality,
        addressRegion: festivalConfig.seo.geo.state,
        postalCode: festivalConfig.seo.geo.postalCode,
        addressCountry: festivalConfig.seo.geo.country,
      },
      geo: {
        '@type': 'GeoCoordinates',
        latitude: festivalConfig.seo.geo.latitude,
        longitude: festivalConfig.seo.geo.longitude,
      },
    },
    subEvent: events.slice(0, 13).map((ev) => ({
      '@type': 'Event',
      name: `${ev.title} — SARVAM 2027 Coimbatore`,
      description: ev.description,
      location: {
        '@type': 'Place',
        name: `${ev.venue} — EASA College, Coimbatore`,
      },
    })),
  };

  return (
    <PageTransition>
      <RouteMeta
        description="SARVAM 2027 is the intercollegiate cultural festival hosted by EASA College of Engineering and Technology (Autonomous) in Navakkarai, Coimbatore, Tamil Nadu. Explore 13 arenas and claim your QR-coded PDF festival pass."
        keywords={[
          'SARVAM 2027 Coimbatore',
          'EASA College cultural fest',
          'Coimbatore college fest 2027',
          'Navakkarai intercollegiate festival',
          'Tamil Nadu cultural fest',
        ]}
        schema={homeSchema}
      />

      {/* 1. Monumental Cultural Chaos Hero */}
      <CulturalChaosHero />

      {/* 2. Top Local SEO & GEO Quick-Answer Strip */}
      <section
        aria-label="SARVAM 2027 Coimbatore Quick Overview"
        className="relative z-10 border-t border-[#FFF4E4]/15 bg-[#11111B] py-5"
      >
        <div className="mx-auto flex max-w-[1440px] flex-col gap-3 px-4 sm:px-8 lg:flex-row lg:items-center lg:justify-between lg:px-14">
          <div className="flex items-start gap-2.5 text-xs text-[#FFF4E4]/90 sm:text-sm">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#D7FF3F]" />
            <p>
              <strong className="text-[#D7FF3F]">SARVAM 2027 · Coimbatore:</strong> Hosted at{' '}
              <strong>EASA College of Engineering and Technology (Autonomous)</strong>, NH-47,
              Palakkad Main Road, Navakkarai, Coimbatore - 641105, Tamil Nadu.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 font-mono-tech text-[11px] uppercase">
            <span className="border border-[#D7FF3F]/40 bg-[#D7FF3F]/10 px-2.5 py-1 text-[#D7FF3F]">
              13 Intercollegiate Arenas
            </span>
            <span className="border border-[#FF287B]/40 bg-[#FF287B]/10 px-2.5 py-1 text-[#FF287B]">
              Coimbatore · Tamil Nadu · South India
            </span>
          </div>
        </div>
      </section>

      {/* 2. Animated Festival Marquee */}
      <section
        aria-label="Festival highlights ticker"
        className="marquee-wrapper relative z-10 overflow-hidden border-y border-[#FFF4E4]/15 bg-[#D7FF3F] py-4 text-[#09090F]"
      >
        <div className="marquee-track items-center gap-8 pr-8">
          {[...MARQUEE_PHRASES, ...MARQUEE_PHRASES, ...MARQUEE_PHRASES].map((item, idx) => (
            <div key={idx} className="flex shrink-0 items-center gap-8">
              <span className="font-display text-lg font-extrabold tracking-tight uppercase sm:text-xl">
                {item}
              </span>
              <Sparkles className="h-4 w-4 text-[#FF287B]" />
            </div>
          ))}
        </div>
      </section>

      {/* 3. Short Festival Introduction -> links to /about */}
      <section className="relative z-10 py-20 sm:py-28">
        <div className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-14">
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
            <div className="lg:col-span-6">
              <div className="mb-4 flex items-center gap-3">
                <span className="h-px w-10 bg-[#FF287B]" />
                <span className="font-mono-tech text-xs font-semibold tracking-[0.22em] text-[#D7FF3F] uppercase">
                  The Convergence
                </span>
              </div>

              <SplitText
                text="Heritage Rhythm Meets Futuristic Stagecraft."
                as="h2"
                className="font-display text-3xl leading-[1.06] font-extrabold tracking-tight text-[#FFF4E4] sm:text-5xl"
              />

              <p className="mt-5 text-base leading-relaxed text-[#B6AEBD]">
                {festivalConfig.about.storyLead}
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                <MagneticButton
                  as={Link}
                  to="/about"
                  className="inline-flex min-h-[48px] items-center gap-2 border border-[#FFF4E4]/25 bg-[#11111B] px-6 py-3 font-display text-xs font-bold tracking-wider text-[#FFF4E4] uppercase transition-colors hover:border-[#D7FF3F] hover:text-[#D7FF3F]"
                >
                  <span>Read Our Story</span>
                  <ArrowUpRight className="h-4 w-4" />
                </MagneticButton>
                <span className="font-mono-tech text-xs text-[#B6AEBD]">
                  13 Proposed Categories · Open Intercollegiate
                </span>
              </div>
            </div>

            <motion.div
              initial={prefersReduced ? false : { clipPath: 'inset(10% 0% 10% 0%)', opacity: 0.4 }}
              whileInView={{ clipPath: 'inset(0% 0% 0% 0%)', opacity: 1 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.85, ease: [0.16, 1, 0.3, 1] }}
              className="group relative overflow-hidden border border-[#FFF4E4]/15 bg-[#11111B] lg:col-span-6"
            >
              <img
                src={aboutFestivalImg}
                alt="Evening cultural festival stage surrounded by students at twilight"
                loading="lazy"
                className="aspect-[16/10] w-full object-cover transition-transform duration-700 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#09090F] via-transparent to-transparent" />
              <div className="absolute right-5 bottom-5 left-5 flex items-end justify-between gap-3">
                <span className="bg-[#09090F]/85 px-3 py-1 font-mono-tech text-[11px] tracking-widest text-[#D7FF3F] uppercase">
                  EASA Autonomous Campus
                </span>
                <span className="font-editorial text-xl italic text-[#FFF4E4]">Coimbatore</span>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* 4. Featured Events Preview -> links to /events/:slug & /events */}
      <section className="relative z-10 border-t border-[#FFF4E4]/10 bg-[#0D0D16] py-20 sm:py-28">
        <div className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-14">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <span className="font-mono-tech text-xs font-semibold tracking-[0.22em] text-[#FF287B] uppercase">
                Spotlight Arenas
              </span>
              <SplitText
                text="Featured Competitions."
                as="h2"
                className="font-display mt-2 text-3xl font-extrabold tracking-tight text-[#FFF4E4] sm:text-5xl"
              />
            </div>

            <Link
              to="/events"
              className="inline-flex min-h-[46px] items-center gap-2 border border-[#D7FF3F] px-5 py-2.5 font-display text-xs font-extrabold tracking-wider text-[#D7FF3F] uppercase transition-colors hover:bg-[#D7FF3F] hover:text-[#09090F]"
            >
              <Compass className="h-4 w-4" />
              <span>View All 13 Events</span>
            </Link>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-4">
            {featuredEvents.map((ev, idx) => (
              <TiltCard key={ev.id} className="poster-card group flex flex-col justify-between" maxTilt={5}>
                <Link
                  to={`/events/${ev.slug}`}
                  data-cursor="OPEN"
                  className="flex h-full flex-col justify-between focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D7FF3F]"
                >
                  <div>
                    <div className="relative h-56 overflow-hidden border-b border-[#FFF4E4]/10">
                      <img
                        src={ev.image}
                        alt={ev.title}
                        loading="lazy"
                        className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#09090F] via-transparent to-transparent" />
                      <span
                        className="absolute top-3 left-3 px-2.5 py-1 font-mono-tech text-[10px] font-bold tracking-widest text-[#09090F] uppercase"
                        style={{ backgroundColor: ev.accent }}
                      >
                        0{idx + 1} // {ev.category}
                      </span>
                    </div>

                    <div className="p-5">
                      <h3 className="font-display text-xl font-bold text-[#FFF4E4]">{ev.title}</h3>
                      <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[#B6AEBD]">
                        {ev.description}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between border-t border-[#FFF4E4]/10 px-5 py-3.5 font-mono-tech text-[11px] text-[#FFF4E4] uppercase">
                    <span>{ev.participationType}</span>
                    <ArrowUpRight className="h-4 w-4 text-[#D7FF3F] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                  </div>
                </Link>
              </TiltCard>
            ))}
          </div>
        </div>
      </section>

      {/* 5. Festival Highlights Gateway -> /schedule, /gallery, /rules */}
      <section className="relative z-10 py-20 sm:py-28">
        <div className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-14">
          <div className="mb-10">
            <span className="font-mono-tech text-xs font-semibold tracking-[0.22em] text-[#FF641E] uppercase">
              Festival Highlights
            </span>
            <SplitText
              text="Plan Your Two Days."
              as="h2"
              className="font-display mt-2 text-3xl font-extrabold tracking-tight text-[#FFF4E4] sm:text-5xl"
            />
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
            <Link
              to="/schedule"
              className="poster-card group flex flex-col justify-between p-7 transition-colors hover:border-[#7938FF]"
            >
              <div>
                <Calendar className="h-7 w-7 text-[#7938FF]" />
                <h3 className="font-display mt-5 text-2xl font-bold text-[#FFF4E4]">
                  Festival Schedule
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#B6AEBD]">
                  Explore configurable Day 01 & Day 02 arena timelines, inauguration, and
                  valedictory ceremony slots.
                </p>
              </div>
              <span className="mt-8 inline-flex items-center gap-2 font-mono-tech text-xs font-semibold text-[#D7FF3F] uppercase">
                <span>View Timeline</span>
                <ArrowUpRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </span>
            </Link>

            <Link
              to="/gallery"
              className="poster-card group flex flex-col justify-between p-7 transition-colors hover:border-[#FF287B]"
            >
              <div>
                <ImageIcon className="h-7 w-7 text-[#FF287B]" />
                <h3 className="font-display mt-5 text-2xl font-bold text-[#FFF4E4]">
                  Photo & Reel Gallery
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#B6AEBD]">
                  Browse visual frames, stage highlights, and reel previews inside our fullscreen
                  masonry lightbox.
                </p>
              </div>
              <span className="mt-8 inline-flex items-center gap-2 font-mono-tech text-xs font-semibold text-[#FF287B] uppercase">
                <span>Open Archive</span>
                <ArrowUpRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </span>
            </Link>

            <Link
              to="/rules"
              className="poster-card group flex flex-col justify-between p-7 transition-colors hover:border-[#FF641E]"
            >
              <div>
                <ShieldCheck className="h-7 w-7 text-[#FF641E]" />
                <h3 className="font-display mt-5 text-2xl font-bold text-[#FFF4E4]">
                  Rules & Guidelines
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#B6AEBD]">
                  Review intercollegiate eligibility, stage audio protocols, safety norms, and
                  jury evaluation criteria.
                </p>
              </div>
              <span className="mt-8 inline-flex items-center gap-2 font-mono-tech text-xs font-semibold text-[#FF641E] uppercase">
                <span>Read Rulebook</span>
                <ArrowUpRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </span>
            </Link>
          </div>
        </div>
      </section>

      {/* 6. Registration Call-to-Action Banner -> /registration */}
      <section className="relative z-10 pb-24">
        <div className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-14">
          <div className="relative overflow-hidden border border-[#FFF4E4]/20 bg-gradient-to-r from-[#7938FF]/30 via-[#FF287B]/25 to-[#FF641E]/25 p-8 sm:p-14">
            <div className="relative z-10 flex flex-col justify-between gap-8 lg:flex-row lg:items-center">
              <div className="max-w-2xl">
                <span className="font-mono-tech inline-block bg-[#D7FF3F] px-3 py-1 text-[11px] font-bold tracking-widest text-[#09090F] uppercase">
                  Registrations Open
                </span>
                <h2 className="font-display mt-4 text-3xl leading-[1.04] font-extrabold text-[#FFF4E4] sm:text-5xl">
                  Ready To Step Onto The SARVAM 2027 Stage?
                </h2>
                <p className="mt-3 text-sm text-[#FFF4E4]/85 sm:text-base">
                  Lock your solo or squad slot with instant digital pass generation and live
                  duplicate-entry protection.
                </p>
              </div>

              <div className="flex flex-wrap gap-3">
                <MagneticButton
                  as={Link}
                  to="/registration"
                  data-cursor="CLAIM"
                  className="inline-flex min-h-[54px] items-center gap-2.5 bg-[#D7FF3F] px-8 py-4 font-display text-sm font-extrabold tracking-wider text-[#09090F] uppercase transition-colors hover:bg-[#FFF4E4]"
                >
                  <span>Proceed To Registration</span>
                  <ArrowUpRight className="h-5 w-5" />
                </MagneticButton>
              </div>
            </div>
          </div>
        </div>
      </section>
    </PageTransition>
  );
}
