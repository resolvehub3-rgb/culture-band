import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Camera,
  CheckCircle2,
  ExternalLink,
  Globe,
  Layers,
  Music,
  Pencil,
  Plus,
  Search,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { notifyPublicContentSync, useOrganization } from '../../contexts/OrganizationContext';
import { getSupabaseClient } from '../../lib/supabase';
import type { ServicePackage, ServiceRecord } from '../../types/database';
import { formatPesewasToGHS, parseGHSToPesewas } from '../../utils/finance';
import {
  computeServiceStudioStats,
  filterServicesStudio,
  type ServiceStatusFilter,
} from '../../utils/serviceMedia';
import { EmptyState } from '../ui/EmptyState';
import { Modal } from '../ui/Modal';
import { StatusText } from '../ui/StatusText';
import { ServiceCoverStudio } from './ServiceCoverStudio';

const SUGGESTED_CATEGORIES = [
  'Ceremonial Performance',
  'Wedding & Engagement',
  'Festival & Civic Durbar',
  'Cultural Workshop',
  'Funeral & Tribute',
  'Corporate Showcase',
];

export const ServicesManager: React.FC = () => {
  const { organizationId, hasPermission, userId } = useAuth();
  const { refreshPublicData } = useOrganization();

  const [services, setServices] = useState<ServiceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<ServiceStatusFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Studio Modal state (supports both create & edit)
  const [modalOpen, setModalOpen] = useState(false);
  const [editingService, setEditingService] = useState<ServiceRecord | null>(null);
  const [pkgServiceId, setPkgServiceId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [imageUploading, setImageUploading] = useState(false);

  // Service specification form fields
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Ceremonial Performance');
  const [description, setDescription] = useState('');
  const [coverImageUrl, setCoverImageUrl] = useState<string | null>(null);
  const [priceGHS, setPriceGHS] = useState('');
  const [durationLabel, setDurationLabel] = useState('');
  const [inclusionsText, setInclusionsText] = useState('');
  const [requirementsText, setRequirementsText] = useState('');
  const [bookingRestrictions, setBookingRestrictions] = useState('');
  const [status, setStatus] = useState<'draft' | 'published' | 'unpublished'>('published');

  // Package form fields
  const [pkgName, setPkgName] = useState('');
  const [pkgPriceGHS, setPkgPriceGHS] = useState('');
  const [pkgExtraGHS, setPkgExtraGHS] = useState('0');
  const [pkgExtraLabel, setPkgExtraLabel] = useState('');
  const [pkgDuration, setPkgDuration] = useState('');
  const [pkgDescription, setPkgDescription] = useState('');

  const canManage = hasPermission('services.manage');

  const load = useCallback(async () => {
    const supabase = getSupabaseClient();
    if (!supabase || !organizationId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const { data, error: fetchErr } = await supabase
      .from('services')
      .select('*, service_packages(*)')
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: false });

    if (fetchErr) {
      setError(fetchErr.message);
      setLoading(false);
      return;
    }

    const mapped = (data || []).map((s) => ({
      ...s,
      packages: (s.service_packages || []) as ServicePackage[],
    })) as ServiceRecord[];
    setServices(mapped);
    setLoading(false);
  }, [organizationId]);

  useEffect(() => {
    load();

    const supabase = getSupabaseClient();
    if (!supabase || !organizationId) return;

    const channel = supabase
      .channel(`portal-services-${organizationId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'services', filter: `organization_id=eq.${organizationId}` },
        () => {
          void load();
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'service_packages',
          filter: `organization_id=eq.${organizationId}`,
        },
        () => {
          void load();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [load, organizationId]);

  const stats = useMemo(() => computeServiceStudioStats(services), [services]);

  const filteredServices = useMemo(
    () => filterServicesStudio(services, statusFilter, searchQuery),
    [services, statusFilter, searchQuery]
  );

  const resetServiceForm = () => {
    setEditingService(null);
    setName('');
    setCategory('Ceremonial Performance');
    setDescription('');
    setCoverImageUrl(null);
    setPriceGHS('');
    setDurationLabel('');
    setInclusionsText('');
    setRequirementsText('');
    setBookingRestrictions('');
    setStatus('published');
    setError(null);
  };

  const openCreateModal = () => {
    resetServiceForm();
    setModalOpen(true);
  };

  const openEditModal = (srv: ServiceRecord) => {
    setEditingService(srv);
    setName(srv.name);
    setCategory(srv.category);
    setDescription(srv.description);
    setCoverImageUrl(srv.cover_image_url || null);
    setPriceGHS(
      srv.base_price_pesewas !== null && srv.base_price_pesewas !== undefined
        ? (srv.base_price_pesewas / 100).toFixed(2)
        : ''
    );
    setDurationLabel(srv.duration_label || '');
    setInclusionsText(Array.isArray(srv.inclusions) ? srv.inclusions.join('\n') : '');
    setRequirementsText(Array.isArray(srv.requirements) ? srv.requirements.join('\n') : '');
    setBookingRestrictions(srv.booking_restrictions || '');
    setStatus(srv.status === 'archived' ? 'unpublished' : srv.status);
    setError(null);
    setModalOpen(true);
  };

  const handleSaveService = async (e: React.FormEvent) => {
    e.preventDefault();
    const supabase = getSupabaseClient();
    if (!supabase || !organizationId || imageUploading) return;
    setError(null);
    setSuccessMsg(null);
    setBusy(true);

    try {
      const basePesewas = priceGHS.trim() ? parseGHSToPesewas(priceGHS) : null;
      const inclusions = inclusionsText
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean);
      const requirements = requirementsText
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean);

      if (editingService) {
        const { error: updErr } = await supabase
          .from('services')
          .update({
            name: name.trim(),
            category: category.trim(),
            description: description.trim(),
            cover_image_url: coverImageUrl,
            base_price_pesewas: basePesewas,
            duration_label: durationLabel.trim() || null,
            inclusions,
            requirements,
            booking_restrictions: bookingRestrictions.trim() || null,
            status,
            updated_at: new Date().toISOString(),
          })
          .eq('id', editingService.id)
          .eq('organization_id', organizationId);

        if (updErr) throw new Error(updErr.message);
        setSuccessMsg(`Updated "${name.trim()}" and synced live catalog.`);
      } else {
        const slug = `${name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '')}-${Date.now().toString().slice(-4)}`;

        const { error: insErr } = await supabase.from('services').insert({
          organization_id: organizationId,
          name: name.trim(),
          slug,
          category: category.trim(),
          description: description.trim(),
          cover_image_url: coverImageUrl,
          base_price_pesewas: basePesewas,
          duration_label: durationLabel.trim() || null,
          inclusions,
          requirements,
          booking_restrictions: bookingRestrictions.trim() || null,
          status,
          created_by: userId,
        });

        if (insErr) throw new Error(insErr.message);
        setSuccessMsg(`Created "${name.trim()}" in Supabase.`);
      }

      setModalOpen(false);
      resetServiceForm();
      await Promise.all([load(), refreshPublicData()]);
    notifyPublicContentSync();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save service.');
    } finally {
      setBusy(false);
    }
  };

  const handleAddPackage = async (e: React.FormEvent) => {
    e.preventDefault();
    const supabase = getSupabaseClient();
    if (!supabase || !organizationId || !pkgServiceId) return;
    setError(null);
    setSuccessMsg(null);
    setBusy(true);
    try {
      const pricePesewas = parseGHSToPesewas(pkgPriceGHS);
      const extraPesewas = pkgExtraGHS.trim() ? parseGHSToPesewas(pkgExtraGHS) : 0;
      const { error: pkgErr } = await supabase.from('service_packages').insert({
        organization_id: organizationId,
        service_id: pkgServiceId,
        name: pkgName.trim(),
        description: pkgDescription.trim() || null,
        price_pesewas: pricePesewas,
        additional_charge_pesewas: extraPesewas,
        additional_charge_label: pkgExtraLabel.trim() || null,
        duration_label: pkgDuration.trim() || null,
        is_active: true,
      });
      if (pkgErr) throw new Error(pkgErr.message);
      setPkgServiceId(null);
      setPkgName('');
      setPkgPriceGHS('');
      setPkgExtraGHS('0');
      setPkgExtraLabel('');
      setPkgDuration('');
      setPkgDescription('');
      setSuccessMsg('Service package tier added.');
      await Promise.all([load(), refreshPublicData()]);
    notifyPublicContentSync();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add package.');
    } finally {
      setBusy(false);
    }
  };

  const togglePublish = async (srv: ServiceRecord) => {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    setError(null);
    const nextStatus = srv.status === 'published' ? 'unpublished' : 'published';
    const { error: updErr } = await supabase
      .from('services')
      .update({ status: nextStatus, updated_at: new Date().toISOString() })
      .eq('id', srv.id);
    if (updErr) {
      setError(updErr.message);
      return;
    }
    await Promise.all([load(), refreshPublicData()]);
    notifyPublicContentSync();
  };

  const togglePackageActive = async (pkg: ServicePackage) => {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    setError(null);
    const { error: updErr } = await supabase
      .from('service_packages')
      .update({ is_active: !pkg.is_active, updated_at: new Date().toISOString() })
      .eq('id', pkg.id);
    if (updErr) {
      setError(updErr.message);
      return;
    }
    await Promise.all([load(), refreshPublicData()]);
    notifyPublicContentSync();
  };

  const previewPriceLabel = useMemo(() => {
    const trimmed = priceGHS.trim();
    if (!trimmed) return 'Package-priced / Enquiry';
    const numeric = Number(trimmed);
    if (!Number.isFinite(numeric) || numeric < 0) return 'Package-priced / Enquiry';
    return formatPesewasToGHS(Math.round(numeric * 100));
  }, [priceGHS]);

  return (
    <div className="space-y-6">
      {/* Studio Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#00B894]">
            Catalog & Cover Media Studio
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900">
            Performance Services & Packages
          </h1>
          <p className="mt-1 text-xs text-slate-500 max-w-2xl">
            Curate cover photography, package tiers, and official GHS rates powering the public showcase, Moolre checkout, and AI Concierge.
          </p>
        </div>

        {canManage && (
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 rounded-lg bg-[#006D77] px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[#005861] transition-colors shrink-0"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            New Performance Service
          </button>
        )}
      </div>

      {/* Architectural Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-5 py-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Total Services
          </p>
          <p className="mt-1 text-2xl font-extrabold text-slate-900 tabular-nums">
            {stats.totalServices}
          </p>
        </div>
        <div className="px-5 py-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Published Live
          </p>
          <p className="mt-1 text-2xl font-extrabold text-[#006D77] tabular-nums">
            {stats.publishedCount}
          </p>
        </div>
        <div className="px-5 py-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            With Cover Photo
          </p>
          <p className="mt-1 text-2xl font-extrabold text-slate-900 tabular-nums">
            {stats.withCoverCount}
            <span className="ml-1 text-xs font-semibold text-slate-400">
              / {stats.totalServices}
            </span>
          </p>
        </div>
        <div className="px-5 py-4">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Active Tiers
          </p>
          <p className="mt-1 text-2xl font-extrabold text-slate-900 tabular-nums">
            {stats.activePackagesCount}
          </p>
        </div>
      </div>

      {/* Filter Tabs + Search Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Filter services by publication status"
          className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-200 bg-[#F1F8F7] p-1 w-fit"
        >
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'published', label: 'Published' },
              { id: 'draft', label: 'Draft' },
              { id: 'unpublished', label: 'Unpublished' },
            ] as const
          ).map((tab) => {
            const active = statusFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setStatusFilter(tab.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-white text-[#006D77] shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" aria-hidden="true" />
          <label htmlFor="admin-service-search" className="sr-only">
            Search services
          </label>
          <input
            id="admin-service-search"
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by title or category..."
            className="w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 py-2 text-xs text-slate-900 focus:border-[#006D77] focus:outline-none"
          />
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
          {error}
        </div>
      )}

      {successMsg && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-[#00B894]/35 bg-[#F1F8F7] px-4 py-3 text-xs font-medium text-[#006D77]"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#00B894]" aria-hidden="true" />
          <span>{successMsg}</span>
        </div>
      )}

      {loading ? (
        <div className="space-y-4">
          {[0, 1].map((idx) => (
            <div key={idx} className="h-56 rounded-xl border border-slate-200 bg-white animate-pulse" />
          ))}
        </div>
      ) : services.length === 0 ? (
        <EmptyState
          icon={Music}
          title="No performance services created yet"
          description="Create your first performance service, upload bespoke cover photography to Supabase Storage, and publish exact GHS rates."
          action={
            canManage ? (
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex items-center gap-2 rounded-lg bg-[#006D77] px-4 py-2 text-xs font-bold text-white hover:bg-[#005861]"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Create First Service
              </button>
            ) : undefined
          }
        />
      ) : filteredServices.length === 0 ? (
        <EmptyState
          icon={Search}
          title="No matching performance services"
          description="Try clearing your search filter or switching to All publication statuses."
          action={
            <button
              type="button"
              onClick={() => {
                setStatusFilter('all');
                setSearchQuery('');
              }}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Reset Filters
            </button>
          }
        />
      ) : (
        <div className="space-y-5">
          {filteredServices.map((srv) => {
            const packages = srv.packages || [];
            const inclusionsCount = Array.isArray(srv.inclusions) ? srv.inclusions.length : 0;
            const requirementsCount = Array.isArray(srv.requirements) ? srv.requirements.length : 0;

            return (
              <article
                key={srv.id}
                className="overflow-hidden rounded-xl border border-slate-200 bg-white transition-shadow hover:shadow-md"
              >
                <div className="grid grid-cols-1 lg:grid-cols-12">
                  {/* Cover Media Frame */}
                  <div className="group relative lg:col-span-4 aspect-[4/3] lg:aspect-auto lg:min-h-[240px] bg-[#F1F8F7] border-b lg:border-b-0 lg:border-r border-slate-200 overflow-hidden">
                    {srv.cover_image_url ? (
                      <>
                        <img
                          src={srv.cover_image_url}
                          alt={srv.name}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                        />
                        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/75 via-transparent to-transparent" />
                        <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 p-3.5 text-white">
                          <span className="text-[11px] font-medium text-white/90">
                            Cover Photo Active
                          </span>
                          {canManage && (
                            <button
                              type="button"
                              onClick={() => openEditModal(srv)}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-white/95 px-2.5 py-1.5 text-[11px] font-bold text-[#006D77] shadow hover:bg-white transition-colors"
                            >
                              <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                              Change Cover
                            </button>
                          )}
                        </div>
                      </>
                    ) : (
                      <div className="flex h-full min-h-[210px] flex-col items-center justify-center p-6 text-center">
                        <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-[#006D77]/20 bg-white text-[#006D77]">
                          <Camera className="h-5 w-5" aria-hidden="true" />
                        </div>
                        <p className="mt-3 text-xs font-bold text-slate-800">
                          No Cover Image Uploaded
                        </p>
                        <p className="mt-1 text-[11px] text-slate-500 max-w-[210px]">
                          Add high-resolution photography to showcase this package publicly.
                        </p>
                        {canManage && (
                          <button
                            type="button"
                            onClick={() => openEditModal(srv)}
                            className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-[#006D77] bg-white px-3 py-1.5 text-xs font-semibold text-[#006D77] hover:bg-[#006D77] hover:text-white transition-colors"
                          >
                            Upload Cover Photo
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Service Details & Packages */}
                  <div className="lg:col-span-8 p-6 flex flex-col justify-between gap-5">
                    <div className="space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                            <span className="font-semibold text-[#006D77]">{srv.category}</span>
                            {srv.duration_label && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{srv.duration_label}</span>
                              </>
                            )}
                            <span aria-hidden="true">·</span>
                            <StatusText status={srv.status} />
                          </div>
                          <h2 className="mt-1.5 text-lg font-extrabold text-slate-900">
                            {srv.name}
                          </h2>
                        </div>

                        {canManage && (
                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => openEditModal(srv)}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-[#006D77] hover:text-[#006D77] transition-colors"
                            >
                              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                              Edit & Media
                            </button>
                            <button
                              type="button"
                              onClick={() => setPkgServiceId(srv.id)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
                            >
                              <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                              + Package
                            </button>
                            <button
                              type="button"
                              onClick={() => void togglePublish(srv)}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-[#F1F8F7] px-3 py-1.5 text-xs font-semibold text-[#006D77] hover:bg-[#006D77] hover:text-white transition-colors"
                            >
                              <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                              {srv.status === 'published' ? 'Unpublish' : 'Publish'}
                            </button>
                          </div>
                        )}
                      </div>

                      <p className="text-sm leading-relaxed text-slate-600 line-clamp-2">
                        {srv.description}
                      </p>

                      {/* Clean Architectural Spec Summary */}
                      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-slate-100 pt-3 text-xs">
                        <div>
                          <span className="text-slate-400">Base Rate: </span>
                          <span className="font-extrabold text-[#006D77] tabular-nums">
                            {srv.base_price_pesewas
                              ? formatPesewasToGHS(srv.base_price_pesewas)
                              : 'Package-priced / Enquiry'}
                          </span>
                        </div>
                        <div className="text-slate-500 tabular-nums">
                          {inclusionsCount} inclusion{inclusionsCount === 1 ? '' : 's'}
                        </div>
                        <div className="text-slate-500 tabular-nums">
                          {requirementsCount} requirement{requirementsCount === 1 ? '' : 's'}
                        </div>
                        {srv.status === 'published' && (
                          <Link
                            to={`/services/${srv.slug}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 font-semibold text-[#006D77] hover:underline ml-auto"
                          >
                            <span>View Live</span>
                            <ExternalLink className="h-3 w-3" aria-hidden="true" />
                          </Link>
                        )}
                      </div>
                    </div>

                    {/* Packages Grid */}
                    {packages.length > 0 && (
                      <div className="border-t border-slate-100 pt-4 space-y-2">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                          Package Tiers ({packages.length})
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2.5">
                          {packages.map((pkg) => (
                            <div
                              key={pkg.id}
                              className={`flex flex-col justify-between rounded-lg border p-3 transition-colors ${
                                pkg.is_active
                                  ? 'border-slate-200 bg-[#F1F8F7]/55'
                                  : 'border-slate-200/80 bg-slate-50 opacity-65'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <p className="truncate text-xs font-bold text-slate-900">
                                    {pkg.name}
                                  </p>
                                  <p className="mt-0.5 text-[11px] text-slate-500">
                                    {pkg.duration_label || 'Custom duration'}
                                    {pkg.additional_charge_pesewas > 0
                                      ? ` · +${pkg.additional_charge_label || 'Extra'}`
                                      : ''}
                                  </p>
                                </div>
                                <span className="shrink-0 text-xs font-extrabold text-[#006D77] tabular-nums">
                                  {formatPesewasToGHS(
                                    pkg.price_pesewas + pkg.additional_charge_pesewas
                                  )}
                                </span>
                              </div>
                              {canManage && (
                                <div className="mt-2 flex items-center justify-between border-t border-slate-200/60 pt-2">
                                  <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                                    {pkg.is_active ? 'Active' : 'Paused'}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => void togglePackageActive(pkg)}
                                    className="text-[11px] font-semibold text-[#006D77] hover:underline"
                                  >
                                    {pkg.is_active ? 'Pause' : 'Activate'}
                                  </button>
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Split-View Service & Cover Media Studio Modal */}
      <Modal
        open={modalOpen}
        onClose={() => {
          if (!busy && !imageUploading) {
            setModalOpen(false);
            resetServiceForm();
          }
        }}
        title={editingService ? 'Edit Service & Cover Media' : 'Create Performance Service'}
        subtitle="Upload cover photography directly to Supabase Storage and configure live booking details."
        maxWidthClass="max-w-4xl"
      >
        <form onSubmit={handleSaveService} className="space-y-6">
          {error && (
            <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Studio Column: Cover Photography */}
            <div className="lg:col-span-5">
              <ServiceCoverStudio
                organizationId={organizationId || ''}
                serviceName={name}
                serviceCategory={category}
                priceLabel={previewPriceLabel}
                durationLabel={durationLabel}
                coverImageUrl={coverImageUrl}
                onChangeCoverUrl={setCoverImageUrl}
                onUploadingChange={setImageUploading}
              />
            </div>

            {/* Right Studio Column: Service Specification */}
            <div className="lg:col-span-7 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="srv-name" className="block text-xs font-semibold text-slate-700">
                    Service Name *
                  </label>
                  <input
                    id="srv-name"
                    type="text"
                    required
                    placeholder="e.g. Royal Wedding Borborbor"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-[#006D77] focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="srv-cat" className="block text-xs font-semibold text-slate-700">
                    Category *
                  </label>
                  <input
                    id="srv-cat"
                    type="text"
                    list="service-category-suggestions"
                    required
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-[#006D77] focus:outline-none"
                  />
                  <datalist id="service-category-suggestions">
                    {SUGGESTED_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label htmlFor="srv-price" className="block text-xs font-semibold text-slate-700">
                    Published Base Rate (GHS)
                  </label>
                  <input
                    id="srv-price"
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="e.g. 3500.00"
                    value={priceGHS}
                    onChange={(e) => setPriceGHS(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums text-slate-900 focus:border-[#006D77] focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="srv-dur" className="block text-xs font-semibold text-slate-700">
                    Performance Duration
                  </label>
                  <input
                    id="srv-dur"
                    type="text"
                    placeholder="e.g. 2 Hours"
                    value={durationLabel}
                    onChange={(e) => setDurationLabel(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-[#006D77] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="srv-desc" className="block text-xs font-semibold text-slate-700">
                  Public Description *
                </label>
                <textarea
                  id="srv-desc"
                  rows={3}
                  required
                  placeholder="Describe the cultural performance format, ensemble size, and experience..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-[#006D77] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="srv-inc" className="block text-xs font-semibold text-slate-700">
                    Inclusions (one per line)
                  </label>
                  <textarea
                    id="srv-inc"
                    rows={3}
                    placeholder={'Master drummers & horn\nTraditional Borborbor dancers'}
                    value={inclusionsText}
                    onChange={(e) => setInclusionsText(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-[#006D77] focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="srv-req" className="block text-xs font-semibold text-slate-700">
                    Venue Requirements (one per line)
                  </label>
                  <textarea
                    id="srv-req"
                    rows={3}
                    placeholder={'Open performance arena\nDedicated seating for drummers'}
                    value={requirementsText}
                    onChange={(e) => setRequirementsText(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-[#006D77] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="srv-restrict" className="block text-xs font-semibold text-slate-700">
                    Booking Notes / Restrictions
                  </label>
                  <input
                    id="srv-restrict"
                    type="text"
                    placeholder="e.g. Regional transport billed separately"
                    value={bookingRestrictions}
                    onChange={(e) => setBookingRestrictions(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-[#006D77] focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="srv-status" className="block text-xs font-semibold text-slate-700">
                    Publication Status
                  </label>
                  <select
                    id="srv-status"
                    value={status}
                    onChange={(e) =>
                      setStatus(e.target.value as 'draft' | 'published' | 'unpublished')
                    }
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#006D77] focus:outline-none"
                  >
                    <option value="published">Published (Live)</option>
                    <option value="draft">Draft</option>
                    <option value="unpublished">Unpublished</option>
                  </select>
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-4">
            <button
              type="button"
              disabled={busy || imageUploading}
              onClick={() => {
                setModalOpen(false);
                resetServiceForm();
              }}
              className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy || imageUploading}
              className="rounded-lg bg-[#006D77] px-5 py-2 text-xs font-bold text-white hover:bg-[#005861] disabled:opacity-50 transition-colors"
            >
              {imageUploading
                ? 'Uploading Cover...'
                : busy
                ? 'Saving...'
                : editingService
                ? 'Save Service & Cover'
                : 'Create Service'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Add Service Package Modal */}
      <Modal open={Boolean(pkgServiceId)} onClose={() => setPkgServiceId(null)} title="Add Service Package">
        <form onSubmit={handleAddPackage} className="space-y-4">
          <div>
            <label htmlFor="pkg-name" className="block text-xs font-semibold text-slate-700">
              Package Name *
            </label>
            <input
              id="pkg-name"
              type="text"
              required
              placeholder="e.g. Full Royal Ensemble (25 Performers)"
              value={pkgName}
              onChange={(e) => setPkgName(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="pkg-price" className="block text-xs font-semibold text-slate-700">
                Package Price (GHS) *
              </label>
              <input
                id="pkg-price"
                type="number"
                step="0.01"
                min="1"
                required
                value={pkgPriceGHS}
                onChange={(e) => setPkgPriceGHS(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="pkg-dur" className="block text-xs font-semibold text-slate-700">
                Duration
              </label>
              <input
                id="pkg-dur"
                type="text"
                value={pkgDuration}
                onChange={(e) => setPkgDuration(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="pkg-extra" className="block text-xs font-semibold text-slate-700">
                Additional Charge (GHS)
              </label>
              <input
                id="pkg-extra"
                type="number"
                step="0.01"
                min="0"
                value={pkgExtraGHS}
                onChange={(e) => setPkgExtraGHS(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="pkg-extra-lbl" className="block text-xs font-semibold text-slate-700">
                Additional Charge Label
              </label>
              <input
                id="pkg-extra-lbl"
                type="text"
                placeholder="e.g. Sound Logistics"
                value={pkgExtraLabel}
                onChange={(e) => setPkgExtraLabel(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div>
            <label htmlFor="pkg-desc" className="block text-xs font-semibold text-slate-700">
              Package Details
            </label>
            <textarea
              id="pkg-desc"
              rows={2}
              value={pkgDescription}
              onChange={(e) => setPkgDescription(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setPkgServiceId(null)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="rounded-lg bg-[#006D77] px-4 py-2 text-xs font-bold text-white"
            >
              {busy ? 'Saving...' : 'Save Package'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
