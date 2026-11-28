import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Compass, ShieldCheck, Users } from 'lucide-react';
import { useOrganization } from '../../contexts/OrganizationContext';
import { AnimatedCounter } from '../../components/ui/AnimatedCounter';

export const AboutPage: React.FC = () => {
  const { organization, settings, metrics } = useOrganization();

  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 py-14 space-y-12">
      <header className="border-b border-slate-200 pb-8">
        <p className="text-xs font-bold uppercase tracking-widest text-[#00B894]">
          About {organization.name} · {organization.tagline || 'Amenuveve'}
        </p>
        <h1 className="mt-2 text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900">
          Cultural Stewardship, Rhythm & Organizational Excellence
        </h1>
        <p className="mt-4 max-w-3xl text-base leading-relaxed text-slate-600">
          {settings?.cultural_identity ||
            'Efadzinam Borborbor Band ("Amenuveve") is dedicated to preserving and performing authentic Borborbor drumming, dance, and choral heritage.'}
        </p>
      </header>

      <section className="grid grid-cols-1 sm:grid-cols-3 gap-6 border-b border-slate-200 pb-10">
        <div className="rounded-xl border border-slate-200 p-5 bg-[#F1F8F7]/60">
          <p className="text-xs font-medium text-slate-500">Active Members</p>
          <p className="mt-1 text-3xl font-extrabold text-[#006D77]">
            <AnimatedCounter value={metrics.activeMembers} />
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 p-5 bg-[#F1F8F7]/60">
          <p className="text-xs font-medium text-slate-500">Published Departments</p>
          <p className="mt-1 text-3xl font-extrabold text-[#006D77]">
            <AnimatedCounter value={metrics.departmentsCount} />
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 p-5 bg-[#F1F8F7]/60">
          <p className="text-xs font-medium text-slate-500">Completed Performances</p>
          <p className="mt-1 text-3xl font-extrabold text-[#006D77]">
            <AnimatedCounter value={metrics.completedPerformancesCount} />
          </p>
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="text-xl font-bold text-slate-900">Organizational History</h2>
        <p className="text-sm leading-loose text-slate-700 whitespace-pre-line">
          {settings?.about_history ||
            'Our full organizational history has not yet been published in Organization Settings. Once configured by the Super Admin or Executive leadership, it will appear here verbatim.'}
        </p>
      </section>

      <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="rounded-xl border border-slate-200 p-6">
          <Compass className="h-5 w-5 text-[#006D77]" aria-hidden="true" />
          <h2 className="mt-3 text-lg font-bold text-slate-900">Mission</h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            {settings?.mission || 'Mission statement awaiting publication.'}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 p-6">
          <ShieldCheck className="h-5 w-5 text-[#00B894]" aria-hidden="true" />
          <h2 className="mt-3 text-lg font-bold text-slate-900">Vision</h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            {settings?.vision || 'Vision statement awaiting publication.'}
          </p>
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-[#F1F8F7]/60 p-6">
        <Users className="h-5 w-5 text-[#006D77]" aria-hidden="true" />
        <h2 className="mt-3 text-lg font-bold text-slate-900">Values & Community Standards</h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-600 whitespace-pre-line">
          {settings?.values_text || 'Core values awaiting publication.'}
        </p>
        <div className="mt-6">
          <Link
            to="/services"
            className="inline-flex items-center gap-2 rounded-lg bg-[#006D77] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#005861]"
          >
            Explore Performance Packages
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </section>
    </div>
  );
};
