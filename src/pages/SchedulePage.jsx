import { useEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { motion, useReducedMotion } from 'framer-motion';
import { Calendar, Clock, MapPin, Sparkles } from 'lucide-react';
import { useFestivalData } from '../context/FestivalDataContext';
import RouteMeta from '../components/common/RouteMeta';
import PageTransition from '../components/layout/PageTransition';
import SplitText from '../components/common/SplitText';

gsap.registerPlugin(ScrollTrigger);

const SCHEDULE_CATEGORIES = [
  'All Tracks',
  'Ceremony & Desk',
  'Performing Arts',
  'Stage & Theatre',
  'Visual & Fine Arts',
  'Digital & Technical',
];

export default function SchedulePage() {
  const prefersReduced = useReducedMotion();
  const { schedule } = useFestivalData();
  const [selectedDay, setSelectedDay] = useState('all');
  const [selectedCategory, setSelectedCategory] = useState('All Tracks');
  const timelineRef = useRef(null);
  const beamRef = useRef(null);

  const combinedItems = useMemo(() => {
    const days =
      selectedDay === 'all'
        ? schedule.days
        : schedule.days.filter((d) => d.id === selectedDay);

    return days.flatMap((day) =>
      day.items
        .filter((item) => {
          if (selectedCategory === 'All Tracks') return true;
          if (selectedCategory === 'Ceremony & Desk') {
            return (
              item.category.includes('Ceremony') || item.category.includes('Desk')
            );
          }
          if (selectedCategory === 'Performing Arts') {
            return item.category.includes('Performing Arts') || item.category.includes('Finale');
          }
          return item.category === selectedCategory;
        })
        .map((item) => ({ ...item, dayLabel: day.label, dateLabel: day.dateLabel }))
    );
  }, [schedule, selectedDay, selectedCategory]);

  useEffect(() => {
    if (prefersReduced || !timelineRef.current || !beamRef.current) return;

    const ctx = gsap.context(() => {
      gsap.fromTo(
        beamRef.current,
        { scaleY: 0 },
        {
          scaleY: 1,
          ease: 'none',
          transformOrigin: 'top center',
          scrollTrigger: {
            trigger: timelineRef.current,
            start: 'top 75%',
            end: 'bottom 80%',
            scrub: 0.6,
          },
        }
      );
    }, timelineRef);

    return () => ctx.revert();
  }, [selectedDay, selectedCategory, prefersReduced]);

  return (
    <PageTransition>
      <RouteMeta
        title="Festival Schedule"
        description="Interactive Day 01 & Day 02 festival timeline with venue and track filters for SARVAM 2027 at EASA College of Engineering and Technology."
      />

      <div className="relative z-10 pt-28 pb-24 sm:pt-36">
        <div className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-14">
          <div className="flex flex-col gap-6 border-b border-[#FFF4E4]/15 pb-10 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <span className="font-mono-tech text-xs font-semibold tracking-[0.22em] text-[#D7FF3F] uppercase">
                Festival Timeline · Configurable Slots
              </span>
              <SplitText
                text="Two Days Across Every Arena."
                as="h1"
                className="font-display mt-3 text-4xl leading-[1.02] font-extrabold tracking-tight text-[#FFF4E4] sm:text-6xl"
              />
              <p className="mt-3 max-w-2xl text-sm text-[#B6AEBD] sm:text-base">
                {schedule.configNote}
              </p>
            </div>

            {/* Day Filter Tabs */}
            <div
              role="tablist"
              aria-label="Filter schedule by festival day"
              className="inline-flex border border-[#FFF4E4]/15 bg-[#11111B] p-1"
            >
              {[
                { id: 'all', label: 'All Days' },
                ...schedule.days.map((d) => ({ id: d.id, label: d.label })),
              ].map((tab) => {
                const active = selectedDay === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setSelectedDay(tab.id)}
                    className={`min-h-[44px] whitespace-nowrap px-5 py-2 font-mono-tech text-xs font-bold uppercase transition-colors ${
                      active
                        ? 'bg-[#D7FF3F] text-[#09090F]'
                        : 'text-[#B6AEBD] hover:text-[#FFF4E4]'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Category Filter Chips */}
          <div className="mt-6 flex flex-wrap gap-2">
            {SCHEDULE_CATEGORIES.map((cat) => {
              const active = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`min-h-[40px] px-3.5 py-1.5 font-mono-tech text-[11px] font-semibold uppercase transition-colors ${
                    active
                      ? 'border border-[#FF287B] bg-[#FF287B]/20 text-[#FFF4E4]'
                      : 'border border-[#FFF4E4]/12 bg-[#11111B] text-[#B6AEBD] hover:text-[#FFF4E4]'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>

          {/* Vertical Animated Timeline */}
          <div ref={timelineRef} className="relative mt-12 pl-6 sm:pl-12">
            <div
              aria-hidden="true"
              className="absolute top-2 bottom-2 left-2 w-[2px] bg-[#FFF4E4]/12 sm:left-4"
            />
            <div
              ref={beamRef}
              aria-hidden="true"
              className="absolute top-2 bottom-2 left-2 w-[2px] origin-top bg-gradient-to-b from-[#D7FF3F] via-[#FF287B] to-[#7938FF] sm:left-4"
            />

            {combinedItems.length === 0 ? (
              <div className="border border-[#FFF4E4]/12 bg-[#11111B] p-10 text-center">
                <p className="font-display text-xl font-bold text-[#FFF4E4]">
                  No slots match this filter combination
                </p>
              </div>
            ) : (
              <div className="space-y-5">
                {combinedItems.map((item, idx) => (
                  <motion.article
                    key={item.id}
                    initial={prefersReduced ? false : { opacity: 0, x: -16 }}
                    whileInView={{ opacity: 1, x: 0 }}
                    viewport={{ once: true, amount: 0.2 }}
                    transition={{ duration: 0.4, delay: Math.min(idx * 0.05, 0.2) }}
                    className={`relative border p-6 sm:p-7 ${
                      item.highlight
                        ? 'poster-card'
                        : 'border-[#FFF4E4]/12 bg-[#11111B]'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`absolute top-8 -left-[25px] flex h-4 w-4 items-center justify-center rounded-full border-2 sm:-left-[41px] ${
                        item.highlight
                          ? 'border-[#D7FF3F] bg-[#09090F]'
                          : 'border-[#FF287B] bg-[#09090F]'
                      }`}
                    >
                      <span className="h-1.5 w-1.5 rounded-full bg-[#FFF4E4]" />
                    </span>

                    <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                      <div className="space-y-2 md:max-w-2xl">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1.5 bg-[#D7FF3F] px-2.5 py-0.5 font-mono-tech text-[10px] font-bold text-[#09090F] uppercase">
                            <Calendar className="h-3 w-3" />
                            {item.dayLabel}
                          </span>
                          <span className="inline-flex items-center gap-1.5 border border-[#FFF4E4]/15 bg-[#09090F] px-2.5 py-0.5 font-mono-tech text-[11px] text-[#FFF4E4]">
                            <Clock className="h-3 w-3 text-[#D7FF3F]" />
                            {item.timeSlot}
                          </span>
                          <span className="border border-[#FF287B]/40 bg-[#FF287B]/12 px-2.5 py-0.5 font-mono-tech text-[10px] text-[#FF287B] uppercase">
                            {item.category}
                          </span>
                          {item.highlight && (
                            <span className="inline-flex items-center gap-1 font-mono-tech text-[10px] text-[#FF641E] uppercase">
                              <Sparkles className="h-3 w-3" />
                              Keynote Stage
                            </span>
                          )}
                        </div>

                        <h2 className="font-display text-xl font-bold text-[#FFF4E4] sm:text-2xl">
                          {item.title}
                        </h2>
                        <p className="text-sm leading-relaxed text-[#B6AEBD]">
                          {item.description}
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-2 border border-[#FFF4E4]/15 bg-[#09090F] px-4 py-2.5 font-mono-tech text-xs text-[#FFF4E4]">
                        <MapPin className="h-4 w-4 text-[#FF641E]" />
                        <span>{item.venue}</span>
                      </div>
                    </div>
                  </motion.article>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </PageTransition>
  );
}
