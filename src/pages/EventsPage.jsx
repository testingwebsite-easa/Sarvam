import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowUpRight, Search, ShieldCheck, User, Users } from 'lucide-react';
import { eventCategories } from '../config/eventsData';
import { festivalConfig } from '../config/festivalConfig';
import { useFestivalData } from '../context/FestivalDataContext';
import RouteMeta from '../components/common/RouteMeta';
import PageTransition from '../components/layout/PageTransition';
import SplitText from '../components/common/SplitText';
import TiltCard from '../components/common/TiltCard';

export default function EventsPage() {
  const prefersReduced = useReducedMotion();
  const { events } = useFestivalData();
  const [activeCategory, setActiveCategory] = useState('All');
  const [query, setQuery] = useState('');

  const filteredEvents = useMemo(() => {
    const q = query.trim().toLowerCase();
    return events.filter((ev) => {
      const catOk = activeCategory === 'All' || ev.category === activeCategory;
      const queryOk =
        !q ||
        ev.title.toLowerCase().includes(q) ||
        ev.tagline.toLowerCase().includes(q) ||
        ev.category.toLowerCase().includes(q);
      return catOk && queryOk;
    });
  }, [events, activeCategory, query]);

  const eventsListSchema = useMemo(
    () => ({
      '@context': 'https://schema.org',
      '@type': 'ItemList',
      name: 'SARVAM 2027 Coimbatore Intercollegiate Events',
      numberOfItems: events.length,
      itemListElement: events.map((ev, idx) => ({
        '@type': 'ListItem',
        position: idx + 1,
        name: `${ev.title} — SARVAM 2027 Coimbatore`,
        url: `${festivalConfig.seo.siteUrl}/events/${ev.slug}`,
      })),
    }),
    [events]
  );

  return (
    <PageTransition>
      <RouteMeta
        title="All Events in Coimbatore"
        description="Browse all 13 intercollegiate competitions in Coimbatore at SARVAM 2027 — Solo Dance, Group Dance, Battle of Bands, Fashion Show, Short Film, Photography, Gaming, and Technical Events at EASA College."
        keywords={[
          'Coimbatore college fest events',
          'Group Dance competition Coimbatore',
          'Battle of Bands Coimbatore',
          'Fashion Show Tamil Nadu',
          'Short Film Photography Gaming Technical Events Coimbatore',
        ]}
        schema={eventsListSchema}
      />

      <div className="relative z-10 pt-28 pb-24 sm:pt-36">
        <div className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-14">
          {/* Page Header */}
          <div className="flex flex-col gap-6 border-b border-[#FFF4E4]/15 pb-10 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <span className="font-mono-tech text-xs font-semibold tracking-[0.22em] text-[#FF287B] uppercase">
                Competition Directory · 13 Arenas
              </span>
              <SplitText
                text="Choose Your Arena."
                as="h1"
                className="font-display mt-3 text-4xl leading-[1.02] font-extrabold tracking-tight text-[#FFF4E4] sm:text-6xl"
              />
              <p className="mt-3 max-w-2xl text-sm text-[#B6AEBD] sm:text-base">
                Select any festival poster below to inspect full guidelines, eligibility, venue
                slots, coordinator desk, and registration options.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 sm:flex-nowrap">
              <div className="relative w-full sm:w-64 lg:w-72">
                <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#B6AEBD]" />
                <input
                  type="search"
                  aria-label="Search events"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search dance, bands, gaming..."
                  className="min-h-[46px] w-full border border-[#FFF4E4]/20 bg-[#11111B] pr-4 pl-10 text-sm text-[#FFF4E4] placeholder:text-[#B6AEBD]/50 focus:border-[#D7FF3F] focus:outline-none"
                />
              </div>

              <Link
                to="/rules"
                className="inline-flex min-h-[46px] items-center gap-2 border border-[#FFF4E4]/20 bg-[#11111B] px-4 py-2.5 font-mono-tech text-xs font-semibold text-[#D7FF3F] uppercase hover:border-[#D7FF3F]"
              >
                <ShieldCheck className="h-4 w-4" />
                <span>General Rules</span>
              </Link>
            </div>
          </div>

          {/* Category Filter Bar */}
          <div
            role="tablist"
            aria-label="Event category filters"
            className="mt-8 flex flex-wrap gap-2"
          >
            {eventCategories.map((cat) => {
              const selected = activeCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setActiveCategory(cat)}
                  className={`relative min-h-[44px] px-4 py-2 font-mono-tech text-xs font-bold tracking-wider uppercase transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D7FF3F] ${
                    selected
                      ? 'bg-[#D7FF3F] text-[#09090F]'
                      : 'border border-[#FFF4E4]/15 bg-[#11111B] text-[#B6AEBD] hover:text-[#FFF4E4]'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>

          {/* Poster-Style Event Cards Grid */}
          {filteredEvents.length === 0 ? (
            <div className="mt-12 border border-[#FFF4E4]/15 bg-[#11111B] p-12 text-center">
              <p className="font-display text-2xl font-bold text-[#FFF4E4]">No events matched</p>
              <button
                type="button"
                onClick={() => {
                  setActiveCategory('All');
                  setQuery('');
                }}
                className="mt-4 min-h-[44px] bg-[#D7FF3F] px-5 py-2 font-mono-tech text-xs font-bold text-[#09090F] uppercase"
              >
                Reset Filters
              </button>
            </div>
          ) : (
            <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              {filteredEvents.map((ev, index) => (
                <motion.article
                  key={ev.id}
                  layout={!prefersReduced}
                  initial={prefersReduced ? false : { opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.1 }}
                  transition={{ duration: 0.4, delay: Math.min(index * 0.04, 0.2) }}
                >
                  <TiltCard
                    data-cursor="DETAILS"
                    className="poster-card group flex h-full flex-col justify-between"
                    maxTilt={4.5}
                  >
                    <div>
                      {/* Poster Top Stamp Strip */}
                      <div className="flex items-center justify-between border-b border-[#FFF4E4]/12 px-5 py-3">
                        <span className="font-mono-tech text-xs font-bold text-[#FFF4E4]">
                          NO. {String(index + 1).padStart(2, '0')}
                        </span>
                        <span
                          className="px-2.5 py-0.5 font-mono-tech text-[10px] font-bold tracking-wider text-[#09090F] uppercase"
                          style={{ backgroundColor: ev.accent }}
                        >
                          {ev.category}
                        </span>
                      </div>

                      {/* Poster Image Frame */}
                      <Link to={`/events/${ev.slug}`} className="block overflow-hidden">
                        <div className="relative h-60 overflow-hidden bg-[#09090F]">
                          <img
                            src={ev.image}
                            alt={`${ev.title} — ${ev.tagline}`}
                            loading="lazy"
                            className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-[#11111B] via-transparent to-transparent" />
                          <span className="absolute right-3 bottom-3 inline-flex items-center gap-1.5 border border-[#FFF4E4]/20 bg-[#09090F]/85 px-2.5 py-1 font-mono-tech text-[10px] text-[#FFF4E4]">
                            {ev.isTeam ? <Users className="h-3 w-3 text-[#D7FF3F]" /> : <User className="h-3 w-3 text-[#D7FF3F]" />}
                            {ev.participationType}
                          </span>
                        </div>
                      </Link>

                      {/* Poster Typography & Meta */}
                      <div className="p-6">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h2 className="font-display text-2xl font-extrabold text-[#FFF4E4]">
                              <Link
                                to={`/events/${ev.slug}`}
                                className="transition-colors hover:text-[#D7FF3F]"
                              >
                                {ev.title}
                              </Link>
                            </h2>
                            <p className="font-editorial mt-0.5 text-lg italic" style={{ color: ev.accent }}>
                              {ev.tagline}
                            </p>
                          </div>
                          <span className="font-mono-tech shrink-0 border border-[#FFF4E4]/15 px-2 py-1 text-[10px] text-[#FFF4E4] uppercase">
                            {ev.feeDisplay}
                          </span>
                        </div>

                        <p className="mt-3 line-clamp-2 text-sm leading-relaxed text-[#B6AEBD]">
                          {ev.description}
                        </p>
                      </div>
                    </div>

                    {/* Poster Action Bar */}
                    <div className="grid grid-cols-2 border-t border-[#FFF4E4]/12">
                      <Link
                        to={`/events/${ev.slug}`}
                        className="flex min-h-[48px] items-center justify-center border-r border-[#FFF4E4]/12 px-4 font-mono-tech text-xs font-semibold text-[#FFF4E4] uppercase transition-colors hover:bg-[#FFF4E4]/5 hover:text-[#D7FF3F]"
                      >
                        Event Details
                      </Link>
                      <Link
                        to={`/registration?event=${ev.slug}`}
                        className="flex min-h-[48px] items-center justify-center gap-1.5 bg-[#D7FF3F] px-4 font-display text-xs font-extrabold text-[#09090F] uppercase transition-colors hover:bg-[#FFF4E4]"
                      >
                        <span>Register</span>
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </TiltCard>
                </motion.article>
              ))}
            </div>
          )}
        </div>
      </div>
    </PageTransition>
  );
}
