import React, { useMemo, useState } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import {
  Award,
  BarChart3,
  Building2,
  Calendar,
  CheckSquare,
  Clock,
  FileText,
  Image as ImageIcon,
  LayoutDashboard,
  Megaphone,
  Music,
  Settings,
  Shield,
  User,
  Users,
  Wallet,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useOrganization } from '../../contexts/OrganizationContext';
import { getSupabaseClient } from '../../lib/supabase';
import { PortalShell, type NavItem } from '../../components/ui/PortalShell';
import { DashboardOverview } from '../../components/portal/DashboardOverview';
import { AccountsMembersManager } from '../../components/portal/AccountsMembersManager';
import { DepartmentsManager } from '../../components/portal/DepartmentsManager';
import { ServicesManager } from '../../components/portal/ServicesManager';
import { GalleryManager } from '../../components/portal/GalleryManager';
import { FoundersManager } from '../../components/portal/FoundersManager';
import { BookingsManager } from '../../components/portal/BookingsManager';
import { EventsAttendanceManager } from '../../components/portal/EventsAttendanceManager';
import { FinanceManager } from '../../components/portal/FinanceManager';
import { ContentCommunicationManager } from '../../components/portal/ContentCommunicationManager';
import { SettingsSecurityManager } from '../../components/portal/SettingsSecurityManager';
import { ReportsAnalyticsView } from '../../components/portal/ReportsAnalyticsView';

const AdminOrganizationOverview: React.FC = () => {
  const { organization, settings } = useOrganization();
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900">Organization Profile</h1>
        <p className="text-xs text-slate-500">Official cultural identity and public profile details.</p>
      </div>
      <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
        <div className="flex items-center gap-4">
          <img
            src={organization.logo_url || '/assets/aistudio/logo_13648353.jpg'}
            alt={organization.name}
            className="h-16 w-16 rounded-xl object-cover border border-slate-200"
          />
          <div>
            <h2 className="text-xl font-extrabold text-[#006D77]">{organization.name}</h2>
            <p className="text-xs font-semibold text-[#00B894]">{organization.tagline || 'Amenuveve'}</p>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 border-t border-slate-100 text-sm">
          <div>
            <p className="text-xs font-bold text-slate-500">Mission</p>
            <p className="mt-1 text-slate-700 leading-relaxed">
              {settings?.mission || 'Not yet published in Organization Settings.'}
            </p>
          </div>
          <div>
            <p className="text-xs font-bold text-slate-500">Vision</p>
            <p className="mt-1 text-slate-700 leading-relaxed">
              {settings?.vision || 'Not yet published in Organization Settings.'}
            </p>
          </div>
          <div>
            <p className="text-xs font-bold text-slate-500">Official Phone</p>
            <p className="mt-1 text-slate-700 tabular-nums">{settings?.contact_phone || '—'}</p>
          </div>
          <div>
            <p className="text-xs font-bold text-slate-500">Official Email</p>
            <p className="mt-1 text-slate-700">{settings?.contact_email || '—'}</p>
          </div>
        </div>
      </div>
    </div>
  );
};

const AdminProfileView: React.FC = () => {
  const { profile, userId, executivePosition, roles, refreshProfile } = useAuth();
  const [phone, setPhone] = useState(profile?.phone || '');
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const supabase = getSupabaseClient();
    if (!supabase || !userId) return;
    setSaving(true);
    setMsg(null);
    const { error } = await supabase
      .from('profiles')
      .update({ phone: phone.trim() || null })
      .eq('id', userId);
    setSaving(false);
    if (error) {
      setMsg(error.message);
    } else {
      await refreshProfile();
      setMsg('Profile contact updated.');
    }
  };

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900">My Leadership Profile</h1>
        <p className="text-xs text-slate-500">Authenticated account information and assigned role.</p>
      </div>
      <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
        <div className="flex items-center gap-4">
          {profile?.avatar_url ? (
            <img
              src={profile.avatar_url}
              alt={profile.full_name}
              className="h-16 w-16 rounded-xl object-cover border border-slate-200"
            />
          ) : (
            <div className="flex h-16 w-16 items-center justify-center rounded-xl bg-[#F1F8F7] text-lg font-extrabold text-[#006D77]">
              {(profile?.full_name || 'A').slice(0, 2).toUpperCase()}
            </div>
          )}
          <div>
            <p className="text-lg font-bold text-slate-900">{profile?.full_name || 'Officer'}</p>
            <p className="text-xs text-[#006D77] font-semibold capitalize">
              {executivePosition?.title || roles.join(', ').replace(/_/g, ' ')}
            </p>
            <p className="text-xs text-slate-500">{profile?.email || 'No email'}</p>
          </div>
        </div>

        <form onSubmit={handleSave} className="space-y-4 pt-4 border-t border-slate-100">
          {msg && (
            <p className="rounded-lg bg-[#F1F8F7] px-3 py-2 text-xs font-semibold text-[#006D77]">
              {msg}
            </p>
          )}
          <div>
            <label htmlFor="admin-phone" className="block text-xs font-semibold text-slate-700">
              Contact Phone Number
            </label>
            <input
              id="admin-phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums"
            />
          </div>
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-[#006D77] px-4 py-2 text-xs font-bold text-white hover:bg-[#005861] disabled:opacity-60"
          >
            {saving ? 'Saving...' : 'Update Contact Phone'}
          </button>
        </form>
      </div>
    </div>
  );
};

