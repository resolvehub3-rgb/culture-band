import React, { useMemo, useState } from 'react';
import { BookOpen, Calendar, Expand, Image as ImageIcon, MapPin, Users } from 'lucide-react';
import { useOrganization } from '../../contexts/OrganizationContext';
import { EmptyState } from '../../components/ui/EmptyState';
import { GalleryLightboxModal } from '../../components/public/CulturalMotionMotifs';

export const DepartmentsPage: React.FC = () => {
  const { departments } = useOrganization();
  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-14 space-y-8">
      <header className="border-b border-slate-200 pb-6">
        <p className="text-xs font-bold uppercase tracking-widest text-[#00B894]">
          Organizational Units
        </p>
        <h1 className="mt-2 text-3xl font-extrabold text-slate-900">Band Departments</h1>
        <p className="mt-2 max-w-2xl text-sm text-slate-600">
          Each department within Efadzinam Borborbor Band upholds specialized artistic, percussive, choral, and logistical excellence.
        </p>
      </header>

      {departments.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No published departments yet"
          description="Departments configured and published by the Super Admin will appear here."
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {departments.map((dept) => (
            <article
              key={dept.id}
              className="overflow-hidden rounded-xl border border-slate-200 bg-white"
            >
              <div className="aspect-[16/10] bg-[#F1F8F7] border-b border-slate-100 overflow-hidden">
                {dept.image_url ? (
                  <img
                    src={dept.image_url}
                    alt={dept.name}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full items-center justify-center">
                    <Users className="h-9 w-9 text-[#006D77]/45" aria-hidden="true" />
                  </div>
                )}
              </div>
              <div className="p-6">
                <h2 className="text-lg font-bold text-slate-900">{dept.name}</h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  {dept.description || 'Department overview awaiting publication.'}
                </p>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
};

export const GalleryPage: React.FC = () => {
  const { media } = useOrganization();
  const [category, setCategory] = useState('All');
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  const visualMedia = useMemo(
    () => media.filter((m) => m.media_type === 'image' || m.media_type === 'video'),
    [media]
  );

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(visualMedia.map((m) => m.category)))],
    [visualMedia]
  );

  const filtered = visualMedia.filter((m) => category === 'All' || m.category === category);

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-14 space-y-8">
      <header className="border-b border-slate-200 pb-6">
        <p className="text-xs font-bold uppercase tracking-widest text-[#00B894]">
          Approved Media Archive
        </p>
        <h1 className="mt-2 text-3xl font-extrabold text-slate-900">Cultural Media Gallery</h1>
        <p className="mt-2 max-w-2xl text-sm text-slate-600">
          Authentic performance photographs and cultural video highlights approved by leadership.
        </p>
      </header>

      {categories.length > 1 && (
        <div className="flex flex-wrap items-center gap-1.5 bg-[#F1F8F7] p-1 rounded-lg w-fit">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                category === cat ? 'bg-white text-[#006D77] shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      )}

      {filtered.length === 0 ? (
        <EmptyState
          icon={ImageIcon}
          title="No gallery media published yet"
          description="Approved photographs and performance videos uploaded to Supabase Storage will be showcased here."
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((item, idx) => (
            <figure
              key={item.id}
              className="group overflow-hidden rounded-xl border border-slate-200 bg-white transition-all hover:border-[#006D77]/40 hover:shadow-md"
            >
              <button
                type="button"
                onClick={() => setLightboxIndex(idx)}
                className="relative block aspect-[4/3] w-full bg-[#F1F8F7] overflow-hidden focus:outline-none focus-visible:ring-4 focus-visible:ring-[#00B894]/40"
              >
                {item.media_type === 'video' && item.file_url ? (
                  <video src={item.file_url} className="h-full w-full object-cover" muted playsInline />
                ) : item.file_url ? (
                  <img
                    src={item.file_url}
                    alt={item.title}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                ) : (
                  <div className="flex h-full items-center justify-center">
                    <ImageIcon className="h-8 w-8 text-[#006D77]/40" aria-hidden="true" />
                  </div>
                )}
                <span className="absolute right-3 top-3 rounded-lg bg-black/55 p-1.5 text-white opacity-0 transition-opacity group-hover:opacity-100">
                  <Expand className="h-4 w-4" aria-hidden="true" />
                </span>
              </button>
              <figcaption className="p-4">
                <p className="text-[11px] font-medium text-slate-500">{item.category}</p>
                <p className="mt-1 text-sm font-bold text-slate-900">{item.title}</p>
                {item.description && (
                  <p className="mt-1 text-xs text-slate-600">{item.description}</p>
                )}
              </figcaption>
            </figure>
          ))}
        </div>
      )}

      <GalleryLightboxModal
        items={filtered}
        activeIndex={lightboxIndex}
        onClose={() => setLightboxIndex(null)}
        onChangeIndex={setLightboxIndex}
      />
    </div>
  );
};

export const CulturalHeritagePage: React.FC = () => {
  const { media } = useOrganization();
  const stories = media.filter(
    (m) =>
      m.media_type === 'story' ||
      m.category === 'Cultural Story' ||
      m.category === 'Historical Archive'
  );

  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 py-14 space-y-8">
      <header className="border-b border-slate-200 pb-6">
        <p className="text-xs font-bold uppercase tracking-widest text-[#00B894]">
          Heritage & Oral Traditions
        </p>
        <h1 className="mt-2 text-3xl font-extrabold text-slate-900">
          Borborbor Cultural Heritage
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-slate-600">
          Verified historical notes, drum language explanations, traditional attire symbolism, and cultural stories curated by Efadzinam Borborbor Band.
        </p>
      </header>

      {stories.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="No cultural heritage articles published yet"
          description="Cultural stories, dance histories, and archival entries published from the Cultural Library will appear here."
        />
      ) : (
        <div className="space-y-6">
          {stories.map((story) => (
            <article
              key={story.id}
              className="rounded-xl border border-slate-200 bg-white p-6 space-y-3"
            >
              <p className="text-xs font-semibold text-[#006D77]">{story.category}</p>
              <h2 className="text-xl font-bold text-slate-900">{story.title}</h2>
              {story.file_url && story.media_type === 'image' && (
                <img
                  src={story.file_url}
                  alt={story.title}
                  referrerPolicy="no-referrer"
                  className="max-h-72 w-full rounded-lg object-cover"
                />
              )}
              <p className="text-sm leading-relaxed text-slate-700 whitespace-pre-line">
                {story.story_content || story.description}
              </p>
            </article>
          ))}
        </div>
      )}
    </div>
  );
};

