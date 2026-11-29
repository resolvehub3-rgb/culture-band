import React, { useMemo, useRef, useState } from 'react';
import {
  AnimatePresence,
  LayoutGroup,
  motion,
  useMotionTemplate,
  useMotionValue,
  useReducedMotion,
  useSpring,
} from 'motion/react';
import { Expand, Image as ImageIcon, Play } from 'lucide-react';
import { useOrganization } from '../../contexts/OrganizationContext';
import { getSupabaseClient } from '../../lib/supabase';
import type { MediaAsset } from '../../types/database';
import {
  filterGalleryMedia,
  getGalleryCategories,
  isVisualMediaAsset,
  normalizeMediaAssets,
  ORGANIZATION_MEDIA_BUCKET,
} from '../../utils/galleryMedia';
import {
  CULTURAL_EASE,
  EditorialReveal,
  ParallaxLayer,
  StaggerHeadline,
  StaggeredReveal,
  StaggeredRevealItem,
} from './MotionPrimitives';
import {
  CulturalRhythmRings,
  GalleryLightboxModal,
  RhythmicArcBackdrop,
  WovenGeometricDivider,
} from './CulturalMotionMotifs';

const VideoEqualizerIcon: React.FC<{ active: boolean }> = ({ active }) => {
  const prefersReduced = useReducedMotion();
  const heights = [
    ['40%', '100%', '55%', '90%', '40%'],
    ['85%', '35%', '95%', '45%', '85%'],
    ['50%', '95%', '40%', '100%', '50%'],
    ['70%', '45%', '90%', '55%', '70%'],
  ];

  return (
    <span
      aria-hidden="true"
      className="inline-flex h-3.5 items-end gap-[2px] px-0.5"
    >
      {heights.map((keyframes, idx) => (
        <motion.span
          key={idx}
          className="w-[2.5px] rounded-full bg-[#00B894]"
          style={{ height: active ? '75%' : '45%' }}
          animate={
            prefersReduced
              ? undefined
              : active
                ? { height: keyframes }
                : { height: ['35%', '65%', '35%'] }
          }
          transition={
            prefersReduced
              ? undefined
              : {
                  duration: active ? 0.65 + idx * 0.1 : 1.6 + idx * 0.2,
                  repeat: Infinity,
                  ease: 'easeInOut',
                }
          }
        />
      ))}
    </span>
  );
};

interface GalleryCardProps {
  item: MediaAsset;
  index: number;
  onOpen: () => void;
}

