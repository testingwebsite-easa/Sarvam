import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Menu, X, ArrowUpRight } from 'lucide-react';
import { festivalConfig } from '../../config/festivalConfig';
import MagneticButton from '../common/MagneticButton';

export default function Navbar() {
  const location = useLocation();
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 36);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const handleKey = (e) => {
      if (e.key === 'Escape' && mobileOpen) setMobileOpen(false);
    };
    window.addEventListener('keydown', handleKey);
    document.body.style.overflow = mobileOpen ? 'hidden' : '';
    return () => {
      window.removeEventListener('keydown', handleKey);
      document.body.style.overflow = '';
    };
  }, [mobileOpen]);

  return (
    <>
      <header
        className={`fixed top-0 right-0 left-0 z-[100] transition-all duration-300 ${
          scrolled ? 'py-2.5' : 'py-4'
        }`}
      >
        <div className="mx-auto max-w-[1040px] px-4 sm:px-6">
          <nav
            aria-label="Primary navigation"
            className={`flex items-center justify-between rounded-full border px-5 py-2 transition-all duration-300 sm:px-6 ${
              scrolled
                ? 'border-white/18 bg-[#0A0412]/88 shadow-[0_14px_40px_rgba(0,0,0,0.65)] backdrop-blur-xl'
                : 'border-white/14 bg-[#0A0412]/55 backdrop-blur-xl'
            }`}
          >
            {/* SARVAM '27 Minimal Brand Mark */}
            <Link
              to="/"
              className="flex min-h-[40px] items-center gap-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFE07A]"
            >
              <span className="font-display text-sm font-extrabold tracking-[0.06em] text-white uppercase sm:text-base">
                SARVAM <span className="text-[#A855F7]">&apos;27</span>
              </span>
            </Link>

            {/* Desktop Route Links */}
            <ul className="hidden items-center gap-1 lg:flex">
              {festivalConfig.navigation.map((item) => (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    end={item.to === '/'}
                    className={({ isActive }) =>
                      `relative flex min-h-[40px] items-center px-3 py-1.5 text-xs font-medium tracking-wide transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFE07A] ${
                        isActive ? 'text-white' : 'text-white/70 hover:text-white'
                      }`
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <span>{item.label}</span>
                        {isActive && (
                          <motion.span
                            layoutId="nav-active-underline"
                            transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                            className="absolute right-3 bottom-1 left-3 h-[1.5px] bg-white"
                          />
                        )}
                      </>
                    )}
                  </NavLink>
                </li>
              ))}
            </ul>

            {/* Desktop White Pill Register CTA + Mobile Menu Toggle */}
            <div className="flex items-center gap-2">
              <MagneticButton
                as={Link}
                to="/registration"
                data-cursor="REGISTER"
                className="group hidden min-h-[38px] items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-bold text-[#0B0414] shadow-[0_4px_18px_rgba(255,255,255,0.16)] transition-all hover:bg-[#F3E8FF] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFE07A] sm:inline-flex"
              >
                <span>Register Now</span>
                <ArrowUpRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </MagneticButton>

              <button
                type="button"
                aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
                aria-expanded={mobileOpen}
                aria-controls="mobile-nav-drawer"
                onClick={() => setMobileOpen((prev) => !prev)}
                className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-full border border-white/20 bg-white/8 text-white transition-colors hover:border-white/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFE07A] lg:hidden"
              >
                {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
              </button>
            </div>
          </nav>
        </div>
      </header>

      {/* Fullscreen Animated Mobile Navigation Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            id="mobile-nav-drawer"
            role="dialog"
            aria-modal="true"
            aria-label="Mobile Navigation"
            initial={{ opacity: 0, clipPath: 'inset(0% 0% 100% 0%)' }}
            animate={{ opacity: 1, clipPath: 'inset(0% 0% 0% 0%)' }}
            exit={{ opacity: 0, clipPath: 'inset(0% 0% 100% 0%)' }}
            transition={{ duration: 0.38, ease: [0.16, 1, 0.3, 1] }}
            className="fixed inset-0 z-[95] flex flex-col justify-between bg-[#080210]/98 px-6 pt-28 pb-10 backdrop-blur-xl lg:hidden"
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-24 right-0 h-80 w-80 rounded-full bg-[#7938FF]/30 blur-[120px]"
            />

            <nav aria-label="Mobile links" className="relative z-10 overflow-y-auto">
              <ul className="space-y-1.5">
                {[...festivalConfig.navigation, { label: 'Rules & Guidelines', to: '/rules' }].map(
                  (item, idx) => (
                    <motion.li
                      key={item.to}
                      initial={{ opacity: 0, x: -18 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: 0.04 + idx * 0.035 }}
                    >
                      <NavLink
                        to={item.to}
                        end={item.to === '/'}
                        onClick={() => setMobileOpen(false)}
                        className={({ isActive }) =>
                          `font-display flex min-h-[48px] items-center justify-between border-b border-white/10 py-2 text-2xl font-bold tracking-tight transition-colors ${
                            isActive ? 'text-[#FFE07A]' : 'text-white hover:text-[#D8B4FE]'
                          }`
                        }
                      >
                        <span>{item.label}</span>
                        <span className="font-mono-tech text-xs text-[#B6AEBD]">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                      </NavLink>
                    </motion.li>
                  )
                )}
              </ul>
            </nav>

            <div className="relative z-10 space-y-3 pt-4">
              <Link
                to="/registration"
                onClick={() => setMobileOpen(false)}
                className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-full bg-white px-6 py-3.5 font-display text-sm font-extrabold tracking-wider text-[#0B0414] uppercase"
              >
                <span>Register Now</span>
                <ArrowUpRight className="h-5 w-5" />
              </Link>
              <p className="font-mono-tech text-center text-[10px] tracking-widest text-[#B6AEBD] uppercase">
                {festivalConfig.brand.institution}
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
