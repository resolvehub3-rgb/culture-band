import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Drum, Music, Search } from 'lucide-react';
import { useOrganization } from '../../contexts/OrganizationContext';
import { formatPesewasToGHS } from '../../utils/finance';
import { EmptyState } from '../../components/ui/EmptyState';

export const ServicesPage: React.FC = () => {
  const { services } = useOrganization();
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');

  const categories = useMemo(() => {
    const set = new Set<string>(services.map((s) => s.category));
    return ['All', ...Array.from(set)];
  }, [services]);

  const filtered = useMemo(() => {
    return services.filter((s) => {
      const catMatch = selectedCategory === 'All' || s.category === selectedCategory;
      const q = search.trim().toLowerCase();
      const qMatch =
        !q || s.name.toLowerCase().includes(q) || s.description.toLowerCase().includes(q);
      return catMatch && qMatch;
    });
  }, [services, selectedCategory, search]);

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-14 space-y-8">
      <div className="border-b border-slate-200 pb-6 flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-[#00B894]">
            Live Published Packages
          </p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-slate-900">
            Performance Services & Rates
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-600">
            Select a published cultural performance service to view inclusions, requirements, package tiers, and real GHS pricing.
          </p>
        </div>

        <div className="relative w-full md:w-72">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" aria-hidden="true" />
          <label htmlFor="service-search" className="sr-only">
            Search performance services
          </label>
          <input
            id="service-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search performances..."
            className="w-full rounded-lg border border-slate-200 pl-9 pr-3 py-2 text-sm text-slate-900 focus:border-[#006D77] focus:outline-none"
          />
        </div>
      </div>

      {categories.length > 1 && (
        <div className="flex flex-wrap items-center gap-1.5 bg-[#F1F8F7] p-1 rounded-lg w-fit">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                selectedCategory === cat
                  ? 'bg-white text-[#006D77] shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      )}

      {filtered.length === 0 ? (
        <EmptyState
          icon={Music}
          title="No published services found"
          description="Administrators have not published any performance packages matching your criteria yet. Check back soon or contact the band office."
          action={
            <Link
              to="/contact"
              className="inline-flex items-center rounded-lg bg-[#006D77] px-4 py-2 text-xs font-semibold text-white hover:bg-[#005861]"
            >
              Contact Organization
            </Link>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((srv) => {
            const pkgPrices = (srv.packages || []).map((p) => p.price_pesewas);
            const lowest = pkgPrices.length > 0 ? Math.min(...pkgPrices) : srv.base_price_pesewas;
            const validPrice = Boolean(lowest && lowest > 0);

            return (
              <article
                key={srv.id}
                className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white"
              >
                <div className="aspect-[4/3] w-full bg-[#F1F8F7] border-b border-slate-100 overflow-hidden">
                  {srv.cover_image_url ? (
                    <img
                      src={srv.cover_image_url}
                      alt={srv.name}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center p-6 text-center">
                      <Drum className="h-8 w-8 text-[#006D77]/50" aria-hidden="true" />
                      <p className="mt-2 text-xs font-medium text-slate-500">{srv.category}</p>
                    </div>
                  )}
                </div>

                <div className="flex flex-1 flex-col p-6">
                  <p className="text-xs font-medium text-slate-500">
                    {srv.category}
                    {srv.duration_label ? ` · ${srv.duration_label}` : ''}
                    {srv.packages && srv.packages.length > 0
                      ? ` · ${srv.packages.length} packages`
                      : ''}
                  </p>
                  <h2 className="mt-1.5 text-lg font-bold text-slate-900">{srv.name}</h2>
                  <p className="mt-2 flex-1 text-sm leading-relaxed text-slate-600 line-clamp-3">
                    {srv.description}
                  </p>

                  <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4">
                    <div>
                      <p className="text-[11px] font-medium text-slate-500">
                        {pkgPrices.length > 0 ? 'Packages from' : 'Published Rate'}
                      </p>
                      <p className="text-base font-extrabold text-[#006D77] tabular-nums">
                        {validPrice ? formatPesewasToGHS(lowest!) : 'Enquiry Required'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Link
                        to={`/services/${srv.slug}`}
                        className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        View
                      </Link>
                      {validPrice && (
                        <Link
                          to={`/book?service=${encodeURIComponent(srv.id)}`}
                          className="rounded-lg bg-[#006D77] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#005861]"
                        >
                          Book
                        </Link>
                      )}
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
