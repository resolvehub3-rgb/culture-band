import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ArrowDown,
  ArrowRight,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Compass,
  Drum,
  Expand,
  Image as ImageIcon,
  Mail,
  MapPin,
  Music,
  Pause,
  Phone,
  Play,
  Search,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { useOrganization } from '../../contexts/OrganizationContext';
import { apiRequest } from '../../lib/api';
import { formatPesewasToGHS } from '../../utils/finance';
import { AnimatedCounter } from '../../components/ui/AnimatedCounter';
import { EmptyState } from '../../components/ui/EmptyState';
import { StatusText } from '../../components/ui/StatusText';
import {
  CULTURAL_EASE,
  EditorialReveal,
  ImageMaskReveal,
  ParallaxLayer,
  StaggerHeadline,
  StaggeredReveal,
  StaggeredRevealItem,
} from '../../components/public/MotionPrimitives';
import {
  CulturalRhythmRings,
  GalleryLightboxModal,
  OrganizationRhythmTicker,
  RhythmicArcBackdrop,
  WovenGeometricDivider,
} from '../../components/public/CulturalMotionMotifs';
import { filterGalleryMedia, getGalleryCategories } from '../../utils/galleryMedia';
import heroStageBackdrop from '../../assets/images/hero_cultural_drumming_1795844826932.jpg';
import aboutDrumsEditorial from '../../assets/images/about_editorial_drums_1795844827404.jpg';
import heritageStageShowcase from '../../assets/images/heritage_stage_ensemble_1795844827303.jpg';

gsap.registerPlugin(ScrollTrigger);

interface QuickLookupResult {
  booking: {
    booking_reference: string;
    service_name_snapshot: string;
    event_date: string;
    payment_status: string;
    booking_status: string;
  };
}

interface HeroSlide {
  url: string;
  mediaType: 'image' | 'video';
  caption: string;
  isIllustrative: boolean;
}

function formatEventDateBadge(isoDate: string): { month: string; day: string; year: string } {
  const parsed = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) {
    return { month: 'DATE', day: isoDate.slice(8, 10) || '--', year: isoDate.slice(0, 4) };
  }
  return {
    month: parsed.toLocaleString('en-US', { month: 'short' }).toUpperCase(),
    day: String(parsed.getDate()).padStart(2, '0'),
    year: String(parsed.getFullYear()),
  };
}