export const AdminPortal: React.FC = () => {
  const { roles, hasPermission, executivePosition } = useAuth();
  const isDeptHeadOnly =
    !roles.includes('super_admin') && !roles.includes('executive') && roles.includes('department_head');

  const navItems = useMemo<NavItem[]>(() => {
    const items: NavItem[] = [
      { to: '/admin/dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { to: '/admin/organization', label: 'Organization', icon: Building2 },
      { to: '/admin/leadership', label: 'Leadership', icon: Shield },
      { to: '/admin/departments', label: 'Departments', icon: Building2 },
      { to: '/admin/members', label: isDeptHeadOnly ? 'Department Members' : 'Members', icon: Users },
      { to: '/admin/events', label: 'Events', icon: Calendar },
      { to: '/admin/rehearsals', label: 'Rehearsals', icon: Clock },
      { to: '/admin/attendance', label: 'Attendance', icon: CheckSquare },
    ];

    if (!isDeptHeadOnly || hasPermission('bookings.view')) {
      items.push({ to: '/admin/bookings', label: 'Bookings', icon: Calendar });
    }
    if (!isDeptHeadOnly || hasPermission('services.manage')) {
      items.push({ to: '/admin/services', label: 'Services', icon: Music });
    }
    if (hasPermission('finance.view') || roles.includes('super_admin')) {
      items.push({ to: '/admin/finance', label: 'Finance', icon: Wallet });
    }

    items.push(
      { to: '/admin/cultural-library', label: 'Gallery & Library', icon: ImageIcon },
      { to: '/admin/documents', label: 'Documents', icon: FileText },
      { to: '/admin/announcements', label: 'Announcements', icon: Megaphone },
      { to: '/admin/reports', label: 'Reports', icon: BarChart3 },
      { to: '/admin/profile', label: 'My Profile', icon: User }
    );

    if (hasPermission('settings.manage') || roles.includes('super_admin')) {
      items.push(
        { to: '/admin/founders', label: 'Founders', icon: Award },
        { to: '/admin/settings', label: 'Settings', icon: Settings }
      );
    }
    return items;
  }, [isDeptHeadOnly, hasPermission, roles]);

  return (
    <PortalShell
      portalTitle={isDeptHeadOnly ? 'Department Head Workspace' : 'Executive Portal'}
      portalSubtitle={executivePosition?.title || (isDeptHeadOnly ? 'Department Operations' : 'Leadership & Operations')}
      navItems={navItems}
    >
      <Routes>
        <Route index element={<Navigate to="/admin/dashboard" replace />} />
        <Route path="dashboard" element={<DashboardOverview portalMode="admin" />} />
        <Route path="organization" element={<AdminOrganizationOverview />} />
        <Route path="leadership" element={<AccountsMembersManager filterRole="executive" canCreate={false} />} />
        <Route path="departments" element={<DepartmentsManager />} />
        <Route path="members" element={<AccountsMembersManager filterRole="ordinary_member" canCreate={false} />} />
        <Route path="events" element={<EventsAttendanceManager mode="events" />} />
        <Route path="rehearsals" element={<EventsAttendanceManager mode="rehearsals" />} />
        <Route path="attendance" element={<EventsAttendanceManager mode="attendance" />} />
        <Route path="bookings" element={<BookingsManager />} />
        <Route path="services" element={<ServicesManager />} />
        <Route path="finance" element={<FinanceManager />} />
        <Route path="cultural-library" element={<GalleryManager />} />
        <Route path="documents" element={<ContentCommunicationManager mode="documents" />} />
        <Route path="announcements" element={<ContentCommunicationManager mode="announcements" />} />
        <Route path="reports" element={<ReportsAnalyticsView />} />
        <Route path="profile" element={<AdminProfileView />} />
        <Route path="founders" element={<FoundersManager />} />
        <Route path="settings" element={<SettingsSecurityManager mode="settings" />} />
        <Route path="*" element={<Navigate to="/admin/dashboard" replace />} />
      </Routes>
    </PortalShell>
  );
};
