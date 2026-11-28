import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Users } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { getSupabaseClient } from '../../lib/supabase';
import type { Department } from '../../types/database';
import { EmptyState } from '../ui/EmptyState';
import { Modal } from '../ui/Modal';
import { StatusText } from '../ui/StatusText';

export const DepartmentsManager: React.FC = () => {
  const { organizationId, hasRole } = useAuth();
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [isPublic, setIsPublic] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const isSuperAdmin = hasRole('super_admin');

  const load = useCallback(async () => {
    const supabase = getSupabaseClient();
    if (!supabase || !organizationId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const { data } = await supabase
      .from('departments')
      .select('*')
      .eq('organization_id', organizationId)
      .order('name');
    setDepartments((data || []) as Department[]);
    setLoading(false);
  }, [organizationId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const supabase = getSupabaseClient();
    if (!supabase || !organizationId) return;
    setBusy(true);
    setError(null);
    const slug = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');

    const { error: insertErr } = await supabase.from('departments').insert({
      organization_id: organizationId,
      name: name.trim(),
      slug,
      description: description.trim() || null,
      is_public: isPublic,
      status: 'active',
    });

    setBusy(false);
    if (insertErr) {
      setError(insertErr.message);
      return;
    }
    setModalOpen(false);
    setName('');
    setDescription('');
    await load();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Departments</h1>
          <p className="text-xs text-slate-500">
            Organize ensemble units such as Drumming, Dance, Choral, Protocol, and Welfare.
          </p>
        </div>
        {isSuperAdmin && (
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-[#006D77] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#005861]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Create Department
          </button>
        )}
      </div>

      {loading ? (
        <div className="h-40 rounded-xl border border-slate-200 bg-white animate-pulse" />
      ) : departments.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No departments configured yet"
          description="Create departments to assign members, designate Department Heads, and schedule rehearsals."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {departments.map((dept) => (
            <div key={dept.id} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <h2 className="text-base font-bold text-slate-900">{dept.name}</h2>
                <StatusText status={dept.status} />
              </div>
              <p className="text-xs leading-relaxed text-slate-600">
                {dept.description || 'No description added yet.'}
              </p>
              <p className="text-[11px] font-medium text-slate-500">
                Visibility: {dept.is_public ? 'Published on website' : 'Internal only'}
              </p>
            </div>
          ))}
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Create Department">
        <form onSubmit={handleCreate} className="space-y-4">
          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {error}
            </div>
          )}
          <div>
            <label htmlFor="dept-name" className="block text-xs font-semibold text-slate-700">
              Department Name *
            </label>
            <input
              id="dept-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label htmlFor="dept-desc" className="block text-xs font-semibold text-slate-700">
              Description
            </label>
            <textarea
              id="dept-desc"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={isPublic}
              onChange={(e) => setIsPublic(e.target.checked)}
              className="rounded border-slate-300 text-[#006D77]"
            />
            Publish department on public website
          </label>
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
              {busy ? 'Saving...' : 'Create Department'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