export const EventsPage: React.FC = () => {
  const { events } = useOrganization();

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-14 space-y-8">
      <header className="border-b border-slate-200 pb-6">
        <p className="text-xs font-bold uppercase tracking-widest text-[#00B894]">
          Public Appearances
        </p>
        <h1 className="mt-2 text-3xl font-extrabold text-slate-900">Upcoming Public Events</h1>
        <p className="mt-2 max-w-2xl text-sm text-slate-600">
          Festivals, public cultural showcases, and community gatherings approved for public listing.
        </p>
      </header>

      {events.length === 0 ? (
        <EmptyState
          icon={Calendar}
          title="No public events currently scheduled"
          description="When leadership publishes an upcoming public performance or community festival, it will appear here."
        />
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {events.map((ev) => (
            <article
              key={ev.id}
              className="rounded-xl border border-slate-200 bg-white p-6 space-y-2"
            >
              <p className="text-xs font-bold text-[#006D77] tabular-nums">
                {ev.event_date} · {ev.start_time.slice(0, 5)}
                {ev.end_time ? ` – ${ev.end_time.slice(0, 5)}` : ''}
              </p>
              <h2 className="text-lg font-bold text-slate-900">{ev.title}</h2>
              <p className="flex items-center gap-1.5 text-xs text-slate-500">
                <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{ev.location}</span>
              </p>
              {ev.description && (
                <p className="pt-2 text-sm text-slate-600 leading-relaxed">{ev.description}</p>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
};

export const LegalPage: React.FC<{ mode: 'privacy' | 'terms' }> = ({ mode }) => {
  const { organization } = useOrganization();
  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 py-14 space-y-6">
      <h1 className="text-3xl font-extrabold text-slate-900">
        {mode === 'privacy' ? 'Privacy Policy' : 'Terms of Service'}
      </h1>
      <p className="text-xs text-slate-500">
        {organization.name} ({organization.tagline || 'Amenuveve'})
      </p>
      {mode === 'privacy' ? (
        <div className="space-y-4 text-sm leading-relaxed text-slate-700">
          <p>
            Efadzinam Borborbor Band collects only the customer contact and event information required to evaluate, coordinate, and fulfill performance bookings, alongside verified Mobile Money transaction references from Moolre and SMS delivery logs from SasuSync.
          </p>
          <p>
            Customers do not create public accounts. Internal member profiles, attendance logs, and organizational documents are restricted to authorized personnel through Supabase Row Level Security.
          </p>
          <p>
            We never sell or expose personal phone numbers, payment records, or confidential organizational documents to unauthorized third parties.
          </p>
        </div>
      ) : (
        <div className="space-y-4 text-sm leading-relaxed text-slate-700">
          <p>
            Submitting a performance booking request and completing Mobile Money payment via Moolre places your request into the official Efadzinam Borborbor Band administrative review queue. Payment verification does not constitute automatic event confirmation until leadership issues approval.
          </p>
          <p>
            If a paid booking is declined by organizational leadership, the booking is marked Rejected, notification is sent via SasuSync SMS, and a refund resolution record is queued in accordance with the organization&apos;s published cancellation and refund policy.
          </p>
        </div>
      )}
    </div>
  );
};
