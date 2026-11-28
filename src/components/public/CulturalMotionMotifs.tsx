import React, { useEffect, useRef } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import type { MediaAsset } from '../../types/database';

/**
 * Abstract concentric rhythm & geometric line pattern inspired by
 * traditional rhythmic percussion circles — never inventing sacred symbols.
 */
export const CulturalRhythmRings: React.FC<{
  className?: string;
  tone?: 'light' | 'dark';
}> = ({ className = '', tone = 'dark' }) => {
  const strokeMain = tone === 'light' ? 'rgba(255,255,255,0.22)' : 'rgba(0,109,119,0.14)';
  const strokeAccent = tone === 'light' ? 'rgba(0,184,148,0.42)' : 'rgba(0,184,148,0.28)';

  return (
    <svg
      viewBox="0 0 360 360"
      fill="none"
      aria-hidden="true"
      className={`pointer-events-none select-none ${className}`}
    >
      <g className="origin-center animate-cultural-spin">
        <circle
          cx="180"
          cy="180"
          r="164"
          stroke={strokeMain}
          strokeWidth="1.25"
          strokeDasharray="8 10"
        />
        <circle cx="180" cy="16" r="3.5" fill={strokeAccent} />
        <circle cx="180" cy="344" r="3.5" fill={strokeAccent} />
        <circle cx="16" cy="180" r="2.5" fill={strokeMain} />
        <circle cx="344" cy="180" r="2.5" fill={strokeMain} />
      </g>
      <g className="origin-center animate-cultural-spin-reverse">
        <circle
          cx="180"
          cy="180"
          r="124"
          stroke={strokeAccent}
          strokeWidth="1.25"
          strokeDasharray="18 8 4 8"
        />
        <polygon
          points="180,72 274,180 180,288 86,180"
          stroke={strokeMain}
          strokeWidth="1"
        />
      </g>
      <circle cx="180" cy="180" r="82" stroke={strokeMain} strokeWidth="1" />
      <circle cx="180" cy="180" r="46" stroke={strokeAccent} strokeWidth="0.9" strokeDasharray="3 5" />
    </svg>
  );
};

/**
 * Flowing rhythmic arc wave backdrop used gently behind featured editorial sections.
 */
export const RhythmicArcBackdrop: React.FC<{
  className?: string;
  tone?: 'light' | 'dark';
}> = ({ className = '', tone = 'dark' }) => {
  const prefersReduced = useReducedMotion();
  const primary = tone === 'light' ? 'rgba(255,255,255,0.14)' : 'rgba(0,109,119,0.1)';
  const accent = tone === 'light' ? 'rgba(0,184,148,0.28)' : 'rgba(0,184,148,0.22)';

  return (
    <svg
      viewBox="0 0 1200 160"
      fill="none"
      preserveAspectRatio="none"
      aria-hidden="true"
      className={`pointer-events-none select-none ${className}`}
    >
      <motion.path
        d="M0 95 C 220 20, 420 145, 640 72 C 860 5, 1020 125, 1200 58"
        stroke={primary}
        strokeWidth="1.5"
        initial={prefersReduced ? undefined : { pathLength: 0.15, opacity: 0.4 }}
        whileInView={prefersReduced ? undefined : { pathLength: 1, opacity: 1 }}
        viewport={{ once: true, amount: 'some' }}
        transition={{ duration: 1.4, ease: [0.16, 1, 0.3, 1] }}
      />
      <motion.path
        d="M0 118 C 260 55, 480 155, 720 92 C 940 38, 1060 132, 1200 84"
        stroke={accent}
        strokeWidth="1.5"
        strokeDasharray="6 8"
        initial={prefersReduced ? undefined : { pathLength: 0.1, opacity: 0.3 }}
        whileInView={prefersReduced ? undefined : { pathLength: 1, opacity: 1 }}
        viewport={{ once: true, amount: 'some' }}
        transition={{ duration: 1.7, delay: 0.15, ease: [0.16, 1, 0.3, 1] }}
      />
    </svg>
  );
};

/**
 * Subtle geometric woven accent strip separating editorial sections.
 */
export const WovenGeometricDivider: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div className={`flex items-center gap-3 ${className}`} aria-hidden="true">
    <span className="h-[1px] flex-1 bg-gradient-to-r from-transparent via-[#006D77]/25 to-[#00B894]/40" />
    <svg width="52" height="14" viewBox="0 0 52 14" fill="none">
      <path d="M2 7L8 2L14 7L8 12L2 7Z" stroke="#006D77" strokeOpacity="0.45" strokeWidth="1.2" />
      <path d="M19 7L26 1L33 7L26 13L19 7Z" fill="#00B894" fillOpacity="0.35" stroke="#00B894" strokeWidth="1.2" />
      <path d="M38 7L44 2L50 7L44 12L38 7Z" stroke="#006D77" strokeOpacity="0.45" strokeWidth="1.2" />
    </svg>
    <span className="h-[1px] flex-1 bg-gradient-to-l from-transparent via-[#006D77]/25 to-[#00B894]/40" />
  </div>
);