export const LandingPage: React.FC = () => {
  const {
    organization,
    settings,
    services,
    departments,
    events,
    media,
    metrics,
  } = useOrganization();

  const rootRef = useRef<HTMLDivElement | null>(null);
  const deptTrackRef = useRef<HTMLDivElement | null>(null);
  const heroTouchStartX = useRef<number | null>(null);
  const prefersReduced = useReducedMotion();

  const [heroSlideIndex, setHeroSlideIndex] = useState(0);
  const [heroPaused, setHeroPaused] = useState(false);
  const [deptIndex, setDeptIndex] = useState(0);
  const [galleryCategory, setGalleryCategory] = useState('All');
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  // Quick booking status lookup in Contact section
  const [lookupRef, setLookupRef] = useState('');
  const [lookupLast4, setLookupLast4] = useState('');
  const [lookupResult, setLookupResult] = useState<QuickLookupResult | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [lookupBusy, setLookupBusy] = useState(false);

  // Build approved hero carousel slides from Supabase settings & approved performance media
  const approvedHeroSlides = useMemo<HeroSlide[]>(() => {
    const slides: HeroSlide[] = [];
    if (settings?.hero_image_url) {
      slides.push({
        url: settings.hero_image_url,
        mediaType: 'image',
        caption: `${organization.name} · Official Ensemble Showcase`,
        isIllustrative: false,
      });
    }
    const approvedVisuals = media.filter(
      (m) =>
        (m.media_type === 'image' || m.media_type === 'video') &&
        Boolean(m.file_url) &&
        (m.category === 'Performance Photo' ||
          m.category === 'Cultural Dance' ||
          m.category === 'Drumming' ||
          m.category === 'Performance Video')
    );
    for (const item of approvedVisuals.slice(0, 4)) {
      if (item.file_url && item.file_url !== settings?.hero_image_url) {
        slides.push({
          url: item.file_url,
          mediaType: item.media_type === 'video' ? 'video' : 'image',
          caption: item.title,
          isIllustrative: false,
        });
      }
    }
    if (slides.length === 0) {
      slides.push({
        url: heroStageBackdrop,
        mediaType: 'image',
        caption:
          'Illustrative cultural ensemble artwork · Upload official band photos in Organization Settings',
        isIllustrative: true,
      });
    }
    return slides;
  }, [settings?.hero_image_url, media, organization.name]);

  useEffect(() => {
    if (approvedHeroSlides.length <= 1 || heroPaused || prefersReduced) return;
    const timer = window.setInterval(() => {
      setHeroSlideIndex((prev) => (prev + 1) % approvedHeroSlides.length);
    }, 6500);
    return () => window.clearInterval(timer);
  }, [approvedHeroSlides.length, heroPaused, prefersReduced]);

  // GSAP coordinated hero entrance & ScrollTrigger parallax scrub
  useEffect(() => {
    if (prefersReduced || !rootRef.current) return;

    const ctx = gsap.context(() => {
      gsap.from('.hero-backdrop-reveal', {
        scale: 1.07,
        opacity: 0.72,
        duration: 1.1,
        ease: 'power3.out',
        clearProps: 'opacity',
      });

      gsap.from('.hero-stagger', {
        y: 22,
        opacity: 0,
        duration: 0.72,
        stagger: 0.1,
        delay: 0.18,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
      });

      gsap.to('.hero-parallax-media', {
        yPercent: 12,
        ease: 'none',
        scrollTrigger: {
          trigger: '.hero-stage-section',
          start: 'top top',
          end: 'bottom top',
          scrub: 0.7,
        },
      });
    }, rootRef);

    return () => ctx.revert();
  }, [prefersReduced]);

  const totalRealMetrics =
    metrics.activeMembers +
    metrics.departmentsCount +
    metrics.publishedServicesCount +
    metrics.completedPerformancesCount;

  const featuredServices = services.slice(0, 6);

  const tickerLabels = useMemo(() => {
    const items = [organization.name, organization.tagline || 'Amenuveve'];
    for (const d of departments.slice(0, 4)) items.push(d.name);
    for (const s of services.slice(0, 4)) items.push(s.name);
    return Array.from(new Set(items.filter(Boolean)));
  }, [organization.name, organization.tagline, departments, services]);

  const visualMedia = useMemo(
    () => media.filter((m) => (m.media_type === 'image' || m.media_type === 'video') && m.file_url),
    [media]
  );

  const galleryCategories = useMemo(
    () => getGalleryCategories(visualMedia),
    [visualMedia]
  );

  const filteredGallery = useMemo(
    () => filterGalleryMedia(visualMedia, galleryCategory).slice(0, 6),
    [visualMedia, galleryCategory]
  );

  const activeSlide = approvedHeroSlides[heroSlideIndex % approvedHeroSlides.length];
  const heroHeadline =
    settings?.hero_headline ||
    'Preserving Authentic Borborbor Rhythm, Heritage, and Live Cultural Performance';

  const stepHeroSlide = (delta: number) => {
    setHeroSlideIndex(
      (prev) => (prev + delta + approvedHeroSlides.length) % approvedHeroSlides.length
    );
  };

  const handleHeroTouchStart = (e: React.TouchEvent) => {
    heroTouchStartX.current = e.touches[0]?.clientX ?? null;
  };

  const handleHeroTouchEnd = (e: React.TouchEvent) => {
    if (heroTouchStartX.current === null || approvedHeroSlides.length <= 1) return;
    const endX = e.changedTouches[0]?.clientX ?? heroTouchStartX.current;
    const delta = endX - heroTouchStartX.current;
    heroTouchStartX.current = null;
    if (Math.abs(delta) < 42) return;
    stepHeroSlide(delta < 0 ? 1 : -1);
  };

  const scrollDeptTrack = (nextIdx: number) => {
    const clamped = Math.max(0, Math.min(nextIdx, departments.length - 1));
    setDeptIndex(clamped);
    const track = deptTrackRef.current;
    if (!track) return;
    const child = track.children[clamped] as HTMLElement | undefined;
    if (child) {
      track.scrollTo({
        left: child.offsetLeft,
        behavior: prefersReduced ? 'auto' : 'smooth',
      });
    }
  };

  const handleDeptScroll = () => {
    const track = deptTrackRef.current;
    if (!track || track.children.length === 0) return;
    const scrollLeft = track.scrollLeft;
    let closest = 0;
    let bestDist = Infinity;
    Array.from(track.children).forEach((el, i) => {
      const dist = Math.abs((el as HTMLElement).offsetLeft - scrollLeft);
      if (dist < bestDist) {
        bestDist = dist;
        closest = i;
      }
    });
    setDeptIndex(closest);
  };

  const handleQuickLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setLookupError(null);
    setLookupResult(null);
    setLookupBusy(true);
    try {
      const res = await apiRequest<QuickLookupResult>('/api/public/bookings/lookup', {
        method: 'POST',
        body: {
          bookingReference: lookupRef.trim().toUpperCase(),
          phoneLast4: lookupLast4.trim(),
        },
      });
      setLookupResult(res);
    } catch (err) {
      setLookupError(err instanceof Error ? err.message : 'Unable to locate booking.');
    } finally {
      setLookupBusy(false);
    }
  };

  return (
    <div ref={rootRef} className="bg-white">
      {/* 1. CINEMATIC HERO SECTION & CAROUSEL */}
      <section
        onTouchStart={handleHeroTouchStart}
        onTouchEnd={handleHeroTouchEnd}
        className="hero-stage-section relative min-h-[600px] lg:min-h-[680px] flex items-center overflow-hidden bg-[#003E44] text-white"
      >
        {/* Parallax + Ken Burns Crossfading Media Backdrop */}
        <div className="hero-backdrop-reveal hero-parallax-media absolute inset-0">
          <AnimatePresence mode="sync">
            {activeSlide.mediaType === 'video' ? (
              <motion.video
                key={activeSlide.url}
                src={activeSlide.url}
                autoPlay
                muted
                loop
                playsInline
                initial={prefersReduced ? { opacity: 1 } : { opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 1.0, ease: CULTURAL_EASE }}
                className="absolute inset-0 h-full w-full object-cover object-center"
              />
            ) : (
              <motion.img
                key={activeSlide.url}
                src={activeSlide.url}
                alt={activeSlide.caption}
                referrerPolicy="no-referrer"
                initial={prefersReduced ? { opacity: 1 } : { opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 1.05, ease: CULTURAL_EASE }}
                className={`absolute inset-0 h-full w-full object-cover object-center ${
                  prefersReduced ? '' : 'animate-hero-ken-burns'
                }`}
              />
            )}
          </AnimatePresence>

          {/* Layered Contrast Scrims keeping Deep Teal identity */}
          <div className="absolute inset-0 bg-gradient-to-r from-[#002B30]/95 via-[#00444B]/85 to-[#006D77]/48" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#002B30]/92 via-[#002B30]/35 to-[#002B30]/55" />
        </div>

        {/* Concentric Cultural Rhythm Rings */}
        <CulturalRhythmRings
          tone="light"
          className="absolute -right-24 -top-24 h-[460px] w-[460px] opacity-65 hidden md:block"
        />

        <div className="relative z-10 mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-14 lg:py-20">
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
            {/* Left Copy Column */}
            <div className="lg:col-span-8">
              <div className="hero-stagger inline-flex max-w-full items-center gap-3.5 rounded-xl border border-white/25 bg-[#002B30]/80 backdrop-blur-md px-3.5 py-2.5 shadow-lg">
                <img
                  src={organization.logo_url || '/assets/aistudio/logo_13648353.jpg'}
                  alt={`${organization.name} official crest`}
                  className="h-12 w-12 rounded-lg border border-white/25 bg-white object-cover shadow-sm shrink-0"
                />
                <p className="text-base sm:text-lg font-extrabold tracking-tight text-white leading-snug">
                  {organization.name}{' '}
                  <span className="text-[#6EE7B7]" aria-hidden="true">
                    ·
                  </span>{' '}
                  <span className="text-[#6EE7B7] font-bold">
                    {organization.tagline || 'Amenuveve'}
                  </span>
                </p>
              </div>

              <StaggerHeadline
                as="h1"
                text={heroHeadline}
                className="mt-5 max-w-4xl text-[clamp(2.15rem,4.3vw,3.85rem)] font-extrabold leading-[1.08] tracking-tight text-white [text-wrap:balance]"
              />

              <p className="hero-stagger mt-5 max-w-2xl text-base sm:text-lg leading-relaxed text-white/85">
                {settings?.hero_subheadline ||
                  'Experience traditional Ghanaian drumming, choral harmony, and ceremonial Borborbor dance — curated by a structured cultural ensemble ready for weddings, festivals, durbars, and civic celebrations.'}
              </p>

              <div className="hero-stagger mt-8 flex flex-wrap items-center gap-4">
                <Link
                  to="/services"
                  className="group inline-flex items-center gap-2 rounded-lg bg-[#00B894] px-6 py-3.5 text-sm font-bold text-white shadow-lg shadow-black/25 hover:bg-[#00a181] hover:scale-[1.02] active:scale-[0.98] transition-all focus:outline-none focus-visible:ring-4 focus-visible:ring-[#00B894]/50"
                >
                  Explore Performances
                  <ArrowRight
                    className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1"
                    aria-hidden="true"
                  />
                </Link>
                <Link
                  to="/about"
                  className="inline-flex items-center gap-2 rounded-lg border border-white/35 bg-white/10 backdrop-blur-sm px-6 py-3.5 text-sm font-semibold text-white hover:bg-white/20 transition-all focus:outline-none focus-visible:ring-4 focus-visible:ring-white/30"
                >
                  Learn About Us
                </Link>
              </div>

              {/* Interactive Hero Carousel Controls (visible when > 1 approved asset) */}
              {approvedHeroSlides.length > 1 && (
                <div className="hero-stagger mt-8 flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => stepHeroSlide(-1)}
                      aria-label="Previous hero visual"
                      className="rounded-full border border-white/25 bg-white/10 p-2 text-white hover:bg-[#00B894] hover:border-[#00B894] transition-colors"
                    >
                      <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => stepHeroSlide(1)}
                      aria-label="Next hero visual"
                      className="rounded-full border border-white/25 bg-white/10 p-2 text-white hover:bg-[#00B894] hover:border-[#00B894] transition-colors"
                    >
                      <ChevronRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setHeroPaused((p) => !p)}
                      aria-label={heroPaused ? 'Resume hero slideshow' : 'Pause hero slideshow'}
                      className="rounded-full border border-white/25 bg-white/10 p-2 text-white hover:bg-white/20 transition-colors"
                    >
                      {heroPaused ? (
                        <Play className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                    </button>
                  </div>

                  <div className="flex items-center gap-2" aria-label="Hero slide pagination">
                    {approvedHeroSlides.map((slide, idx) => (
                      <button
                        key={slide.url}
                        type="button"
                        onClick={() => setHeroSlideIndex(idx)}
                        aria-label={`View slide ${idx + 1}: ${slide.caption}`}
                        className={`h-2 rounded-full transition-all duration-300 ${
                          idx === heroSlideIndex
                            ? 'w-7 bg-[#00B894]'
                            : 'w-2 bg-white/40 hover:bg-white/75'
                        }`}
                      />
                    ))}
                  </div>
                  <span className="text-[11px] font-semibold text-white/75 tabular-nums">
                    {String(heroSlideIndex + 1).padStart(2, '0')} /{' '}
                    {String(approvedHeroSlides.length).padStart(2, '0')}
                  </span>
                </div>
              )}
            </div>

            {/* Right Framed Crest Card (desktop only so mobile hero stays uncluttered above floating concierge) */}
            <div className="hero-stagger hidden lg:flex lg:col-span-4 flex-col items-end justify-end gap-4">
              <motion.div
                whileHover={prefersReduced ? undefined : { y: -4 }}
                transition={{ duration: 0.3, ease: CULTURAL_EASE }}
                className="w-full max-w-xs rounded-2xl border border-white/25 bg-[#002B30]/65 backdrop-blur-md p-6 text-left shadow-2xl"
              >
                <div className="flex items-center gap-3.5">
                  <img
                    src={organization.logo_url || '/assets/aistudio/logo_13648353.jpg'}
                    alt={`${organization.name} emblem`}
                    className="h-14 w-14 rounded-full border-2 border-[#00B894] bg-white object-cover shrink-0"
                  />
                  <div>
                    <p className="text-base font-extrabold text-white leading-snug">
                      {organization.name}
                    </p>
                    <p className="text-sm font-bold text-[#6EE7B7]">
                      {organization.tagline || 'Amenuveve'}
                    </p>
                  </div>
                </div>
                <p className="mt-4 text-xs leading-relaxed text-white/85">
                  {activeSlide.isIllustrative
                    ? 'Illustrative cultural stage backdrop shown until leadership uploads official photography in Organization Settings.'
                    : activeSlide.caption}
                </p>
                <Link
                  to="/book"
                  className="mt-4 inline-flex items-center gap-1.5 text-xs font-bold text-white underline decoration-[#00B894] decoration-2 underline-offset-4 hover:text-[#6EE7B7] transition-colors"
                >
                  Book Live Performance
                  <ArrowRight className="h-3.5 w-3.5 text-[#6EE7B7]" aria-hidden="true" />
                </Link>
              </motion.div>
            </div>
          </div>
        </div>

        {/* Gentle Scroll Cue Anchor */}
        <a
          href="#about-story"
          aria-label="Scroll to organization story"
          className="hidden sm:inline-flex flex-col items-center gap-1.5 absolute bottom-4 left-1/2 -translate-x-1/2 z-10 text-[10px] font-bold uppercase tracking-[0.2em] text-white/75 hover:text-[#6EE7B7] transition-colors"
        >
          <span>Scroll</span>
          <span aria-hidden="true" className="h-4 w-[1px] bg-gradient-to-b from-[#00B894] to-transparent" />
          <ArrowDown
            className={`h-3.5 w-3.5 text-[#6EE7B7] ${prefersReduced ? '' : 'animate-bounce'}`}
            aria-hidden="true"
          />
        </a>
      </section>

      {/* 2. REAL ANIMATED STATISTICS BAND (Rendered only when real Supabase records exist) */}
      {totalRealMetrics > 0 && (
        <section
          aria-label="Organization live statistics"
          className="border-b border-slate-200 bg-[#F1F8F7] py-9"
        >
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 grid grid-cols-2 gap-6 sm:grid-cols-4">
            <EditorialReveal delay={0}>
              <p className="text-xs font-semibold text-slate-600">Registered Active Members</p>
              <p className="mt-1 text-3xl sm:text-4xl font-extrabold text-[#006D77] tabular-nums">
                <AnimatedCounter value={metrics.activeMembers} />
              </p>
            </EditorialReveal>
            <EditorialReveal delay={0.08}>
              <p className="text-xs font-semibold text-slate-600">Published Departments</p>
              <p className="mt-1 text-3xl sm:text-4xl font-extrabold text-[#006D77] tabular-nums">
                <AnimatedCounter value={metrics.departmentsCount} />
              </p>
            </EditorialReveal>
            <EditorialReveal delay={0.16}>
              <p className="text-xs font-semibold text-slate-600">Performance Packages</p>
              <p className="mt-1 text-3xl sm:text-4xl font-extrabold text-[#006D77] tabular-nums">
                <AnimatedCounter value={metrics.publishedServicesCount} />
              </p>
            </EditorialReveal>
            <EditorialReveal delay={0.24}>
              <p className="text-xs font-semibold text-slate-600">Completed Performances</p>
              <p className="mt-1 text-3xl sm:text-4xl font-extrabold text-[#006D77] tabular-nums">
                <AnimatedCounter value={metrics.completedPerformancesCount} />
              </p>
            </EditorialReveal>
          </div>
        </section>
      )}

      {/* 3. EDITORIAL ABOUT, MISSION & VISION STORYTELLING */}
      <section
        id="about-story"
        className="relative overflow-hidden mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16 lg:py-24"
      >
        <RhythmicArcBackdrop className="absolute inset-x-0 top-6 h-36 opacity-80" />

        <div className="relative grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
          {/* Layered Visual Frame with Clip-Path Mask + Parallax */}
          <div className="relative lg:col-span-5">
            <CulturalRhythmRings
              tone="dark"
              className="absolute -left-16 -top-16 h-64 w-64 opacity-75"
            />
            <ParallaxLayer offsetPx={18}>
              <ImageMaskReveal className="relative overflow-hidden rounded-2xl border border-slate-200 bg-[#F1F8F7] shadow-md">
                <img
                  src={aboutDrumsEditorial}
                  alt="Illustrative traditional Borborbor carved wooden drums, talking drum, and calabash shaker"
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  className="aspect-[4/3] w-full object-cover transition-transform duration-700 hover:scale-[1.04]"
                />
                <div className="border-t border-slate-200/80 bg-white/95 px-5 py-3.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <img
                      src={organization.logo_url || '/assets/aistudio/logo_13648353.jpg'}
                      alt={organization.name}
                      className="h-8 w-8 rounded-full border border-[#006D77]/20 object-cover"
                    />
                    <span className="text-sm font-bold text-[#006D77]">
                      {organization.name} · {organization.tagline || 'Amenuveve'}
                    </span>
                  </div>
                  <span className="text-[11px] font-medium text-slate-500">Drums & Heritage</span>
                </div>
              </ImageMaskReveal>
            </ParallaxLayer>
          </div>

          {/* Progressive Story & Mission / Vision / Values */}
          <div className="lg:col-span-7 space-y-6">
            <EditorialReveal direction="up">
              <p className="text-xs font-bold uppercase tracking-widest text-[#00B894]">
                Cultural Stewardship & Identity
              </p>
              <h2 className="mt-2 text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 [text-wrap:balance]">
                Stewards of Borborbor Tradition, Rhythm & Discipline
              </h2>
              <p className="mt-4 text-sm sm:text-base leading-relaxed text-slate-600">
                {settings?.about_history ||
                  'Our organizational history and founding story will appear here once published by Efadzinam Borborbor Band administrators.'}
              </p>
            </EditorialReveal>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <EditorialReveal delay={0.08}>
                <div className="h-full rounded-xl border border-slate-200 border-t-2 border-t-[#006D77] bg-white p-5 transition-all duration-300 hover:-translate-y-1 hover:shadow-md">
                  <Compass className="h-5 w-5 text-[#006D77]" aria-hidden="true" />
                  <h3 className="mt-3 text-base font-bold text-slate-900">Mission</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                    {settings?.mission ||
                      'Mission statement awaiting publication in Organization Settings.'}
                  </p>
                </div>
              </EditorialReveal>
              <EditorialReveal delay={0.16}>
                <div className="h-full rounded-xl border border-slate-200 border-t-2 border-t-[#00B894] bg-white p-5 transition-all duration-300 hover:-translate-y-1 hover:shadow-md">
                  <ShieldCheck className="h-5 w-5 text-[#00B894]" aria-hidden="true" />
                  <h3 className="mt-3 text-base font-bold text-slate-900">Vision</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                    {settings?.vision ||
                      'Vision statement awaiting publication in Organization Settings.'}
                  </p>
                </div>
              </EditorialReveal>
            </div>

            <EditorialReveal delay={0.2}>
              <div className="rounded-xl border border-slate-200 bg-[#F1F8F7]/80 p-5">
                <h3 className="text-sm font-bold text-slate-900">
                  Core Values & Cultural Principles
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                  {settings?.values_text ||
                    'Core organizational values will be displayed here once configured by leadership.'}
                </p>
              </div>
            </EditorialReveal>

            <EditorialReveal delay={0.24}>
              <Link
                to="/cultural-heritage"
                className="group inline-flex items-center gap-2 text-sm font-bold text-[#006D77] hover:text-[#00B894] transition-colors"
              >
                Explore Cultural Heritage
                <ArrowRight
                  className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1"
                  aria-hidden="true"
                />
              </Link>
            </EditorialReveal>
          </div>
        </div>
      </section>

      {/* 4. REAL-DATA CULTURAL RHYTHM RIBBON */}
      <OrganizationRhythmTicker items={tickerLabels} />

      {/* 5. PERFORMANCE SERVICES — PREMIUM INTERACTIVE BOOKING CARDS */}
      <section className="py-16 lg:py-20 bg-[#F1F8F7]/55">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <EditorialReveal className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-[#006D77]">
                Performance Bookings
              </p>
              <h2 className="mt-2 text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
                Published Services & Packages
              </h2>
            </div>
            <Link
              to="/services"
              className="group inline-flex items-center gap-1.5 text-sm font-semibold text-[#006D77] hover:underline whitespace-nowrap"
            >
              View all services
              <ArrowRight
                className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1"
                aria-hidden="true"
              />
            </Link>
          </EditorialReveal>

          <div className="mt-9">
            {featuredServices.length === 0 ? (
              <EmptyState
                icon={Music}
                title="No performance services published yet"
                description="Published performance packages and official rates configured by the organization will appear here automatically."
                action={
                  <Link
                    to="/contact"
                    className="inline-flex items-center gap-2 rounded-lg bg-[#006D77] px-4 py-2 text-xs font-semibold text-white hover:bg-[#005861]"
                  >
                    Contact Band Office
                  </Link>
                }
              />
            ) : (
              <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
                {featuredServices.map((srv, idx) => {
                  const lowestPackagePrice =
                    srv.packages && srv.packages.length > 0
                      ? Math.min(...srv.packages.map((p) => p.price_pesewas))
                      : null;
                  const displayPesewas = lowestPackagePrice ?? srv.base_price_pesewas;
                  const hasValidPrice = Boolean(displayPesewas && displayPesewas > 0);

                  return (
                    <motion.article
                      key={srv.id}
                      initial={prefersReduced ? false : { opacity: 0, y: 22 }}
                      whileInView={{ opacity: 1, y: 0 }}
                      viewport={{ once: true, amount: 'some' }}
                      transition={{
                        duration: 0.5,
                        delay: Math.min(idx * 0.08, 0.32),
                        ease: CULTURAL_EASE,
                      }}
                      className="group flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white transition-all duration-300 hover:-translate-y-1.5 hover:border-[#006D77]/45 hover:shadow-xl"
                    >
                      <div className="aspect-[4/3] w-full bg-[#F1F8F7] overflow-hidden border-b border-slate-100">
                        {srv.cover_image_url ? (
                          <img
                            src={srv.cover_image_url}
                            alt={srv.name}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                          />
                        ) : (
                          <div className="flex h-full w-full flex-col items-center justify-center p-6 text-center bg-gradient-to-br from-[#F1F8F7] to-white">
                            <Drum
                              className="h-9 w-9 text-[#006D77]/55 transition-transform duration-300 group-hover:scale-110 group-hover:rotate-3"
                              aria-hidden="true"
                            />
                            <p className="mt-2 text-xs font-medium text-slate-500">{srv.category}</p>
                          </div>
                        )}
                      </div>
                      <div className="flex flex-1 flex-col p-6">
                        <p className="text-xs font-medium text-slate-500">
                          {srv.category}
                          {srv.duration_label ? ` · ${srv.duration_label}` : ''}
                        </p>
                        <h3 className="mt-1.5 text-lg font-bold text-slate-900 group-hover:text-[#006D77] transition-colors">
                          {srv.name}
                        </h3>
                        <p className="mt-2 flex-1 text-sm leading-relaxed text-slate-600 line-clamp-3">
                          {srv.description}
                        </p>
                        <div className="mt-5 border-t border-slate-100 pt-4 space-y-3">
                          <div className="flex items-baseline justify-between gap-2">
                            <span className="text-[11px] font-medium text-slate-500">
                              {lowestPackagePrice ? 'Starting from' : 'Published Rate'}
                            </span>
                            <span className="text-base font-extrabold text-[#006D77] tabular-nums">
                              {hasValidPrice
                                ? formatPesewasToGHS(displayPesewas!)
                                : 'Enquiry Required'}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <Link
                              to={`/services/${srv.slug}`}
                              className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-center text-xs font-semibold text-slate-700 hover:border-[#006D77] hover:text-[#006D77] transition-colors whitespace-nowrap"
                            >
                              View Details
                            </Link>
                            <Link
                              to={`/book?service=${encodeURIComponent(srv.id)}`}
                              className="flex-1 rounded-lg bg-[#006D77] px-3 py-2 text-center text-xs font-semibold text-white hover:bg-[#00B894] transition-colors whitespace-nowrap"
                            >
                              Book Now
                            </Link>
                          </div>
                        </div>
                      </div>
                    </motion.article>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 6. DEPARTMENT SHOWCASE — INTERACTIVE HORIZONTAL SLIDER */}
      <section className="relative overflow-hidden mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16 lg:py-20">
        <RhythmicArcBackdrop className="absolute inset-x-0 bottom-4 h-28 opacity-60" />

        <div className="relative space-y-8">
          <EditorialReveal className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-[#00B894]">
                Ensemble Structure
              </p>
              <h2 className="mt-2 text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
                Band Departments & Units
              </h2>
            </div>

            <div className="flex items-center gap-3">
              {departments.length > 1 && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => scrollDeptTrack(deptIndex - 1)}
                    disabled={deptIndex === 0}
                    aria-label="Previous department"
                    className="rounded-full border border-slate-200 bg-white p-2 text-slate-700 hover:border-[#006D77] hover:text-[#006D77] disabled:opacity-40 transition-colors"
                  >
                    <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => scrollDeptTrack(deptIndex + 1)}
                    disabled={deptIndex >= departments.length - 1}
                    aria-label="Next department"
                    className="rounded-full border border-slate-200 bg-white p-2 text-slate-700 hover:border-[#006D77] hover:text-[#006D77] disabled:opacity-40 transition-colors"
                  >
                    <ChevronRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              )}
              <Link
                to="/departments"
                className="group inline-flex items-center gap-1.5 text-sm font-semibold text-[#006D77] hover:underline whitespace-nowrap"
              >
                All departments
                <ArrowRight
                  className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1"
                  aria-hidden="true"
                />
              </Link>
            </div>
          </EditorialReveal>

          {departments.length === 0 ? (
            <EmptyState
              icon={Users}
              title="No public departments yet"
              description="Active departments created by the Super Admin will appear here in an interactive ensemble showcase."
            />
          ) : (
            <div className="space-y-4">
              <div
                ref={deptTrackRef}
                onScroll={handleDeptScroll}
                className="flex gap-5 overflow-x-auto snap-x snap-mandatory scroll-smooth pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              >
                {departments.map((dept, idx) => (
                  <motion.article
                    key={dept.id}
                    initial={prefersReduced ? false : { opacity: 0, y: 18 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 'some' }}
                    transition={{
                      duration: 0.48,
                      delay: Math.min(idx * 0.07, 0.28),
                      ease: CULTURAL_EASE,
                    }}
                    className="group snap-start shrink-0 w-[84%] sm:w-[48%] lg:w-[32%] flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white transition-all duration-300 hover:-translate-y-1 hover:border-[#00B894]/60 hover:shadow-lg"
                  >
                    <div className="aspect-[16/10] w-full overflow-hidden bg-[#F1F8F7] border-b border-slate-100">
                      {dept.image_url ? (
                        <img
                          src={dept.image_url}
                          alt={dept.name}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover transition-transform duration-600 group-hover:scale-105"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#F1F8F7] to-white">
                          <Users
                            className="h-8 w-8 text-[#006D77]/65 transition-transform duration-300 group-hover:scale-110"
                            aria-hidden="true"
                          />
                        </div>
                      )}
                    </div>
                    <div className="flex flex-1 flex-col p-5">
                      <h3 className="text-base font-bold text-slate-900 group-hover:text-[#006D77] transition-colors">
                        {dept.name}
                      </h3>
                      <p className="mt-2 flex-1 text-xs leading-relaxed text-slate-600 line-clamp-3">
                        {dept.description || 'Department details published by leadership.'}
                      </p>
                      <div className="mt-4 pt-3 border-t border-slate-100">
                        <Link
                          to="/departments"
                          className="inline-flex items-center gap-1.5 text-xs font-bold text-[#006D77] hover:text-[#00B894] transition-colors"
                        >
                          View department details
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </Link>
                      </div>
                    </div>
                  </motion.article>
                ))}
              </div>

              {departments.length > 1 && (
                <div className="flex items-center justify-center gap-1.5">
                  {departments.map((dept, idx) => (
                    <button
                      key={dept.id}
                      type="button"
                      onClick={() => scrollDeptTrack(idx)}
                      aria-label={`Focus ${dept.name}`}
                      className={`h-1.5 rounded-full transition-all ${
                        idx === deptIndex ? 'w-6 bg-[#006D77]' : 'w-1.5 bg-slate-300 hover:bg-slate-400'
                      }`}
                    />
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </section>

      <WovenGeometricDivider className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8" />

      {/* 7. UPCOMING PUBLIC EVENTS & ACTIVITIES */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16 lg:py-20">
        <EditorialReveal className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-[#00B894]">
              Public Appearances
            </p>
            <h2 className="mt-2 text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
              Upcoming Events & Activities
            </h2>
          </div>
          <Link
            to="/events"
            className="group inline-flex items-center gap-1.5 text-sm font-semibold text-[#006D77] hover:underline whitespace-nowrap"
          >
            View full schedule
            <ArrowRight
              className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1"
              aria-hidden="true"
            />
          </Link>
        </EditorialReveal>

        <div className="mt-8">
          {events.length === 0 ? (
            <EmptyState
              icon={Calendar}
              title="No public events scheduled"
              description="Public cultural showcases, festivals, and appearances scheduled by leadership will appear here."
            />
          ) : (
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
              {events.slice(0, 4).map((ev, idx) => {
                const badge = formatEventDateBadge(ev.event_date);
                return (
                  <motion.article
                    key={ev.id}
                    initial={prefersReduced ? false : { opacity: 0, y: 18 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 'some' }}
                    transition={{
                      duration: 0.48,
                      delay: Math.min(idx * 0.08, 0.24),
                      ease: CULTURAL_EASE,
                    }}
                    className="group rounded-xl border border-slate-200 bg-white p-5 flex items-center gap-4 transition-all duration-300 hover:-translate-y-0.5 hover:border-[#006D77]/45 hover:shadow-md"
                  >
                    <div className="flex h-16 w-16 shrink-0 flex-col items-center justify-center rounded-xl bg-[#006D77] text-white tabular-nums">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#6EE7B7]">
                        {badge.month}
                      </span>
                      <span className="text-xl font-extrabold leading-none">{badge.day}</span>
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium text-[#006D77] tabular-nums">
                        {ev.event_date} · {ev.start_time.slice(0, 5)}
                      </p>
                      <h3 className="mt-0.5 text-base font-bold text-slate-900 truncate group-hover:text-[#006D77] transition-colors">
                        {ev.title}
                      </h3>
                      <p className="mt-1 flex items-center gap-1 text-xs text-slate-500">
                        <MapPin className="h-3.5 w-3.5 shrink-0 text-[#00B894]" aria-hidden="true" />
                        <span className="truncate">{ev.location}</span>
                      </p>
                    </div>

                    <Link
                      to="/events"
                      className="shrink-0 rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-semibold text-[#006D77] hover:bg-[#006D77] hover:text-white hover:border-[#006D77] transition-colors"
                    >
                      Details
                    </Link>
                  </motion.article>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* 8. IMMERSIVE CULTURAL GALLERY — EDITORIAL MASONRY + TOUCH LIGHTBOX */}
      <section className="relative overflow-hidden border-t border-slate-200 bg-[#F1F8F7]/65 py-16 lg:py-20">
        <RhythmicArcBackdrop
          tone="dark"
          className="pointer-events-none absolute inset-x-0 top-0 h-28 w-full opacity-70"
        />
        <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-8">
          <EditorialReveal className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-[#006D77]">
                Visual Archive
              </p>
              <h2 className="mt-2 text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
                Cultural Gallery
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {galleryCategories.length > 1 && (
                <div className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-200 bg-white p-1">
                  {galleryCategories.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setGalleryCategory(cat)}
                      className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                        galleryCategory === cat
                          ? 'bg-[#006D77] text-white'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              )}
              <Link
                to="/gallery"
                className="group inline-flex items-center gap-1.5 text-sm font-semibold text-[#006D77] hover:underline whitespace-nowrap"
              >
                Open full archive
                <ArrowRight
                  className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1"
                  aria-hidden="true"
                />
              </Link>
            </div>
          </EditorialReveal>

          <WovenGeometricDivider />

          {filteredGallery.length === 0 ? (
            <EmptyState
              icon={ImageIcon}
              title="No approved gallery media uploaded yet"
              description="Photographs and performance videos uploaded by leadership to Supabase Storage will appear here with full-screen lightbox viewing."
              action={
                <Link
                  to="/cultural-heritage"
                  className="inline-flex items-center gap-2 rounded-lg border border-[#006D77]/30 bg-white px-4 py-2 text-xs font-semibold text-[#006D77] hover:bg-[#F1F8F7]"
                >
                  Read Cultural Heritage
                </Link>
              }
            />
          ) : (
            <StaggeredReveal
              key={galleryCategory}
              className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 lg:auto-rows-[220px]"
            >
              {filteredGallery.map((item, idx) => {
                const isLeadFeature = idx === 0 && filteredGallery.length >= 3;
                return (
                  <StaggeredRevealItem
                    key={item.id}
                    className={
                      isLeadFeature
                        ? 'sm:col-span-2 lg:col-span-2 lg:row-span-2 min-h-[280px]'
                        : 'min-h-[220px]'
                    }
                  >
                    <button
                      type="button"
                      onClick={() => setLightboxIndex(idx)}
                      className="group relative h-full w-full overflow-hidden rounded-xl border border-slate-200 bg-white text-left focus:outline-none focus-visible:ring-4 focus-visible:ring-[#00B894]/40"
                    >
                      <div className="h-full w-full overflow-hidden bg-slate-100">
                        {item.media_type === 'video' && item.file_url ? (
                          <video
                            src={item.file_url}
                            className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                            muted
                            playsInline
                          />
                        ) : (
                          <img
                            src={item.file_url || ''}
                            alt={item.title}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                          />
                        )}
                      </div>
                      <div className="absolute inset-0 bg-gradient-to-t from-black/82 via-black/15 to-transparent opacity-85 transition-opacity group-hover:opacity-100" />
                      <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 p-4 text-white">
                        <div className="min-w-0">
                          <p className="text-[11px] font-semibold text-[#6EE7B7]">{item.category}</p>
                          <p className="truncate text-sm font-bold text-white">{item.title}</p>
                        </div>
                        <Expand
                          className="h-4 w-4 shrink-0 text-white/80 transition-transform duration-200 group-hover:scale-110 group-hover:text-white"
                          aria-hidden="true"
                        />
                      </div>
                    </button>
                  </StaggeredRevealItem>
                );
              })}
            </StaggeredReveal>
          )}
        </div>
      </section>

      {/* 9. CONTACT, PARALLAX STAGE CTA & QUICK BOOKING LOOKUP */}
      <section className="relative overflow-hidden bg-[#006D77] py-16 lg:py-22 text-white">
        <ParallaxLayer
          offsetPx={24}
          className="pointer-events-none absolute -inset-y-10 inset-x-0"
        >
          <img
            src={heritageStageShowcase}
            alt="Illustrative cultural ensemble performance stage artwork"
            loading="lazy"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover opacity-22 mix-blend-luminosity"
          />
        </ParallaxLayer>
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-[#00555D]/95 via-[#006D77]/90 to-[#004A52]/95" />
        <CulturalRhythmRings
          tone="light"
          className="absolute -left-24 -bottom-24 h-80 w-80 opacity-45"
        />

        <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 items-start gap-12 lg:grid-cols-12">
            <EditorialReveal className="lg:col-span-7 space-y-6">
              <div>
                <p className="text-xs font-bold uppercase tracking-widest text-[#6EE7B7]">
                  Invite Efadzinam Borborbor Band
                </p>
                <h2 className="mt-2 text-2xl sm:text-4xl font-extrabold tracking-tight text-white [text-wrap:balance]">
                  Ready to Book Authentic Borborbor Performance for Your Celebration?
                </h2>
                <p className="mt-4 max-w-xl text-sm sm:text-base leading-relaxed text-white/85">
                  Browse published performance services, submit your event details directly without
                  creating an account, and complete payment via Moolre Mobile Money — or speak with
                  our Amenuveve AI concierge.
                </p>
              </div>

              <div className="flex flex-wrap gap-3.5">
                <Link
                  to="/book"
                  className="group inline-flex items-center gap-2 rounded-lg bg-[#00B894] px-6 py-3 text-sm font-bold text-white hover:bg-[#00a181] transition-all hover:scale-[1.02]"
                >
                  Start Performance Booking
                  <ArrowRight
                    className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1"
                    aria-hidden="true"
                  />
                </Link>
                <Link
                  to="/contact"
                  className="inline-flex items-center gap-2 rounded-lg border border-white/30 bg-white/10 px-6 py-3 text-sm font-semibold text-white hover:bg-white/20 transition-colors"
                >
                  Band Office & Contact
                </Link>
              </div>

              {(settings?.contact_phone || settings?.contact_email || settings?.city) && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 border-t border-white/15 pt-6 text-xs text-white/90">
                  {settings.contact_phone && (
                    <div className="flex items-start gap-2.5">
                      <Phone className="h-4 w-4 text-[#6EE7B7] shrink-0 mt-0.5" aria-hidden="true" />
                      <div>
                        <p className="text-white/65">Official Phone</p>
                        <p className="font-semibold tabular-nums">{settings.contact_phone}</p>
                      </div>
                    </div>
                  )}
                  {settings.contact_email && (
                    <div className="flex items-start gap-2.5">
                      <Mail className="h-4 w-4 text-[#6EE7B7] shrink-0 mt-0.5" aria-hidden="true" />
                      <div>
                        <p className="text-white/65">Official Email</p>
                        <p className="font-semibold break-all">{settings.contact_email}</p>
                      </div>
                    </div>
                  )}
                  {settings.city && (
                    <div className="flex items-start gap-2.5">
                      <MapPin className="h-4 w-4 text-[#6EE7B7] shrink-0 mt-0.5" aria-hidden="true" />
                      <div>
                        <p className="text-white/65">Location</p>
                        <p className="font-semibold">
                          {settings.city}
                          {settings.region ? `, ${settings.region}` : ''}
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </EditorialReveal>

            <EditorialReveal
              delay={0.12}
              className="lg:col-span-5 rounded-2xl border border-white/20 bg-white p-6 text-slate-900 shadow-2xl"
            >
              <h3 className="text-base font-extrabold text-slate-900">Quick Booking Lookup</h3>
              <p className="mt-1 text-xs text-slate-500">
                Enter your booking reference and the last 4 digits of your phone number to verify
                payment and approval status.
              </p>

              <form onSubmit={handleQuickLookup} className="mt-4 space-y-3">
                <div>
                  <label htmlFor="home-lk-ref" className="block text-xs font-semibold text-slate-700">
                    Booking Reference
                  </label>
                  <input
                    id="home-lk-ref"
                    type="text"
                    placeholder="EBB-XXXXXX-XXXX"
                    value={lookupRef}
                    onChange={(e) => setLookupRef(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono uppercase focus:border-[#006D77] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="home-lk-last4" className="block text-xs font-semibold text-slate-700">
                    Phone Last 4 Digits
                  </label>
                  <input
                    id="home-lk-last4"
                    type="text"
                    maxLength={4}
                    placeholder="4567"
                    value={lookupLast4}
                    onChange={(e) => setLookupLast4(e.target.value.replace(/\D/g, ''))}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs font-mono tabular-nums focus:border-[#006D77] focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={lookupBusy || !lookupRef.trim() || lookupLast4.trim().length < 4}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#006D77] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#005861] disabled:opacity-55 transition-colors"
                >
                  <Search className="h-3.5 w-3.5" aria-hidden="true" />
                  {lookupBusy ? 'Checking Status...' : 'Check Booking Status'}
                </button>
              </form>

              {lookupError && (
                <p role="alert" className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-800">
                  {lookupError}
                </p>
              )}

              {lookupResult && (
                <div className="mt-4 rounded-xl border border-slate-200 bg-[#F1F8F7] p-3.5 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-[#006D77]">
                      {lookupResult.booking.booking_reference}
                    </span>
                    <StatusText status={lookupResult.booking.booking_status} />
                  </div>
                  <p className="font-semibold text-slate-900">
                    {lookupResult.booking.service_name_snapshot}
                  </p>
                  <p className="text-slate-600 tabular-nums">
                    Event Date: {lookupResult.booking.event_date} · Payment:{' '}
                    <span className="font-semibold uppercase">
                      {lookupResult.booking.payment_status}
                    </span>
                  </p>
                </div>
              )}
            </EditorialReveal>
          </div>
        </div>
      </section>

      {/* Gallery Full-Screen Lightbox Modal */}
      <GalleryLightboxModal
        items={filteredGallery}
        activeIndex={lightboxIndex}
        onClose={() => setLightboxIndex(null)}
        onChangeIndex={(nextIdx) => setLightboxIndex(nextIdx)}
      />
    </div>
  );
};
