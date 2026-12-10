import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { ChevronLeft, ChevronRight, Expand, Film, Play, X } from 'lucide-react';
import { galleryItems } from '../config/galleryData';
import RouteMeta from '../components/common/RouteMeta';
import PageTransition from '../components/layout/PageTransition';
import SplitText from '../components/common/SplitText';

const GALLERY_TABS = [
  { id: 'all', label: 'All Media' },
  { id: 'photo', label: 'Photographs' },
  { id: 'video', label: 'Festival Reels' },
];

export default function GalleryPage() {
  const prefersReduced = useReducedMotion();
  const [filterType, setFilterType] = useState('all');
  const [selectedId, setSelectedId] = useState(null);

  const visibleItems = useMemo(() => {
    if (filterType === 'all') return galleryItems;
    return galleryItems.filter((item) => item.type === filterType);
  }, [filterType]);

  const selectedIndex = visibleItems.findIndex((item) => item.id === selectedId);
  const selectedItem = selectedIndex >= 0 ? visibleItems[selectedIndex] : null;

  const goPrev = () => {
    if (selectedIndex < 0) return;
    const prevIdx = (selectedIndex - 1 + visibleItems.length) % visibleItems.length;
    setSelectedId(visibleItems[prevIdx].id);
  };

  const goNext = () => {
    if (selectedIndex < 0) return;
    const nextIdx = (selectedIndex + 1) % visibleItems.length;
    setSelectedId(visibleItems[nextIdx].id);
  };

  useEffect(() => {
    const onKeyDown = (e) => {
      if (!selectedItem) return;
      if (e.key === 'Escape') setSelectedId(null);
      if (e.key === 'ArrowLeft') goPrev();
      if (e.key === 'ArrowRight') goNext();
    };
    window.addEventListener('keydown', onKeyDown);
    document.body.style.overflow = selectedItem ? 'hidden' : '';
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = '';
    };
  }, [selectedItem, selectedIndex, visibleItems]);

  return (
    <PageTransition>
      <RouteMeta
        title="Gallery"
        description="Explore festival photography and reel previews across dance, music, runway fashion, rangoli, and cinema at SARVAM 2027."
      />

      <div className="relative z-10 pt-28 pb-24 sm:pt-36">
        <div className="mx-auto max-w-[1440px] px-4 sm:px-8 lg:px-14">
          <div className="flex flex-col gap-6 border-b border-[#FFF4E4]/15 pb-10 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <span className="font-mono-tech text-xs font-semibold tracking-[0.22em] text-[#FF287B] uppercase">
                Visual Archive · Photo & Video
              </span>
              <SplitText
                text="Frames From The Spotlight."
                as="h1"
                className="font-display mt-3 text-4xl leading-[1.02] font-extrabold tracking-tight text-[#FFF4E4] sm:text-6xl"
              />
              <p className="mt-3 max-w-2xl text-sm text-[#B6AEBD] sm:text-base">
                Browse still photography and configurable stage highlight reels inside the
                fullscreen lightbox viewer.
              </p>
            </div>

            <div role="tablist" aria-label="Filter media type" className="inline-flex border border-[#FFF4E4]/15 bg-[#11111B] p-1">
              {GALLERY_TABS.map((tab) => {
                const active = filterType === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setFilterType(tab.id)}
                    className={`min-h-[44px] whitespace-nowrap px-4 py-2 font-mono-tech text-xs font-bold uppercase transition-colors ${
                      active ? 'bg-[#D7FF3F] text-[#09090F]' : 'text-[#B6AEBD] hover:text-[#FFF4E4]'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Animated Masonry Grid */}
          <div className="mt-10 columns-1 gap-5 space-y-5 sm:columns-2 lg:columns-3">
            {visibleItems.map((item, idx) => (
              <motion.figure
                key={item.id}
                initial={prefersReduced ? false : { opacity: 0, clipPath: 'inset(10% 0% 10% 0%)' }}
                whileInView={{ opacity: 1, clipPath: 'inset(0% 0% 0% 0%)' }}
                viewport={{ once: true, amount: 0.15 }}
                transition={{ duration: 0.7, delay: Math.min(idx * 0.04, 0.2), ease: [0.16, 1, 0.3, 1] }}
                onClick={() => setSelectedId(item.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedId(item.id);
                  }
                }}
                data-cursor={item.type === 'video' ? 'PLAY' : 'OPEN'}
                aria-label={`Open ${item.type}: ${item.title}`}
                className="poster-card group relative break-inside-avoid overflow-hidden focus:outline-none focus-visible:ring-2 focus-visible:ring-[#D7FF3F]"
              >
                <div className={`relative overflow-hidden ${item.aspectClass}`}>
                  <img
                    src={item.image}
                    alt={item.alt}
                    loading="lazy"
                    className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#09090F]/92 via-transparent to-transparent opacity-80" />

                  <span className="absolute top-3.5 left-3.5 inline-flex items-center gap-1.5 bg-[#09090F]/85 px-2.5 py-1 font-mono-tech text-[10px] font-bold text-[#D7FF3F] uppercase">
                    {item.type === 'video' ? (
                      <>
                        <Film className="h-3 w-3 text-[#FF287B]" />
                        <span>Reel · {item.duration}</span>
                      </>
                    ) : (
                      <span>Photo</span>
                    )}
                  </span>

                  <span className="absolute top-3.5 right-3.5 flex h-9 w-9 items-center justify-center border border-[#FFF4E4]/25 bg-[#09090F]/80 text-[#FFF4E4]">
                    {item.type === 'video' ? (
                      <Play className="h-4 w-4 text-[#D7FF3F]" />
                    ) : (
                      <Expand className="h-4 w-4 text-[#D7FF3F]" />
                    )}
                  </span>

                  <figcaption className="absolute right-4 bottom-4 left-4 flex items-end justify-between gap-2">
                    <div>
                      <span className="font-mono-tech text-[10px] tracking-widest text-[#D7FF3F] uppercase">
                        {item.track}
                      </span>
                      <p className="font-display text-lg font-bold text-[#FFF4E4]">{item.title}</p>
                    </div>
                  </figcaption>
                </div>
              </motion.figure>
            ))}
          </div>
        </div>
      </div>

      {/* Fullscreen Lightbox (Portaled above fixed Navbar stacking context) */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {selectedItem && (
              <motion.div
                role="dialog"
                aria-modal="true"
                aria-label={`Lightbox: ${selectedItem.title}`}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setSelectedId(null)}
                className="fixed inset-0 z-[300] flex items-center justify-center bg-[#09090F]/95 p-4 backdrop-blur-xl sm:p-8"
              >
                <button
                  type="button"
                  aria-label="Close lightbox"
                  onClick={() => setSelectedId(null)}
                  className="absolute top-5 right-5 z-20 flex min-h-[44px] min-w-[44px] items-center justify-center border border-[#FFF4E4]/25 bg-[#11111B] text-[#FFF4E4] hover:border-[#D7FF3F]"
                >
                  <X className="h-5 w-5" />
                </button>

                <button
                  type="button"
                  aria-label="Previous media"
                  onClick={(e) => {
                    e.stopPropagation();
                    goPrev();
                  }}
                  className="absolute top-1/2 left-3 z-20 flex min-h-[48px] min-w-[48px] -translate-y-1/2 items-center justify-center border border-[#FFF4E4]/25 bg-[#11111B] text-[#FFF4E4] hover:border-[#D7FF3F] sm:left-6"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>

                <button
                  type="button"
                  aria-label="Next media"
                  onClick={(e) => {
                    e.stopPropagation();
                    goNext();
                  }}
                  className="absolute top-1/2 right-3 z-20 flex min-h-[48px] min-w-[48px] -translate-y-1/2 items-center justify-center border border-[#FFF4E4]/25 bg-[#11111B] text-[#FFF4E4] hover:border-[#D7FF3F] sm:right-6"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>

                <motion.div
                  key={selectedItem.id}
                  initial={prefersReduced ? false : { opacity: 0, scale: 0.96 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={prefersReduced ? undefined : { opacity: 0, scale: 0.96 }}
                  transition={{ duration: 0.24 }}
                  onClick={(e) => e.stopPropagation()}
                  className="relative flex max-h-[86vh] w-full max-w-5xl flex-col overflow-hidden border border-[#FFF4E4]/20 bg-[#11111B]"
                >
                  <div className="relative bg-black">
                    <img
                      src={selectedItem.image}
                      alt={selectedItem.alt}
                      className="max-h-[68vh] w-full object-contain"
                    />
                    {selectedItem.type === 'video' && (
                      <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#09090F]/55 p-6 text-center">
                        <span className="flex h-16 w-16 items-center justify-center border-2 border-[#D7FF3F] bg-[#09090F]/90 text-[#D7FF3F]">
                          <Film className="h-7 w-7" />
                        </span>
                        <p className="font-display mt-4 text-xl font-bold text-[#FFF4E4]">
                          {selectedItem.title}
                        </p>
                        <p className="mt-2 max-w-md text-xs text-[#FFF4E4]/80 sm:text-sm">
                          {selectedItem.videoNote}
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#FFF4E4]/12 px-6 py-4">
                    <div>
                      <span className="font-mono-tech text-[11px] tracking-widest text-[#D7FF3F] uppercase">
                        {selectedItem.track}
                      </span>
                      <h2 className="font-display text-xl font-bold text-[#FFF4E4]">
                        {selectedItem.title}
                      </h2>
                    </div>
                    <span className="font-mono-tech text-xs text-[#B6AEBD]">
                      Item {selectedIndex + 1} / {visibleItems.length}
                    </span>
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </PageTransition>
  );
}
