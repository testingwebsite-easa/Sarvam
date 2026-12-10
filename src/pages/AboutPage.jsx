import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowUpRight, Award, Flame, Layers, Sparkles, Users } from 'lucide-react';
import { festivalConfig } from '../config/festivalConfig';
import RouteMeta from '../components/common/RouteMeta';
import PageTransition from '../components/layout/PageTransition';
import SplitText from '../components/common/SplitText';
import TiltCard from '../components/common/TiltCard';
import MagneticButton from '../components/common/MagneticButton';
import aboutImg from '../assets/images/about-festival.webp';
import soloDanceImg from '../assets/images/solo-dance.webp';
import rangoliImg from '../assets/images/rangoli.webp';

const statIcons = {
  colleges: Layers,
  events: Sparkles,
  participants: Flame,
  prizes: Award,
};

export default function AboutPage() {
  const prefersReduced = useReducedMotion();

  return (
    <PageTransition>
      <RouteMeta
        title="About SARVAM 2027 · EASA Coimbatore"
        description="Discover the vision, history, and organizing committee of SARVAM 2027 at EASA College of Engineering and Technology (Autonomous), Navakkarai, Coimbatore, Tamil Nadu."
        keywords={[
          'About SARVAM 2027',
          'EASA College of Engineering and Technology Coimbatore',
          'Coimbatore autonomous college fest',
        ]}
      />

      <div className="relative z-10 pt-28 pb-24 sm:pt-36">
        <div className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-14">
          {/* Editorial Header */}
          <div className="border-b border-[#FFF4E4]/15 pb-12">
            <span className="font-mono-tech text-xs font-semibold tracking-[0.22em] text-[#D7FF3F] uppercase">
              About SARVAM 2027
            </span>
            <SplitText
              text="Where Engineering Precision Meets Cultural Fire."
              as="h1"
              className="font-display mt-3 max-w-4xl text-4xl leading-[1.02] font-extrabold tracking-tight text-[#FFF4E4] sm:text-6xl lg:text-7xl"
            />
            <p className="font-editorial mt-4 text-2xl italic text-[#FF287B] sm:text-3xl">
              {festivalConfig.brand.institution}
            </p>
          </div>

          {/* Storytelling Spread */}
          <div className="mt-14 grid grid-cols-1 gap-10 lg:grid-cols-12">
            <div className="space-y-6 lg:col-span-6">
              <h2 className="font-display text-2xl font-bold text-[#FFF4E4] sm:text-3xl">
                Festival History & Cultural Vision
              </h2>
              <p className="text-base leading-relaxed text-[#FFF4E4]/85">
                {festivalConfig.about.storyLead}
              </p>
              <p className="text-base leading-relaxed text-[#B6AEBD]">
                {festivalConfig.about.historyParagraph}
              </p>

              {/* Editorial Callout Quote */}
              <blockquote className="border-l-2 border-[#D7FF3F] bg-[#11111B] p-6">
                <p className="font-editorial text-2xl italic leading-snug text-[#FFF4E4]">
                  “A stage built not merely for applause, but for students across disciplines to
                  turn heritage craft and modern experimentation into unforgettable live moments.”
                </p>
                <footer className="mt-3 font-mono-tech text-xs tracking-wider text-[#D7FF3F] uppercase">
                  SARVAM 2027 Cultural Manifesto
                </footer>
              </blockquote>
            </div>

            {/* Cultural Photography Collage */}
            <div className="grid grid-cols-12 gap-4 lg:col-span-6">
              <motion.div
                initial={prefersReduced ? false : { opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                className="col-span-12 overflow-hidden border border-[#FFF4E4]/15"
              >
                <img
                  src={aboutImg}
                  alt="Amphitheatre cultural festival illumination at EASA campus"
                  className="aspect-[16/9] w-full object-cover"
                />
              </motion.div>
              <motion.div
                initial={prefersReduced ? false : { opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                className="col-span-6 overflow-hidden border border-[#FFF4E4]/15"
              >
                <img
                  src={soloDanceImg}
                  alt="Classical contemporary fusion dancer in motion"
                  loading="lazy"
                  className="aspect-[4/3] w-full object-cover"
                />
              </motion.div>
              <motion.div
                initial={prefersReduced ? false : { opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                className="col-span-6 overflow-hidden border border-[#FFF4E4]/15"
              >
                <img
                  src={rangoliImg}
                  alt="Traditional South Indian geometric rangoli floor artistry"
                  loading="lazy"
                  className="aspect-[4/3] w-full object-cover"
                />
              </motion.div>
            </div>
          </div>

          {/* Configurable Festival Metrics */}
          <div className="mt-20">
            <div className="mb-6 flex flex-wrap items-end justify-between gap-2">
              <h2 className="font-display text-2xl font-bold text-[#FFF4E4] sm:text-3xl">
                2027 Edition Snapshot
              </h2>
              <span className="font-mono-tech text-xs text-[#B6AEBD] uppercase">
                Metrics configurable in festivalConfig.js
              </span>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {festivalConfig.stats.map((stat) => {
                const Icon = statIcons[stat.id] || Sparkles;
                const val = stat.value !== null ? String(stat.value) : stat.fallbackDisplay;
                return (
                  <TiltCard key={stat.id} className="poster-card p-6" maxTilt={4}>
                    <div className="flex items-center justify-between">
                      <Icon className="h-5 w-5" style={{ color: stat.accent }} />
                      <span className="font-mono-tech text-[10px] tracking-widest text-[#B6AEBD] uppercase">
                        {stat.value !== null ? 'Proposed' : 'Configurable'}
                      </span>
                    </div>
                    <div className="mt-5 flex items-baseline gap-2">
                      <span className="font-display text-4xl font-extrabold text-[#FFF4E4] tabular-nums">
                        {val}
                      </span>
                      <span className="font-mono-tech text-xs text-[#B6AEBD] uppercase">
                        {stat.unit}
                      </span>
                    </div>
                    <h3 className="mt-2 text-sm font-bold text-[#FFF4E4]">{stat.label}</h3>
                    <p className="mt-1 text-xs text-[#B6AEBD]">{stat.statusText}</p>
                  </TiltCard>
                );
              })}
            </div>
          </div>

          {/* Festival Objectives */}
          <div className="mt-20">
            <span className="font-mono-tech text-xs font-semibold tracking-[0.22em] text-[#FF641E] uppercase">
              Core Pillars
            </span>
            <h2 className="font-display mt-2 text-3xl font-extrabold text-[#FFF4E4] sm:text-4xl">
              Festival Objectives
            </h2>

            <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-2">
              {festivalConfig.about.objectives.map((obj) => (
                <div
                  key={obj.code}
                  className="border border-[#FFF4E4]/12 bg-[#11111B] p-6 sm:p-8"
                >
                  <span
                    className="font-mono-tech inline-block px-2.5 py-1 text-xs font-bold text-[#09090F]"
                    style={{ backgroundColor: obj.accent }}
                  >
                    PILLAR {obj.code}
                  </span>
                  <h3 className="font-display mt-4 text-xl font-bold text-[#FFF4E4] sm:text-2xl">
                    {obj.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#B6AEBD]">
                    {obj.description}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Organizing Committee (Configurable) */}
          <div className="mt-20">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <span className="font-mono-tech text-xs font-semibold tracking-[0.22em] text-[#7938FF] uppercase">
                  Leadership & Operations
                </span>
                <h2 className="font-display mt-2 text-3xl font-extrabold text-[#FFF4E4] sm:text-4xl">
                  Organizing Committee
                </h2>
              </div>
              <MagneticButton
                as={Link}
                to="/contact"
                className="inline-flex min-h-[46px] items-center gap-2 border border-[#D7FF3F] px-5 py-2.5 font-display text-xs font-bold tracking-wider text-[#D7FF3F] uppercase hover:bg-[#D7FF3F] hover:text-[#09090F]"
              >
                <span>Contact Committee</span>
                <ArrowUpRight className="h-4 w-4" />
              </MagneticButton>
            </div>

            <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {festivalConfig.about.committee.map((member) => (
                <div
                  key={member.role}
                  className="flex flex-col justify-between border border-[#FFF4E4]/12 bg-[#11111B] p-6"
                >
                  <div>
                    <div className="flex items-center gap-2 text-[#FF287B]">
                      <Users className="h-4 w-4" />
                      <span className="font-mono-tech text-[11px] font-semibold uppercase">
                        {member.role}
                      </span>
                    </div>
                    <h3 className="font-display mt-3 text-lg font-bold text-[#FFF4E4]">
                      {member.title}
                    </h3>
                    <p className="mt-1 text-xs text-[#B6AEBD]">{member.division}</p>
                  </div>
                  <a
                    href={`mailto:${member.email}`}
                    className="mt-5 font-mono-tech text-xs text-[#D7FF3F] hover:underline"
                  >
                    {member.email}
                  </a>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </PageTransition>
  );
}
