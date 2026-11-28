import React, { useCallback, useEffect, useState } from 'react';
import { Globe, Music, Plus } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { getSupabaseClient } from '../../lib/supabase';
import type { ServiceRecord } from '../../types/database';
import { formatPesewasToGHS, parseGHSToPesewas } from '../../utils/finance';
import { EmptyState } from '../ui/EmptyState';
import { Modal } from '../ui/Modal';
import { StatusText } from '../ui/StatusText';

export const ServicesManager: React.FC = () => {
  const { organizationId, hasPermission, userId } = useAuth();
  const [services, setServices] = useState<ServiceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [pkgServiceId, setPkgServiceId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Service form
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Ceremonial Performance');
  const [description, setDescription] = useState('');
  const [priceGHS, setPriceGHS] = useState('');
  const [durationLabel, setDurationLabel] = useState('');
  const [inclusionsText, setInclusionsText] = useState('');
  const [requirementsText, setRequirementsText] = useState('');
  const [status, setStatus] = useState<'draft' | 'published' | 'unpublished'>('published');

  // Package form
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
    const { data } = await supabase
      .from('services')
      .select('*, service_packages(*)')
      .eq('organization_id', organizationId)
      .order('created_at', { ascending: false });

    const mapped = (data || []).map((s) => ({
      ...s,
      packages: s.service_packages || [],
    })) as ServiceRecord[];
    setServices(mapped);
    setLoading(false);
  }, [organizationId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreateService = async (e: React.FormEvent) => {
    e.preventDefault();
    const supabase = getSupabaseClient();
    if (!supabase || !organizationId) return;
    setError(null);
    setBusy(true);

    try {
      const basePesewas = priceGHS.trim() ? parseGHSToPesewas(priceGHS) : null;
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
        base_price_pesewas: basePesewas,
        duration_label: durationLabel.trim() || null,
        inclusions: inclusionsText
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean),
        requirements: requirementsText
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean),
        status,
        created_by: userId,
      });

      if (insErr) throw new Error(insErr.message);

      setModalOpen(false);
      setName('');
      setDescription('');
      setPriceGHS('');
      setDurationLabel('');
      setInclusionsText('');
      setRequirementsText('');
      await load();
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
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add package.');
    } finally {
      setBusy(false);
    }
  };

  const togglePublish = async (srv: ServiceRecord) => {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    const nextStatus = srv.status === 'published' ? 'unpublished' : 'published';
    await supabase.from('services').update({ status: nextStatus }).eq('id', srv.id);
    await load();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Performance Services & Packages</h1>
          <p className="text-xs text-slate-500">
            Published services and exact GHS prices drive the public website, Moolre checkout, and AI Concierge live.
          </p>
        </div>

        {canManage && (
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-[#006D77] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#005861]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Create Performance Service
          </button>
        )}
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
          {error}
        </div>
      )}

      {loading ? (
        <div className="h-44 rounded-xl border border-slate-200 bg-white animate-pulse" />
      ) : services.length === 0 ? (
        <EmptyState
          icon={Music}
          title="No performance services created yet"
          description="Create your first performance service and publish its real GHS pricing so customers can book online."
        />
      ) : (
        <div className="space-y-4">
          {services.map((srv) => (
            <div key={srv.id} className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-3">
                    <h2 className="text-lg font-bold text-slate-900">{srv.name}</h2>
                    <StatusText status={srv.status} />
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    {srv.category}
                    {srv.duration_label ? ` · ${srv.duration_label}` : ''} · Base Rate:{' '}
                    <span className="font-bold text-[#006D77] tabular-nums">
                      {srv.base_price_pesewas ? formatPesewasToGHS(srv.base_price_pesewas) : 'Package-priced / Enquiry'}
                    </span>
                  </p>
                  <p className="mt-2 text-sm text-slate-600">{srv.description}</p>
                </div>

                {canManage && (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setPkgServiceId(srv.id)}
                      className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      + Package
                    </button>
                    <button
                      type="button"
                      onClick={() => togglePublish(srv)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#F1F8F7] px-3 py-1.5 text-xs font-semibold text-[#006D77] hover:bg-[#006D77] hover:text-white transition-colors"
                    >
                      <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                      {srv.status === 'published' ? 'Unpublish' : 'Publish'}
                    </button>
                  </div>
                )}
              </div>

              {srv.packages && srv.packages.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 border-t border-slate-100 pt-4">
                  {srv.packages.map((pkg) => (
                    <div key={pkg.id} className="rounded-lg border border-slate-200 bg-[#F1F8F7]/60 p-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900">{pkg.name}</span>
                        <span className="text-xs font-extrabold text-[#006D77] tabular-nums">
                          {formatPesewasToGHS(pkg.price_pesewas + pkg.additional_charge_pesewas)}
                        </span>
                      </div>
                      {pkg.duration_label && (
                        <p className="mt-1 text-[11px] text-slate-500">{pkg.duration_label}</p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Create Performance Service">
        <form onSubmit={handleCreateService} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="srv-name" className="block text-xs font-semibold text-slate-700">
                Service Name *
              </label>
              <input
                id="srv-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="srv-cat" className="block text-xs font-semibold text-slate-700">
                Category *
              </label>
              <input
                id="srv-cat"
                type="text"
                required
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="srv-price" className="block text-xs font-semibold text-slate-700">
                Published Base Price (GHS)
              </label>
              <input
                id="srv-price"
                type="number"
                step="0.01"
                min="0"
                placeholder="e.g. 3500.00"
                value={priceGHS}
                onChange={(e) => setPriceGHS(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="srv-dur" className="block text-xs font-semibold text-slate-700">
                Duration
              </label>
              <input
                id="srv-dur"
                type="text"
                placeholder="e.g. 2 Hours"
                value={durationLabel}
                onChange={(e) => setDurationLabel(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label htmlFor="srv-desc" className="block text-xs font-semibold text-slate-700">
              Description *
            </label>
            <textarea
              id="srv-desc"
              rows={3}
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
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
                value={inclusionsText}
                onChange={(e) => setInclusionsText(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label htmlFor="srv-req" className="block text-xs font-semibold text-slate-700">
                Requirements (one per line)
              </label>
              <textarea
                id="srv-req"
                rows={3}
                value={requirementsText}
                onChange={(e) => setRequirementsText(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
          </div>

          <div>
            <label htmlFor="srv-status" className="block text-xs font-semibold text-slate-700">
              Publication Status
            </label>
            <select
              id="srv-status"
              value={status}
              onChange={(e) => setStatus(e.target.value as 'draft' | 'published' | 'unpublished')}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
            >
              <option value="published">Published (Visible for Booking)</option>
              <option value="draft">Draft</option>
              <option value="unpublished">Unpublished</option>
            </select>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="rounded-lg bg-[#006D77] px-4 py-2 text-xs font-bold text-white"
            >
              {busy ? 'Saving...' : 'Save Service'}
            </button>
          </div>
        </form>
      </Modal>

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
