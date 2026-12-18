import React, { Suspense, useCallback, useEffect, useRef } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import Lenis from 'lenis';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { AnimatePresence, MotionConfig } from 'framer-motion';

import Navbar from './components/layout/Navbar';
import Footer from './components/layout/Footer';
import CustomCursor from './components/common/CustomCursor';
import NoiseOverlay from './components/common/NoiseOverlay';
import { FestivalDataProvider } from './context/FestivalDataContext';
import { AuthProvider } from './context/AuthContext';
import ProtectedRoute from './components/auth/ProtectedRoute';

const HomePage = React.lazy(() => import('./pages/HomePage'));
const AboutPage = React.lazy(() => import('./pages/AboutPage'));
const EventsPage = React.lazy(() => import('./pages/EventsPage'));
const EventDetailsPage = React.lazy(() => import('./pages/EventDetailsPage'));
const SchedulePage = React.lazy(() => import('./pages/SchedulePage'));
const GalleryPage = React.lazy(() => import('./pages/GalleryPage'));
const RegistrationPage = React.lazy(() => import('./pages/RegistrationPage'));
const SponsorsPage = React.lazy(() => import('./pages/SponsorsPage'));
const ContactPage = React.lazy(() => import('./pages/ContactPage'));
const RulesPage = React.lazy(() => import('./pages/RulesPage'));
const AdminPage = React.lazy(() => import('./pages/AdminPage'));
const LoginPage = React.lazy(() => import('./pages/LoginPage'));
const NotFoundPage = React.lazy(() => import('./pages/NotFoundPage'));

gsap.registerPlugin(ScrollTrigger);

function PageLoaderFallback() {
  return (
    <div className="flex min-h-[75vh] items-center justify-center bg-[#09090F] pt-24">
      <div className="flex items-center gap-3">
        <span className="h-2.5 w-2.5 animate-pulse bg-[#D7FF3F]" />
        <span className="font-mono-tech text-xs tracking-[0.22em] text-[#FFF4E4] uppercase">
          Loading Arena...
        </span>
      </div>
    </div>
  );
}

export default function App() {
  const location = useLocation();
  const lenisRef = useRef(null);

  useEffect(() => {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const lenis = new Lenis({
      duration: 1.05,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
    });
    lenisRef.current = lenis;

    lenis.on('scroll', ScrollTrigger.update);

    const tick = (time) => {
      lenis.raf(time * 1000);
    };
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);

    return () => {
      gsap.ticker.remove(tick);
      lenis.destroy();
      lenisRef.current = null;
    };
  }, []);

  // Scroll reset + ScrollTrigger refresh on every route change
  useEffect(() => {
    if (lenisRef.current) {
      lenisRef.current.scrollTo(0, { immediate: true });
    } else {
      window.scrollTo(0, 0);
    }
    const timer = setTimeout(() => {
      ScrollTrigger.refresh();
    }, 120);
    return () => clearTimeout(timer);
  }, [location.pathname]);

  const handleScrollTop = useCallback(() => {
    if (lenisRef.current) {
      lenisRef.current.scrollTo(0);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  return (
    <AuthProvider>
      <FestivalDataProvider>
      <MotionConfig reducedMotion="user">
        <div className="relative min-h-screen bg-[#09090F] text-[#FFF4E4]">
          <CustomCursor />
          <NoiseOverlay />

          <Navbar />

          <main id="main-content" className="relative z-10 min-h-[80vh]">
            <Suspense fallback={<PageLoaderFallback />}>
              <AnimatePresence mode="wait">
                <Routes location={location} key={location.pathname}>
                  <Route path="/" element={<HomePage />} />
                  <Route path="/about" element={<AboutPage />} />
                  <Route path="/events" element={<EventsPage />} />
                  <Route path="/events/:slug" element={<EventDetailsPage />} />
                  <Route path="/schedule" element={<SchedulePage />} />
                  <Route path="/gallery" element={<GalleryPage />} />
                  <Route path="/registration" element={<RegistrationPage />} />
                  <Route path="/sponsors" element={<SponsorsPage />} />
                  <Route path="/contact" element={<ContactPage />} />
                  <Route path="/rules" element={<RulesPage />} />
                  <Route path="/login" element={<LoginPage />} />
                  <Route
                    path="/admin"
                    element={
                      <ProtectedRoute requireOrganizer>
                        <AdminPage />
                      </ProtectedRoute>
                    }
                  />
                  <Route path="*" element={<NotFoundPage />} />
                </Routes>
              </AnimatePresence>
            </Suspense>
          </main>

          <Footer onScrollTop={handleScrollTop} />
        </div>
      </MotionConfig>
    </FestivalDataProvider>
    </AuthProvider>
  );
}
