import { Link } from 'react-router-dom';
import { ArrowUp, ArrowUpRight, Sparkles } from 'lucide-react';
import { festivalConfig } from '../../config/festivalConfig';

export default function Footer({ onScrollTop }) {
  return (
    <footer className="relative z-10 overflow-hidden border-t border-[#FFF4E4]/12 bg-[#09090F] pt-16 pb-8">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute right-0 bottom-0 left-0 h-72 opacity-30 blur-[125px]"
        style={{
          background:
            'radial-gradient(ellipse at 50% 100%, rgba(121,56,255,0.65), rgba(255,40,123,0.35), transparent 72%)',
        }}
      />

      <div className="relative z-10 mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-14">
        <div className="grid grid-cols-1 gap-10 pb-12 md:grid-cols-12">
          <div className="md:col-span-5">
            <div className="flex items-center gap-2.5">
              <Sparkles className="h-5 w-5 text-[#D7FF3F]" />
              <span className="font-mono-tech text-xs tracking-[0.22em] text-[#D7FF3F] uppercase">
                Intercollegiate Cultural Festival
              </span>
            </div>
            <p className="mt-4 max-w-md text-sm leading-relaxed text-[#B6AEBD]">
              <strong className="text-[#FFF4E4]">{festivalConfig.brand.institution}</strong>{' '}
              presents SARVAM 2027 — {festivalConfig.brand.heroSubline}
            </p>
            <p className="mt-3 text-xs text-[#B6AEBD]">
              {festivalConfig.contact.addressLine1}, {festivalConfig.contact.addressLine2}
            </p>
          </div>

          <div className="md:col-span-4">
            <h3 className="font-mono-tech text-xs font-semibold tracking-[0.2em] text-[#FFF4E4] uppercase">
              Festival Routes
            </h3>
            <ul className="mt-4 grid grid-cols-2 gap-x-6 gap-y-2">
              {festivalConfig.footerLinks.map((item) => (
                <li key={item.to}>
                  <Link
                    to={item.to}
                    className="inline-flex min-h-[36px] items-center text-sm text-[#B6AEBD] transition-colors hover:text-[#D7FF3F]"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="md:col-span-3">
            <h3 className="font-mono-tech text-xs font-semibold tracking-[0.2em] text-[#FFF4E4] uppercase">
              Connect & Portals
            </h3>
            <ul className="mt-4 space-y-2">
              {festivalConfig.contact.socials.map((soc) => (
                <li key={soc.label}>
                  <a
                    href={soc.href}
                    target="_blank"
                    rel="noreferrer"
                    className="group inline-flex items-center gap-1.5 text-sm text-[#B6AEBD] transition-colors hover:text-[#FFF4E4]"
                  >
                    <span>{soc.label}</span>
                    <span className="font-mono-tech text-[11px] text-[#FFF4E4]/40">
                      ({soc.handle})
                    </span>
                    <ArrowUpRight className="h-3.5 w-3.5 opacity-60 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                  </a>
                </li>
              ))}
            </ul>

            <button
              type="button"
              onClick={onScrollTop}
              className="mt-6 inline-flex min-h-[44px] items-center gap-2 border border-[#FFF4E4]/20 bg-[#11111B] px-4 py-2 font-mono-tech text-xs text-[#FFF4E4] uppercase transition-colors hover:border-[#D7FF3F] hover:text-[#D7FF3F]"
            >
              <ArrowUp className="h-3.5 w-3.5" />
              <span>Back to Top</span>
            </button>
          </div>
        </div>

        {/* Oversized SARVAM 2027 Display Wordmark */}
        <div className="border-y border-[#FFF4E4]/12 py-6 text-center select-none sm:py-9">
          <div className="font-display text-[clamp(2.4rem,9vw,8.4rem)] leading-[0.9] font-extrabold tracking-[-0.04em] whitespace-nowrap uppercase">
            <span className="text-gradient-chaos">SARVAM</span>{' '}
            <span className="text-stroke-ivory">2027</span>
          </div>
        </div>

        <div className="mt-6 flex flex-col items-center justify-between gap-3 text-center text-xs text-[#B6AEBD] sm:flex-row sm:text-left">
          <p>© 2027 SARVAM · {festivalConfig.brand.institution}. All rights reserved.</p>
          <p className="font-mono-tech text-[11px] tracking-wider uppercase">
            The Stage Is Yours · EASA Autonomous
          </p>
        </div>
      </div>
    </footer>
  );
}
