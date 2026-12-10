import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, CheckCircle2, ShieldCheck } from 'lucide-react';
import { rulesSections } from '../config/rulesData';
import RouteMeta from '../components/common/RouteMeta';
import PageTransition from '../components/layout/PageTransition';
import SplitText from '../components/common/SplitText';
import MagneticButton from '../components/common/MagneticButton';

export default function RulesPage() {
  const [activeId, setActiveId] = useState('all');

  const visibleSections =
    activeId === 'all'
      ? rulesSections
      : rulesSections.filter((sec) => sec.id === activeId);

  const rulesFaqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: rulesSections.map((sec) => ({
      '@type': 'Question',
      name: `What are the SARVAM 2027 guidelines for ${sec.title}?`,
      acceptedAnswer: {
        '@type': 'Answer',
        text: sec.items.join(' '),
      },
    })),
  };

  return (
    <PageTransition>
      <RouteMeta
        title="General Rules & Guidelines"
        description="Official intercollegiate eligibility, audio track rules, stage discipline, and judging standards for SARVAM 2027 at EASA College of Engineering and Technology, Coimbatore."
        keywords={[
          'SARVAM 2027 rules',
          'Coimbatore intercollegiate fest eligibility',
          'EASA College cultural fest guidelines',
        ]}
        schema={rulesFaqSchema}
      />

      <div className="relative z-10 pt-28 pb-24 sm:pt-36">
        <div className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-14">
          <div className="flex flex-col gap-6 border-b border-[#FFF4E4]/15 pb-10 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <span className="font-mono-tech inline-flex items-center gap-2 text-xs font-semibold tracking-[0.22em] text-[#FF641E] uppercase">
                <ShieldCheck className="h-4 w-4" />
                SARVAM 2027 Rulebook
              </span>
              <SplitText
                text="General Rules & Guidelines."
                as="h1"
                className="font-display mt-3 text-4xl leading-[1.02] font-extrabold tracking-tight text-[#FFF4E4] sm:text-6xl"
              />
              <p className="mt-3 max-w-2xl text-sm text-[#B6AEBD] sm:text-base">
                Campus-wide regulations governing all intercollegiate contingents at EASA College
                of Engineering and Technology (Autonomous).
              </p>
            </div>

            <MagneticButton
              as={Link}
              to="/registration"
              className="inline-flex min-h-[48px] items-center gap-2 self-start bg-[#D7FF3F] px-6 py-3 font-display text-xs font-extrabold tracking-wider text-[#09090F] uppercase"
            >
              <span>Proceed To Registration</span>
              <ArrowUpRight className="h-4 w-4" />
            </MagneticButton>
          </div>

          {/* Section Filter Pills */}
          <div className="mt-8 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setActiveId('all')}
              className={`min-h-[44px] px-4 py-2 font-mono-tech text-xs font-bold uppercase ${
                activeId === 'all'
                  ? 'bg-[#D7FF3F] text-[#09090F]'
                  : 'border border-[#FFF4E4]/15 bg-[#11111B] text-[#B6AEBD] hover:text-[#FFF4E4]'
              }`}
            >
              All Sections
            </button>
            {rulesSections.map((sec) => (
              <button
                key={sec.id}
                type="button"
                onClick={() => setActiveId(sec.id)}
                className={`min-h-[44px] px-4 py-2 font-mono-tech text-xs font-bold uppercase ${
                  activeId === sec.id
                    ? 'bg-[#D7FF3F] text-[#09090F]'
                    : 'border border-[#FFF4E4]/15 bg-[#11111B] text-[#B6AEBD] hover:text-[#FFF4E4]'
                }`}
              >
                {sec.title}
              </button>
            ))}
          </div>

          {/* Guidelines Grid */}
          <div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-2">
            {visibleSections.map((sec) => (
              <section key={sec.id} className="poster-card p-6 sm:p-8">
                <span
                  className="inline-block px-2.5 py-1 font-mono-tech text-[10px] font-bold tracking-widest text-[#09090F] uppercase"
                  style={{ backgroundColor: sec.accent }}
                >
                  {sec.tag}
                </span>
                <h2 className="font-display mt-4 text-2xl font-bold text-[#FFF4E4]">
                  {sec.title}
                </h2>
                <ul className="mt-5 space-y-3.5">
                  {sec.items.map((item, idx) => (
                    <li
                      key={idx}
                      className="flex items-start gap-3 border-t border-[#FFF4E4]/10 pt-3.5 text-sm leading-relaxed text-[#B6AEBD]"
                    >
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#D7FF3F]" />
                      <span className="text-[#FFF4E4]/90">{item}</span>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </div>
      </div>
    </PageTransition>
  );
}