/**
 * Continuous horizontal cultural ticker populated ONLY with real approved Supabase labels.
 */
export const OrganizationRhythmTicker: React.FC<{ items: string[] }> = ({ items }) => {
  const prefersReduced = useReducedMotion();
  const cleanItems = items.map((s) => s.trim()).filter(Boolean);
  if (cleanItems.length === 0) return null;

  const track = [...cleanItems, ...cleanItems, ...cleanItems, ...cleanItems];

  return (
    <div
      aria-label="Organization highlights"
      className="relative overflow-hidden border-y border-[#006D77]/15 bg-[#006D77] py-3 text-white"
    >
      <div
        className={`flex w-max items-center gap-8 px-4 ${
          prefersReduced ? 'flex-wrap justify-center w-full' : 'animate-ticker-marquee'
        }`}
      >
        {(prefersReduced ? cleanItems : track).map((label, idx) => (
          <div key={`${label}-${idx}`} className="flex items-center gap-8 shrink-0">
            <span className="text-xs font-bold uppercase tracking-[0.2em] text-white/95 whitespace-nowrap">
              {label}
            </span>
            <span
              aria-hidden="true"
              className="h-1.5 w-1.5 rotate-45 bg-[#00B894] shrink-0"
            />
          </div>
        ))}
      </div>
    </div>
  );
};

interface GalleryLightboxProps {
  items: MediaAsset[];
  activeIndex: number | null;
  onClose: () => void;
  onChangeIndex: (nextIndex: number) => void;
}

export const GalleryLightboxModal: React.FC<GalleryLightboxProps> = ({
  items,
  activeIndex,
  onClose,
  onChangeIndex,
}) => {
  const activeItem = activeIndex !== null ? items[activeIndex] : null;
  const touchStartX = useRef<number | null>(null);

  useEffect(() => {
    if (activeIndex === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowRight') onChangeIndex((activeIndex + 1) % items.length);
      else if (e.key === 'ArrowLeft') onChangeIndex((activeIndex - 1 + items.length) % items.length);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeIndex, items.length, onClose, onChangeIndex]);

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null || activeIndex === null || items.length <= 1) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
    const deltaX = endX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(deltaX) < 40) return;
    if (deltaX < 0) {
      onChangeIndex((activeIndex + 1) % items.length);
    } else {
      onChangeIndex((activeIndex - 1 + items.length) % items.length);
    }
  };

  return (
    <AnimatePresence>
      {activeItem && activeIndex !== null && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          role="dialog"
          aria-modal="true"
          aria-label={activeItem.title}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/92 p-3 sm:p-5 backdrop-blur-md"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 12 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
            className="relative flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-slate-900 text-white shadow-2xl"
          >
            <div className="flex items-center justify-between gap-4 border-b border-white/10 px-5 py-3.5">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-[#6EE7B7] tabular-nums">
                  {activeItem.category} · {activeIndex + 1} / {items.length}
                </p>
                <h3 className="truncate text-sm font-bold text-white">{activeItem.title}</h3>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close media viewer"
                className="rounded-lg p-2 text-white/75 hover:bg-white/10 hover:text-white transition-colors"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="relative flex flex-1 items-center justify-center bg-black/65 p-4 min-h-[280px] max-h-[68vh]">
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeItem.id}
                  initial={{ opacity: 0, scale: 0.98 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.98 }}
                  transition={{ duration: 0.2 }}
                  className="flex items-center justify-center w-full"
                >
                  {activeItem.media_type === 'video' && activeItem.file_url ? (
                    <video
                      src={activeItem.file_url}
                      controls
                      className="max-h-[62vh] w-full rounded-lg object-contain"
                    />
                  ) : (
                    <img
                      src={activeItem.file_url || ''}
                      alt={activeItem.title}
                      referrerPolicy="no-referrer"
                      className="max-h-[62vh] w-auto rounded-lg object-contain"
                    />
                  )}
                </motion.div>
              </AnimatePresence>

              {items.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() => onChangeIndex((activeIndex - 1 + items.length) % items.length)}
                    aria-label="Previous gallery item"
                    className="absolute left-3 top-1/2 -translate-y-1/2 rounded-full bg-black/70 p-2.5 text-white hover:bg-[#006D77] transition-colors"
                  >
                    <ChevronLeft className="h-5 w-5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeIndex((activeIndex + 1) % items.length)}
                    aria-label="Next gallery item"
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full bg-black/70 p-2.5 text-white hover:bg-[#006D77] transition-colors"
                  >
                    <ChevronRight className="h-5 w-5" aria-hidden="true" />
                  </button>
                </>
              )}
            </div>

            {activeItem.description && (
              <div className="border-t border-white/10 px-5 py-3 text-xs text-slate-300">
                {activeItem.description}
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