const GalleryMediaCard: React.FC<GalleryCardProps> = ({ item, index, onOpen }) => {
  const prefersReduced = useReducedMotion();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [hovered, setHovered] = useState(false);

  const rawRotateX = useMotionValue(0);
  const rawRotateY = useMotionValue(0);
  const rotateX = useSpring(rawRotateX, { stiffness: 220, damping: 24 });
  const rotateY = useSpring(rawRotateY, { stiffness: 220, damping: 24 });
  const spotX = useMotionValue(50);
  const spotY = useMotionValue(50);
  const spotlightBg = useMotionTemplate`radial-gradient(240px circle at ${spotX}% ${spotY}%, rgba(0, 184, 148, 0.22), rgba(0, 109, 119, 0.14) 45%, transparent 75%)`;

  const isSpotlight = index === 0 || index % 5 === 0;
  const isVideo = item.media_type === 'video';

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (prefersReduced || e.pointerType !== 'mouse') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    rawRotateX.set((0.5 - py) * 6);
    rawRotateY.set((px - 0.5) * 6);
    spotX.set(px * 100);
    spotY.set(py * 100);
  };

  const handleEnter = () => {
    setHovered(true);
    if (isVideo && videoRef.current) {
      videoRef.current.play().catch(() => {});
    }
  };

  const handleLeave = () => {
    setHovered(false);
    rawRotateX.set(0);
    rawRotateY.set(0);
    if (isVideo && videoRef.current) {
      videoRef.current.pause();
    }
  };

  return (
    <motion.figure
      onPointerMove={handlePointerMove}
      onMouseEnter={handleEnter}
      onMouseLeave={handleLeave}
      style={
        prefersReduced
          ? undefined
          : {
              transformPerspective: 920,
              rotateX,
              rotateY,
            }
      }
      className="group relative h-full overflow-hidden rounded-2xl border border-slate-200/90 bg-white transition-colors duration-300 hover:border-[#00B894]/60 hover:shadow-lg"
    >
      {/* Interactive teal-turquoise spotlight sweep on pointer hover */}
      {!prefersReduced && (
        <motion.div
          aria-hidden="true"
          style={{ background: spotlightBg }}
          className="pointer-events-none absolute inset-0 z-10 opacity-0 transition-opacity duration-300 group-hover:opacity-100"
        />
      )}

      <button
        type="button"
        onClick={onOpen}
        onFocus={handleEnter}
        onBlur={handleLeave}
        aria-label={`${isVideo ? 'Play highlight' : 'View'} ${item.title}`}
        className="relative block aspect-[4/3] w-full overflow-hidden bg-[#F1F8F7] text-left focus:outline-none focus-visible:ring-4 focus-visible:ring-[#00B894]/45"
      >
        <motion.div
          layoutId={prefersReduced ? undefined : `gallery-page-${item.id}`}
          className="h-full w-full"
        >
          {isVideo && item.file_url ? (
            <video
              ref={videoRef}
              src={item.file_url}
              muted
              loop
              playsInline
              preload="metadata"
              className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-105"
            />
          ) : item.file_url ? (
            <img
              src={item.file_url}
              alt={item.title}
              loading="lazy"
              referrerPolicy="no-referrer"
              className={`h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-105 ${
                !prefersReduced && isSpotlight ? 'animate-gallery-ken-burns' : ''
              }`}
            />
          ) : (
            <div className="flex h-full items-center justify-center">
              <ImageIcon className="h-8 w-8 text-[#006D77]/40" aria-hidden="true" />
            </div>
          )}
        </motion.div>

        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#006D77]/45 via-[#006D77]/10 to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100"
        />

        {isVideo && (
          <div className="absolute left-3 bottom-3 z-20 flex items-center gap-1.5 rounded-lg bg-slate-950/75 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-sm">
            <VideoEqualizerIcon active={hovered} />
            <span>Video</span>
          </div>
        )}

        <motion.span
          initial={false}
          animate={
            prefersReduced
              ? { opacity: hovered ? 1 : 0 }
              : { opacity: hovered ? 1 : 0, y: hovered ? 0 : 6 }
          }
          transition={{ duration: 0.22, ease: CULTURAL_EASE }}
          className="absolute right-3 top-3 z-20 inline-flex items-center gap-1.5 rounded-lg bg-[#006D77]/90 px-2.5 py-1.5 text-[11px] font-semibold text-white shadow-md backdrop-blur-sm group-focus-visible:opacity-100"
        >
          {isVideo ? (
            <>
              <Play className="h-3.5 w-3.5 fill-current text-[#00B894]" aria-hidden="true" />
              <span>Play Highlight</span>
            </>
          ) : (
            <>
              <Expand className="h-3.5 w-3.5 text-[#00B894]" aria-hidden="true" />
              <span>View</span>
            </>
          )}
        </motion.span>
      </button>

      <figcaption className="relative z-20 p-4 sm:p-5">
        <p className="text-[11px] font-medium text-[#006D77]/80">
          {item.category}
          {isVideo ? ' · Video Highlight' : ''}
        </p>
        <h2 className="mt-1 text-sm font-bold text-slate-900 group-hover:text-[#006D77] transition-colors">
          {item.title}
        </h2>
        {item.description && (
          <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-slate-600">
            {item.description}
          </p>
        )}
      </figcaption>
    </motion.figure>
  );
};

const GalleryEmptyMotion: React.FC = () => {
  const prefersReduced = useReducedMotion();
  const pulseBars = [0.45, 0.85, 0.65, 0.95, 0.5];

  return (
    <EditorialReveal>
      <div className="relative overflow-hidden rounded-2xl border border-[#006D77]/15 bg-gradient-to-b from-[#F1F8F7] via-white to-[#F1F8F7]/60 px-6 py-16 text-center">
        <CulturalRhythmRings
          tone="dark"
          className="mx-auto -mt-4 h-44 w-44 opacity-85"
        />

        <div className="relative z-10 -mt-28 flex flex-col items-center">
          <div className="relative flex h-14 w-14 items-center justify-center rounded-2xl border border-[#006D77]/20 bg-white shadow-sm">
            {!prefersReduced && (
              <span
                aria-hidden="true"
                className="animate-ring-pulse absolute -inset-2 rounded-2xl border border-[#00B894]/40"
              />
            )}
            <ImageIcon className="h-6 w-6 text-[#006D77]" aria-hidden="true" />
          </div>

          <div
            aria-hidden="true"
            className="mt-5 flex h-5 items-end justify-center gap-1.5"
          >
            {pulseBars.map((scale, idx) => (
              <motion.span
                key={idx}
                className="w-1 rounded-full bg-gradient-to-t from-[#006D77] to-[#00B894]"
                style={{ height: `${Math.round(scale * 16)}px` }}
                animate={
                  prefersReduced
                    ? undefined
                    : {
                        scaleY: [0.45, 1, 0.55, 0.9, 0.45],
                        opacity: [0.5, 1, 0.65, 0.95, 0.5],
                      }
                }
                transition={
                  prefersReduced
                    ? undefined
                    : {
                        duration: 1.5 + idx * 0.16,
                        repeat: Infinity,
                        ease: 'easeInOut',
                      }
                }
              />
            ))}
          </div>

          <h2 className="mt-5 text-lg font-extrabold text-slate-900">
            No gallery media published yet
          </h2>
          <p className="mt-2 max-w-md text-sm leading-relaxed text-slate-600">
            Approved performance photographs and cultural video highlights uploaded by Efadzinam Borborbor Band leadership will appear here automatically.
          </p>
        </div>
      </div>
    </EditorialReveal>
  );
};

