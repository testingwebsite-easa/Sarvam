import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Menu, X, ArrowUpRight, Sparkles } from 'lucide-react';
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
        <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-10">
          <nav
            aria-label="Primary navigation"
            className={`flex items-center justify-between border px-4 py-2 transition-all duration-300 sm:px-5 ${
              scrolled
                ? 'border-[#FFF4E4]/18 bg-[#09090F]/92 shadow-[0_14px_40px_rgba(0,0,0,0.65)] backdrop-blur-md'
                : 'border-[#FFF4E4]/12 bg-[#09090F]/70 backdrop-blur-md'
            }`}
          >
            {/* SARVAM 2027 Brand Logo */}
            <Link
              to="/"
              className="group flex min-h-[44px] items-center gap-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D7FF3F]"
            >
              <span className="flex h-9 w-9 items-center justify-center border border-[#D7FF3F]/50 bg-[#12121D]">
                <Sparkles className="h-4 w-4 text-[#D7FF3F] transition-transform duration-300 group-hover:rotate-45" />
              </span>
              <div className="leading-none">
                <span className="font-display block text-base font-extrabold tracking-tight text-[#FFF4E4] sm:text-lg">
                  SARVAM <span className="text-[#D7FF3F]">2027</span>
                </span>
                <span className="font-mono-tech hidden text-[10px] tracking-[0.18em] text-[#B6AEBD] uppercase sm:block">
                  EASA Autonomous
                </span>
              </div>
            </Link>

            {/* Desktop Route Links */}
            <ul className="hidden items-center gap-1 lg:flex">
              {festivalConfig.navigation.map((item) => (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    end={item.to === '/'}
                    className={({ isActive }) =>
                      `relative flex min-h-[44px] items-center px-3 py-2 text-sm font-semibold tracking-wide transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D7FF3F] ${
                        isActive ? 'text-[#09090F]' : 'text-[#FFF4E4]/80 hover:text-[#D7FF3F]'
                      }`
                    }
                  >
                    {({ isActive }) => (
                      <>
                        {isActive && (
                          <motion.span
                            layoutId="nav-active-pill"
                            transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                            className="absolute inset-0 -z-10 bg-[#D7FF3F]"
                          />
                        )}
                        {item.label}
                      </>
                    )}
                  </NavLink>
                </li>
              ))}
            </ul>

            {/* Desktop Register CTA + Mobile Menu Toggle */}
            <div className="flex items-center gap-2">
              <MagneticButton
                as={Link}
                to="/registration"
                data-cursor="REGISTER"
                className="group hidden min-h-[44px] items-center gap-2 border border-[#FF287B] bg-gradient-to-r from-[#7938FF] via-[#FF287B] to-[#FF641E] px-5 py-2 font-display text-xs font-extrabold tracking-wider text-[#FFF4E4] uppercase shadow-[0_0_24px_rgba(255,40,123,0.35)] transition-shadow hover:shadow-[0_0_32px_rgba(215,255,63,0.4)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D7FF3F] sm:inline-flex"
              >
                <span>Register Now</span>
                <ArrowUpRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </MagneticButton>

              <button
                type="button"
                aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
                aria-expanded={mobileOpen}
                aria-controls="mobile-nav-drawer"
                onClick={() => setMobileOpen((prev) => !prev)}
                className="flex min-h-[44px] min-w-[44px] items-center justify-center border border-[#FFF4E4]/20 bg-[#11111B] text-[#FFF4E4] transition-colors hover:border-[#D7FF3F] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D7FF3F] lg:hidden"
              >
                {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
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
            className="fixed inset-0 z-[95] flex flex-col justify-between bg-[#09090F]/98 px-6 pt-28 pb-10 backdrop-blur-xl lg:hidden"
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-24 right-0 h-80 w-80 rounded-full bg-[#7938FF]/25 blur-[120px]"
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
                          `font-display flex min-h-[48px] items-center justify-between border-b border-[#FFF4E4]/10 py-2 text-2xl font-bold tracking-tight transition-colors ${
                            isActive ? 'text-[#D7FF3F]' : 'text-[#FFF4E4] hover:text-[#FF287B]'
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
                className="flex min-h-[50px] w-full items-center justify-center gap-2 bg-[#D7FF3F] px-6 py-3.5 font-display text-sm font-extrabold tracking-wider text-[#09090F] uppercase"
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
