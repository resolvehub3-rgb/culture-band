import React from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowRight, Award, Compass, Quote, ShieldCheck, Users } from 'lucide-react';
import { useOrganization } from '../../contexts/OrganizationContext';
import { AnimatedCounter } from '../../components/ui/AnimatedCounter';
import { EmptyState } from '../../components/ui/EmptyState';
import { getFounderInitials } from '../../utils/founders';
import { CULTURAL_EASE, EditorialReveal } from '../../components/public/MotionPrimitives';
import {
  RhythmicArcBackdrop,
  WovenGeometricDivider,
} from '../../components/public/CulturalMotionMotifs';

export const AboutPage: React.FC = () => {
  const { organization, settings, founders, metrics } = useOrganization();
  const prefersReduced = useReducedMotion();

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-14 space-y-14">
      <header className="relative overflow-hidden border-b border-slate-200 pb-9">
        <RhythmicArcBackdrop className="pointer-events-none absolute inset-x-0 -top-6 h-32 opacity-70" />
        <div className="relative">
          <div className="inline-flex items-center gap-3">
            <img
              src={organization.logo_url || '/assets/aistudio/logo_13648353.jpg'}
              alt={`${organization.name} emblem`}
              className="h-10 w-10 rounded-lg border border-slate-200 object-cover"
            />
            <p className="text-sm font-extrabold tracking-tight text-[#006D77]">
              {organization.name} <span className="text-[#00B894]">·</span>{' '}
              <span className="text-[#00B894]">{organization.tagline || 'Amenuveve'}</span>
            </p>
          </div>
          <h1 className="mt-4 max-w-4xl text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900 [text-wrap:balance]">
            Cultural Stewardship, Rhythm &amp; Organizational Excellence
          </h1>
          <p className="mt-4 max-w-3xl text-base leading-relaxed text-slate-600">
            {settings?.cultural_identity ||
              'Efadzinam Borborbor Band ("Amenuveve") is dedicated to preserving and performing authentic Borborbor drumming, dance, and choral heritage.'}
          </p>
        </div>
      </header>

      <section className="grid grid-cols-1 sm:grid-cols-3 gap-6 border-b border-slate-200 pb-10">
        <div className="rounded-xl border border-slate-200 p-5 bg-[#F1F8F7]/60">
          <p className="text-xs font-medium text-slate-500">Active Members</p>
          <p className="mt-1 text-3xl font-extrabold text-[#006D77] tabular-nums">
            <AnimatedCounter value={metrics.activeMembers} />
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 p-5 bg-[#F1F8F7]/60">
          <p className="text-xs font-medium text-slate-500">Published Departments</p>
          <p className="mt-1 text-3xl font-extrabold text-[#006D77] tabular-nums">
            <AnimatedCounter value={metrics.departmentsCount} />
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 p-5 bg-[#F1F8F7]/60">
          <p className="text-xs font-medium text-slate-500">Completed Performances</p>
          <p className="mt-1 text-3xl font-extrabold text-[#006D77] tabular-nums">
            <AnimatedCounter value={metrics.completedPerformancesCount} />
          </p>
        </div>
      </section>

      {/* Founders & Pioneers Editorial Showcase (Auto-updates via Supabase Realtime) */}
      <section aria-labelledby="founders-heading" className="space-y-8">
        <EditorialReveal className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 pb-5">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-[#00B894]">
              Founding Heritage &amp; Stewards
            </p>
            <h2
              id="founders-heading"
              className="mt-1.5 text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900"
            >
              Founders &amp; Cultural Pioneers
            </h2>
          </div>
          <p className="text-xs font-medium text-slate-500 max-w-sm">
            The visionary drummers, vocalists, and cultural leaders who established {organization.name} ({organization.tagline || 'Amenuveve'}).
          </p>
        </EditorialReveal>

        <AnimatePresence mode="wait">
          {founders.length === 0 ? (
            <motion.div
              key="founders-empty"
              initial={prefersReduced ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.25 }}
            >
              <EmptyState
                icon={Award}
                title="Founder details awaiting publication"
                description="Official founder names, portraits, and biographical tributes published by band leadership will appear here automatically."
              />
            </motion.div>
          ) : founders.length === 1 ? (
            <motion.article
              key={`founder-spotlight-${founders[0].id}-${founders[0].name}-${founders[0].photo_url || ''}`}
              initial={prefersReduced ? false : { opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.45, ease: CULTURAL_EASE }}
              className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
            >
              <div className="grid grid-cols-1 md:grid-cols-12">
                <div className="md:col-span-5 aspect-[4/5] md:aspect-auto md:min-h-[380px] bg-[#F1F8F7] border-b md:border-b-0 md:border-r border-slate-200 overflow-hidden">
                  {founders[0].photo_url ? (
                    <img
                      src={founders[0].photo_url}
                      alt={`${founders[0].name} — ${founders[0].role_title}`}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover object-top"
                    />
                  ) : (
                    <div className="flex h-full min-h-[280px] flex-col items-center justify-center bg-gradient-to-br from-[#F1F8F7] to-white p-8">
                      <div className="flex h-24 w-24 items-center justify-center rounded-full border border-[#006D77]/20 bg-white text-3xl font-extrabold text-[#006D77]">
                        {getFounderInitials(founders[0].name)}
                      </div>
                    </div>
                  )}
                </div>

                <div className="md:col-span-7 p-7 sm:p-10 flex flex-col justify-center space-y-5">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#006D77]">
                      <span>{founders[0].role_title}</span>
                      {founders[0].founded_year && (
                        <>
                          <span aria-hidden="true" className="text-slate-300">
                            ·
                          </span>
                          <span className="text-slate-500">Est. {founders[0].founded_year}</span>
                        </>
                      )}
                    </div>
                    <h3 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
                      {founders[0].name}
                    </h3>
                  </div>

                  {founders[0].bio && (
                    <p className="text-sm sm:text-base leading-relaxed text-slate-600 whitespace-pre-line">
                      {founders[0].bio}
                    </p>
                  )}

                  {founders[0].quote && (
                    <blockquote className="flex items-start gap-3 rounded-xl border border-slate-200 bg-[#F1F8F7]/75 p-4 text-sm italic text-slate-800">
                      <Quote
                        className="h-4 w-4 shrink-0 text-[#00B894] mt-1"
                        aria-hidden="true"
                      />
                      <span>&ldquo;{founders[0].quote}&rdquo;</span>
                    </blockquote>
                  )}
                </div>
              </div>
            </motion.article>
          ) : (
            <motion.div
              key={`founders-grid-${founders.map((f) => `${f.id}:${f.name}:${f.photo_url || ''}`).join('|')}`}
              initial={prefersReduced ? false : { opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.4, ease: CULTURAL_EASE }}
              className={`grid grid-cols-1 gap-7 ${
                founders.length === 2 ? 'md:grid-cols-2' : 'md:grid-cols-2 lg:grid-cols-3'
              }`}
            >
              {founders.map((founder, idx) => (
                <motion.article
                  key={founder.id}
                  initial={prefersReduced ? false : { opacity: 0, y: 18 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 'some' }}
                  transition={{
                    duration: 0.48,
                    delay: Math.min(idx * 0.08, 0.24),
                    ease: CULTURAL_EASE,
                  }}
                  className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white transition-all duration-300 hover:-translate-y-1 hover:border-[#006D77]/40 hover:shadow-lg"
                >
                  <div className="aspect-[4/4] w-full overflow-hidden border-b border-slate-200 bg-[#F1F8F7]">
                    {founder.photo_url ? (
                      <img
                        src={founder.photo_url}
                        alt={`${founder.name} — ${founder.role_title}`}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover object-top transition-transform duration-700 group-hover:scale-[1.03]"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#F1F8F7] to-white">
                        <div className="flex h-24 w-24 items-center justify-center rounded-full border border-[#006D77]/20 bg-white text-2xl font-extrabold text-[#006D77]">
                          {getFounderInitials(founder.name)}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-1 flex-col justify-between p-6 space-y-4">
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                        <span className="font-semibold text-[#006D77]">
                          {founder.role_title}
                        </span>
                        {founder.founded_year && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>Est. {founder.founded_year}</span>
                          </>
                        )}
                      </div>

                      <h3 className="text-xl font-extrabold tracking-tight text-slate-900">
                        {founder.name}
                      </h3>

                      {founder.bio && (
                        <p className="text-sm leading-relaxed text-slate-600 whitespace-pre-line">
                          {founder.bio}
                        </p>
                      )}
                    </div>

                    {founder.quote && (
                      <blockquote className="flex items-start gap-2.5 rounded-xl border border-slate-200/80 bg-[#F1F8F7]/70 p-3.5 text-xs italic leading-relaxed text-slate-700">
                        <Quote
                          className="h-3.5 w-3.5 shrink-0 text-[#00B894] mt-0.5"
                          aria-hidden="true"
                        />
                        <span>&ldquo;{founder.quote}&rdquo;</span>
                      </blockquote>
                    )}
                  </div>
                </motion.article>
              ))}
            </motion.div>
          )}
        </AnimatePresence>
      </section>

      <WovenGeometricDivider />

      <section className="space-y-4">
        <h2 className="text-2xl font-extrabold tracking-tight text-slate-900">
          Organizational History
        </h2>
        <p className="text-sm sm:text-base leading-loose text-slate-700 whitespace-pre-line">
          {settings?.about_history ||
            'Our full organizational history has not yet been published in Organization Settings. Once configured by the Super Admin or Executive leadership, it will appear here verbatim.'}
        </p>
      </section>

      <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="rounded-xl border border-slate-200 border-t-2 border-t-[#006D77] bg-white p-6">
          <Compass className="h-5 w-5 text-[#006D77]" aria-hidden="true" />
          <h2 className="mt-3 text-lg font-bold text-slate-900">Mission</h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            {settings?.mission || 'Mission statement awaiting publication.'}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 border-t-2 border-t-[#00B894] bg-white p-6">
          <ShieldCheck className="h-5 w-5 text-[#00B894]" aria-hidden="true" />
          <h2 className="mt-3 text-lg font-bold text-slate-900">Vision</h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            {settings?.vision || 'Vision statement awaiting publication.'}
          </p>
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-[#F1F8F7]/60 p-6 sm:p-8">
        <Users className="h-5 w-5 text-[#006D77]" aria-hidden="true" />
        <h2 className="mt-3 text-lg font-bold text-slate-900">Values &amp; Community Standards</h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-600 whitespace-pre-line">
          {settings?.values_text || 'Core values awaiting publication.'}
        </p>
        <div className="mt-6">
          <Link
            to="/services"
            className="inline-flex items-center gap-2 rounded-lg bg-[#006D77] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#005861] transition-colors"
          >
            Explore Performance Packages
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </section>
    </div>
  );
};