export const GalleryShowcase: React.FC = () => {
  const { media } = useOrganization();
  const prefersReduced = useReducedMotion();
  const [category, setCategory] = useState('All');
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  const visualMedia = useMemo(() => {
    const supabase = getSupabaseClient();
    const resolved = supabase
      ? normalizeMediaAssets(
          media,
          (storagePath) =>
            supabase.storage.from(ORGANIZATION_MEDIA_BUCKET).getPublicUrl(storagePath).data.publicUrl
        )
      : normalizeMediaAssets(media);
    return resolved.filter(isVisualMediaAsset);
  }, [media]);

  const categories = useMemo(() => getGalleryCategories(visualMedia), [visualMedia]);

  const filtered = useMemo(
    () => filterGalleryMedia(visualMedia, category),
    [visualMedia, category]
  );

  return (
    <div className="relative overflow-hidden">
      {/* Cinematic Cultural Header */}
      <section className="relative overflow-hidden border-b border-[#006D77]/12 bg-gradient-to-br from-[#F1F8F7] via-white to-[#F1F8F7]/75">
        <ParallaxLayer
          offsetPx={24}
          className="pointer-events-none absolute -right-16 -top-12 hidden sm:block opacity-85"
        >
          <CulturalRhythmRings tone="dark" className="h-72 w-72 lg:h-80 lg:w-80" />
        </ParallaxLayer>

        <RhythmicArcBackdrop
          tone="dark"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-24 w-full opacity-80"
        />

        <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-14 pb-10 space-y-5">
          <EditorialReveal delay={0.02}>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#00B894]">
              Approved Media Archive
            </p>
          </EditorialReveal>

          <StaggerHeadline
            text="Cultural Media Gallery"
            as="h1"
            className="max-w-3xl text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-slate-900"
          />

          <EditorialReveal delay={0.14}>
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <p className="max-w-2xl text-sm sm:text-base leading-relaxed text-slate-600">
                Authentic Borborbor performance photography, drumming moments, traditional attire, and approved video highlights curated by band leadership.
              </p>
              {visualMedia.length > 0 && (
                <p className="text-xs font-semibold text-[#006D77] tabular-nums shrink-0">
                  {filtered.length} of {visualMedia.length} Approved Items
                </p>
              )}
            </div>
          </EditorialReveal>
        </div>
      </section>

      {/* Main Archive Grid + Scroll-Linked Parallax Accent */}
      <section className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-10 pb-24 sm:py-12 space-y-8">
        <RhythmicArcBackdrop
          tone="dark"
          className="pointer-events-none absolute inset-x-0 top-0 h-28 w-full opacity-55"
        />

        <ParallaxLayer
          offsetPx={36}
          className="pointer-events-none absolute -left-24 top-24 hidden lg:block opacity-40"
        >
          <CulturalRhythmRings tone="dark" className="h-64 w-64" />
        </ParallaxLayer>

        <LayoutGroup id="gallery-archive">
          {categories.length > 1 && (
            <div
              role="tablist"
              aria-label="Filter gallery by category"
              className="relative z-10 flex flex-wrap items-center gap-1.5 rounded-xl border border-[#006D77]/12 bg-[#F1F8F7] p-1.5 w-fit"
            >
              {categories.map((cat) => {
                const isActive = category === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => {
                      setCategory(cat);
                      setLightboxIndex(null);
                    }}
                    className={`relative rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00B894] ${
                      isActive ? 'text-white' : 'text-slate-600 hover:text-[#006D77]'
                    }`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="gallery-category-pill"
                        transition={
                          prefersReduced
                            ? { duration: 0 }
                            : { type: 'spring', stiffness: 380, damping: 30 }
                        }
                        className="absolute inset-0 rounded-lg bg-gradient-to-r from-[#006D77] to-[#008C85] shadow-sm"
                      />
                    )}
                    <span className="relative z-10">{cat}</span>
                  </button>
                );
              })}
            </div>
          )}

          <WovenGeometricDivider className="relative z-10" />

          {filtered.length === 0 ? (
            <div className="relative z-10">
              <GalleryEmptyMotion />
            </div>
          ) : (
            <StaggeredReveal
              key={category}
              layout
              className="relative z-10 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3"
            >
              <AnimatePresence mode="popLayout">
                {filtered.map((item, idx) => (
                  <StaggeredRevealItem key={item.id} layout>
                    <GalleryMediaCard
                      item={item}
                      index={idx}
                      onOpen={() => setLightboxIndex(idx)}
                    />
                  </StaggeredRevealItem>
                ))}
              </AnimatePresence>
            </StaggeredReveal>
          )}

          <GalleryLightboxModal
            items={filtered}
            activeIndex={lightboxIndex}
            onClose={() => setLightboxIndex(null)}
            onChangeIndex={setLightboxIndex}
            layoutIdPrefix="gallery-page"
          />
        </LayoutGroup>
      </section>
    </div>
  );
};
