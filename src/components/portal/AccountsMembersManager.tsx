import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Search, ShieldOff, UserCheck, Users } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { getSupabaseClient } from '../../lib/supabase';
import { apiRequest } from '../../lib/api';
import type { Department } from '../../types/database';
import { CameraCaptureField } from '../ui/CameraCaptureModal';
import { EmptyState } from '../ui/EmptyState';
import { Modal } from '../ui/Modal';
import { StatusText } from '../ui/StatusText';
import { ConfirmDialog } from '../ui/ConfirmDialog';

interface AccountRow {
  id: string;
  user_id: string;
  membership_code: string;
  membership_status: string;
  membership_date: string;
  primary_department_id: string | null;
  profiles: {
    id: string;
    full_name: string;
    email: string | null;
    phone: string | null;
    avatar_url: string | null;
    status: string;
  } | null;
  departments: { name: string } | null;
}

export const AccountsMembersManager: React.FC<{
  filterRole?: 'all' | 'executive' | 'ordinary_member';
  canCreate?: boolean;
}> = ({ filterRole = 'all', canCreate = true }) => {
  const { organizationId, userId, hasRole, headDepartmentIds, roles } = useAuth();
  const [rows, setRows] = useState<AccountRow[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const [createOpen, setCreateOpen] = useState(false);
  const [confirmToggle, setConfirmToggle] = useState<AccountRow | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Create form state
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [roleSlug, setRoleSlug] = useState<'ordinary_member' | 'department_head' | 'executive'>(
    filterRole === 'executive' ? 'executive' : 'ordinary_member'
  );
  const [executiveTitle, setExecutiveTitle] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [gender, setGender] = useState('');
  const [residentialAddress, setResidentialAddress] = useState('');
  const [emergencyName, setEmergencyName] = useState('');
  const [emergencyPhone, setEmergencyPhone] = useState('');
  const [avatarBase64, setAvatarBase64] = useState<string | null>(null);

  const isSuperAdmin = hasRole('super_admin');
  const isDeptHeadOnly =
    !isSuperAdmin && !roles.includes('executive') && roles.includes('department_head');

  const loadData = useCallback(
    async (silent = false) => {
      const supabase = getSupabaseClient();
      if (!supabase || !organizationId) {
        setLoading(false);
        return;
      }
      if (!silent) {
        setLoading(true);
      }
      let q = supabase
        .from('members')
        .select(
          'id, user_id, membership_code, membership_status, membership_date, primary_department_id, profiles(id, full_name, email, phone, avatar_url, status), departments(name)'
        )
        .eq('organization_id', organizationId)
        .order('created_at', { ascending: false });

      if (isDeptHeadOnly && headDepartmentIds.length > 0) {
        q = q.in('primary_department_id', headDepartmentIds);
      }

      const [membersRes, deptsRes] = await Promise.all([
        q,
        supabase.from('departments').select('*').eq('organization_id', organizationId).order('name'),
      ]);

      setRows((membersRes.data || []) as unknown as AccountRow[]);
      setDepartments((deptsRes.data || []) as Department[]);
      if (!silent) {
        setLoading(false);
      }
    },
    [organizationId, isDeptHeadOnly, headDepartmentIds]
  );

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase || !organizationId) return;

    const channel = supabase
      .channel(`accounts-members-realtime-${organizationId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'members', filter: `organization_id=eq.${organizationId}` },
        () => loadData(true)
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'profiles', filter: `organization_id=eq.${organizationId}` },
        () => loadData(true)
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [organizationId, loadData]);

  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await apiRequest('/api/admin/accounts', {
        method: 'POST',
        requireAuth: true,
        body: {
          fullName,
          phone,
          email: email || undefined,
          password,
          roleSlug,
          executiveTitle: roleSlug === 'executive' ? executiveTitle : undefined,
          departmentId: departmentId || undefined,
          dateOfBirth: dateOfBirth || undefined,
          gender: gender || undefined,
          residentialAddress: residentialAddress || undefined,
          emergencyContactName: emergencyName || undefined,
          emergencyContactPhone: emergencyPhone || undefined,
          avatarBase64,
        },
      });
      setCreateOpen(false);
      setFullName('');
      setPhone('');
      setEmail('');
      setPassword('');
      setExecutiveTitle('');
      setAvatarBase64(null);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create member account.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleStatus = async () => {
    if (!confirmToggle?.profiles) return;
    setBusy(true);
    const nextStatus = confirmToggle.profiles.status === 'active' ? 'suspended' : 'active';
    try {
      await apiRequest(`/api/admin/accounts/${confirmToggle.user_id}/status`, {
        method: 'PATCH',
        requireAuth: true,
        body: { status: nextStatus },
      });
      setConfirmToggle(null);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update status.');
    } finally {
      setBusy(false);
    }
  };

  const filtered = rows.filter((r) => {
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      (r.profiles?.full_name || '').toLowerCase().includes(q) ||
      r.membership_code.toLowerCase().includes(q) ||
      (r.profiles?.phone || '').toLowerCase().includes(q);
    const matchesStatus = statusFilter === 'all' || r.membership_status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">
            {filterRole === 'executive' ? 'Executive Leadership' : 'Members & Accounts'}
          </h1>
          <p className="text-xs text-slate-500">
            Internal accounts are provisioned exclusively by the Super Admin. Passwords are never stored or displayed in plain text.
          </p>
        </div>

        {isSuperAdmin && canCreate && (
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-[#006D77] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#005861] whitespace-nowrap"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add New Member / Account
          </button>
        )}
      </div>

      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" aria-hidden="true" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, ID, or phone..."
            aria-label="Search accounts"
            className="w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 py-2 text-sm focus:border-[#006D77] focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-1 bg-white border border-slate-200 p-1 rounded-lg w-fit">
          {['all', 'active', 'suspended', 'inactive'].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`rounded-md px-3 py-1 text-xs font-semibold capitalize transition-colors ${
                statusFilter === st ? 'bg-[#006D77] text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
          {error}
        </div>
      )}

      {loading ? (
        <div className="h-48 rounded-xl border border-slate-200 bg-white animate-pulse" />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No member records found"
          description="Use 'Add New Member / Account' as Super Admin to capture member photographs, assign departments, and generate unique membership IDs."
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-[#F1F8F7] text-xs font-bold text-slate-700">
              <tr>
                <th className="px-4 py-3">Member</th>
                <th className="px-4 py-3">Membership ID</th>
                <th className="px-4 py-3">Department</th>
                <th className="px-4 py-3">Contact</th>
                <th className="px-4 py-3">Status</th>
                {isSuperAdmin && <th className="px-4 py-3 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((row) => (
                <tr key={row.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      {row.profiles?.avatar_url ? (
                        <img
                          src={row.profiles.avatar_url}
                          alt={row.profiles.full_name}
                          className="h-9 w-9 rounded-lg object-cover border border-slate-200"
                        />
                      ) : (
                        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#F1F8F7] text-xs font-bold text-[#006D77]">
                          {(row.profiles?.full_name || 'M').slice(0, 2).toUpperCase()}
                        </div>
                      )}
                      <div>
                        <p className="font-semibold text-slate-900">{row.profiles?.full_name || 'Member'}</p>
                        <p className="text-xs text-slate-500">{row.profiles?.email || 'No email'}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs font-semibold text-[#006D77]">
                    {row.membership_code}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    {row.departments?.name || 'Unassigned'}
                  </td>
                  <td className="px-4 py-3 text-xs tabular-nums text-slate-600">
                    {row.profiles?.phone || '—'}
                  </td>
                  <td className="px-4 py-3">
                    <StatusText status={row.profiles?.status || row.membership_status} />
                  </td>
                  {isSuperAdmin && (
                    <td className="px-4 py-3 text-right">
                      {row.user_id !== userId ? (
                        <button
                          type="button"
                          onClick={() => setConfirmToggle(row)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          {row.profiles?.status === 'active' ? (
                            <>
                              <ShieldOff className="h-3.5 w-3.5 text-rose-600" aria-hidden="true" />
                              Suspend
                            </>
                          ) : (
                            <>
                              <UserCheck className="h-3.5 w-3.5 text-[#00B894]" aria-hidden="true" />
                              Activate
                            </>
                          )}
                        </button>
                      ) : (
                        <span className="text-xs font-semibold text-[#006D77]">Primary Admin</span>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Register New Member / Internal Account"
        subtitle="Capture portrait photo, assign role & department, and generate membership ID."
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleCreateAccount} className="space-y-4">
          <CameraCaptureField value={avatarBase64} onChange={setAvatarBase64} />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="m-name" className="block text-xs font-semibold text-slate-700">
                Full Name *
              </label>
              <input
                id="m-name"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label htmlFor="m-phone" className="block text-xs font-semibold text-slate-700">
                Phone Number *
              </label>
              <input
                id="m-phone"
                type="tel"
                required
                placeholder="024XXXXXXX"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums"
              />
            </div>

            <div>
              <label htmlFor="m-email" className="block text-xs font-semibold text-slate-700">
                Email Address (Optional for ordinary members)
              </label>
              <input
                id="m-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label htmlFor="m-pass" className="block text-xs font-semibold text-slate-700">
                Initial Account Password (min 8 chars) *
              </label>
              <input
                id="m-pass"
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label htmlFor="m-role" className="block text-xs font-semibold text-slate-700">
                System Role *
              </label>
              <select
                id="m-role"
                value={roleSlug}
                onChange={(e) =>
                  setRoleSlug(e.target.value as 'ordinary_member' | 'department_head' | 'executive')
                }
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
              >
                <option value="ordinary_member">Ordinary Member</option>
                <option value="department_head">Department Head</option>
                <option value="executive">Executive Officer</option>
              </select>
            </div>

            <div>
              <label htmlFor="m-dept" className="block text-xs font-semibold text-slate-700">
                Assigned Department
              </label>
              <select
                id="m-dept"
                value={departmentId}
                onChange={(e) => setDepartmentId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
              >
                <option value="">None / Organization-wide</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>

            {roleSlug === 'executive' && (
              <div className="sm:col-span-2">
                <label htmlFor="m-exec-title" className="block text-xs font-semibold text-slate-700">
                  Executive Position Title (e.g. Chairman, Secretary, Treasurer) *
                </label>
                <input
                  id="m-exec-title"
                  type="text"
                  required
                  value={executiveTitle}
                  onChange={(e) => setExecutiveTitle(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
            )}

            <div>
              <label htmlFor="m-dob" className="block text-xs font-semibold text-slate-700">
                Date of Birth
              </label>
              <input
                id="m-dob"
                type="date"
                value={dateOfBirth}
                onChange={(e) => setDateOfBirth(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label htmlFor="m-gender" className="block text-xs font-semibold text-slate-700">
                Gender
              </label>
              <select
                id="m-gender"
                value={gender}
                onChange={(e) => setGender(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
              >
                <option value="">Prefer not to specify</option>
                <option value="Female">Female</option>
                <option value="Male">Male</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="m-addr" className="block text-xs font-semibold text-slate-700">
                Residential Address
              </label>
              <input
                id="m-addr"
                type="text"
                value={residentialAddress}
                onChange={(e) => setResidentialAddress(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label htmlFor="m-em-name" className="block text-xs font-semibold text-slate-700">
                Emergency Contact Name
              </label>
              <input
                id="m-em-name"
                type="text"
                value={emergencyName}
                onChange={(e) => setEmergencyName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label htmlFor="m-em-phone" className="block text-xs font-semibold text-slate-700">
                Emergency Contact Phone
              </label>
              <input
                id="m-em-phone"
                type="tel"
                value={emergencyPhone}
                onChange={(e) => setEmergencyPhone(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-4 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="rounded-lg bg-[#006D77] px-5 py-2 text-xs font-bold text-white hover:bg-[#005861] disabled:opacity-60"
            >
              {busy ? 'Creating Account...' : 'Create Account & Generate ID'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(confirmToggle)}
        title={
          confirmToggle?.profiles?.status === 'active'
            ? 'Suspend Member Account?'
            : 'Activate Member Account?'
        }
        message={`This will change login and portal access for ${confirmToggle?.profiles?.full_name}.`}
        confirmLabel={confirmToggle?.profiles?.status === 'active' ? 'Suspend' : 'Activate'}
        destructive={confirmToggle?.profiles?.status === 'active'}
        loading={busy}
        onConfirm={handleToggleStatus}
        onCancel={() => setConfirmToggle(null)}
      />
    </div>
  );
};
