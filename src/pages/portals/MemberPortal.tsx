import React, { useCallback, useEffect, useState } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import {
  Bell,
  Building2,
  Calendar,
  CheckCircle2,
  CheckSquare,
  FileText,
  HelpCircle,
  IdCard,
  LayoutDashboard,
  Megaphone,
  User,
  Wallet,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useOrganization } from '../../contexts/OrganizationContext';
import { getSupabaseClient } from '../../lib/supabase';
import type { AnnouncementRecord, Department, EventRecord, NotificationRecord } from '../../types/database';
import { formatPesewasToGHS } from '../../utils/finance';
import { PortalShell, type NavItem } from '../../components/ui/PortalShell';
import { EmptyState } from '../../components/ui/EmptyState';
import { StatusText } from '../../components/ui/StatusText';
import { AnimatedCounter } from '../../components/ui/AnimatedCounter';

const NAV_ITEMS: NavItem[] = [
  { to: '/member/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/member/membership-card', label: 'Membership Card', icon: IdCard },
  { to: '/member/profile', label: 'My Profile', icon: User },
  { to: '/member/department', label: 'My Department', icon: Building2 },
  { to: '/member/activities', label: 'Activities & Rehearsals', icon: Calendar },
  { to: '/member/attendance', label: 'My Attendance', icon: CheckSquare },
  { to: '/member/dues', label: 'Dues & Contributions', icon: Wallet },
  { to: '/member/announcements', label: 'Announcements', icon: Megaphone },
  { to: '/member/notifications', label: 'Notifications', icon: Bell },
  { to: '/member/documents', label: 'Documents', icon: FileText },
  { to: '/member/support', label: 'Support', icon: HelpCircle },
];

const MemberDashboard: React.FC = () => {
  const { member, profile, organizationId } = useAuth();
  const [eventsCount, setEventsCount] = useState(0);
  const [attendanceCount, setAttendanceCount] = useState(0);
  const [duesPesewas, setDuesPesewas] = useState(0);
  const [announcements, setAnnouncements] = useState<AnnouncementRecord[]>([]);

  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase || !organizationId || !member) return;

    const load = async () => {
      const [evRes, attRes, duesRes, annRes] = await Promise.all([
        supabase
          .from('events')
          .select('id', { count: 'exact', head: true })
          .eq('organization_id', organizationId)
          .gte('event_date', new Date().toISOString().slice(0, 10)),
        supabase
          .from('attendance')
          .select('id', { count: 'exact', head: true })
          .eq('member_id', member.id)
          .in('status', ['present', 'late']),
        supabase
          .from('dues')
          .select('amount_pesewas')
          .eq('member_id', member.id),
        supabase
          .from('announcements')
          .select('*')
          .eq('organization_id', organizationId)
          .order('published_at', { ascending: false })
          .limit(3),
      ]);

      setEventsCount(evRes.count ?? 0);
      setAttendanceCount(attRes.count ?? 0);
      const totalDues = (duesRes.data || []).reduce((sum, r) => sum + Number(r.amount_pesewas || 0), 0);
      setDuesPesewas(totalDues);
      setAnnouncements((annRes.data || []) as AnnouncementRecord[]);
    };

    load();
  }, [organizationId, member]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900">
          Akwaaba, {profile?.full_name || 'Member'}
        </h1>
        <p className="text-xs text-slate-500">
          Membership ID: <span className="font-mono font-bold text-[#006D77]">{member?.membership_code || 'Pending'}</span>
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-semibold text-slate-500">Upcoming Schedule</p>
          <p className="mt-2 text-2xl font-extrabold text-[#006D77]">
            <AnimatedCounter value={eventsCount} />
          </p>
          <p className="mt-1 text-xs text-slate-500">Events & rehearsals ahead</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-semibold text-slate-500">Recorded Check-Ins</p>
          <p className="mt-2 text-2xl font-extrabold text-[#00B894]">
            <AnimatedCounter value={attendanceCount} />
          </p>
          <p className="mt-1 text-xs text-slate-500">Verified sessions attended</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-semibold text-slate-500">Recorded Dues Paid</p>
          <p className="mt-2 text-2xl font-extrabold text-slate-900 tabular-nums">
            {formatPesewasToGHS(duesPesewas)}
          </p>
          <p className="mt-1 text-xs text-slate-500">Official financial ledger</p>
        </div>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="text-base font-bold text-slate-900 mb-3">Latest Announcements</h2>
        {announcements.length === 0 ? (
          <EmptyState
            icon={Megaphone}
            title="No announcements yet"
            description="Official announcements from leadership will appear here when published."
          />
        ) : (
          <div className="divide-y divide-slate-100">
            {announcements.map((a) => (
              <div key={a.id} className="py-3">
                <p className="text-sm font-bold text-slate-900">{a.title}</p>
                <p className="mt-1 text-xs text-slate-600 leading-relaxed">{a.body}</p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

const MemberCardView: React.FC = () => {
  const { member, profile } = useAuth();
  const { organization } = useOrganization();
  const [deptName, setDeptName] = useState<string>('General Ensemble');

  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase || !member?.primary_department_id) return;
    supabase
      .from('departments')
      .select('name')
      .eq('id', member.primary_department_id)
      .maybeSingle()
      .then(({ data }) => {
        if (data?.name) setDeptName(data.name);
      });
  }, [member?.primary_department_id]);

  if (!member) {
    return (
      <EmptyState
        icon={IdCard}
        title="Membership card not provisioned"
        description="Contact the Super Admin to link your member record and membership code."
      />
    );
  }

  return (
    <div className="space-y-6 max-w-xl">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900">Digital Membership Card</h1>
        <p className="text-xs text-slate-500">
          Present this QR code to your Department Head or Executive Officer for instant attendance check-in.
        </p>
      </div>

      <div className="rounded-2xl overflow-hidden border border-[#006D77]/20 bg-white shadow-sm">
        <div className="bg-[#006D77] px-6 py-4 flex items-center justify-between text-white">
          <div className="flex items-center gap-3">
            <img
              src={organization.logo_url || '/assets/aistudio/logo_13648353.jpg'}
              alt={organization.name}
              className="h-10 w-10 rounded-lg bg-white object-cover"
            />
            <div>
              <p className="text-sm font-extrabold">{organization.name}</p>
              <p className="text-[11px] text-white/80">{organization.tagline || 'Amenuveve'}</p>
            </div>
          </div>
          <span className="text-xs font-bold uppercase tracking-wider text-[#00B894] bg-white px-2.5 py-1 rounded-md">
            {member.membership_status}
          </span>
        </div>

        <div className="p-6 flex flex-col sm:flex-row items-center gap-6">
          <div className="shrink-0">
            {profile?.avatar_url ? (
              <img
                src={profile.avatar_url}
                alt={profile.full_name}
                className="h-28 w-28 rounded-xl object-cover border-2 border-[#006D77]/20"
              />
            ) : (
              <div className="h-28 w-28 rounded-xl bg-[#F1F8F7] border border-slate-200 flex items-center justify-center text-2xl font-extrabold text-[#006D77]">
                {(profile?.full_name || 'M').slice(0, 2).toUpperCase()}
              </div>
            )}
          </div>

          <div className="flex-1 text-center sm:text-left space-y-1.5">
            <p className="text-lg font-extrabold text-slate-900">{profile?.full_name}</p>
            <p className="text-xs font-semibold text-[#006D77]">{deptName}</p>
            <p className="font-mono text-sm font-bold text-slate-800">{member.membership_code}</p>
            <p className="text-[11px] text-slate-500">
              Member since {new Date(member.membership_date).toLocaleDateString()}
            </p>
          </div>

          <div className="shrink-0 rounded-xl border border-slate-200 bg-[#F1F8F7] p-3">
            <QRCodeSVG value={member.qr_token || member.membership_code} size={96} fgColor="#006D77" />
          </div>
        </div>
      </div>
    </div>
  );
};

const MemberProfileView: React.FC = () => {
  const { member, profile, userId, refreshProfile } = useAuth();
  const [phone, setPhone] = useState(profile?.phone || '');
  const [address, setAddress] = useState(member?.residential_address || '');
  const [emName, setEmName] = useState(member?.emergency_contact_name || '');
  const [emPhone, setEmPhone] = useState(member?.emergency_contact_phone || '');
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const supabase = getSupabaseClient();
    if (!supabase || !userId || !member) return;
    setSaving(true);
    setMsg(null);
    await Promise.all([
      supabase.from('profiles').update({ phone: phone.trim() || null }).eq('id', userId),
      supabase
        .from('members')
        .update({
          residential_address: address.trim() || null,
          emergency_contact_name: emName.trim() || null,
          emergency_contact_phone: emPhone.trim() || null,
        })
        .eq('id', member.id),
    ]);
    await refreshProfile();
    setSaving(false);
    setMsg('Contact and emergency details saved.');
  };

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900">My Profile</h1>
        <p className="text-xs text-slate-500">
          Update your contact phone, residential address, and emergency contact details. Role and membership status are managed by Super Admin.
        </p>
      </div>

      <form onSubmit={handleSave} className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
        {msg && (
          <div className="flex items-center gap-2 rounded-lg bg-[#F1F8F7] px-3 py-2 text-xs font-semibold text-[#006D77]">
            <CheckCircle2 className="h-4 w-4 text-[#00B894]" aria-hidden="true" />
            {msg}
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-500">Full Name (Managed by Admin)</label>
            <input
              type="text"
              disabled
              value={profile?.full_name || ''}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-500"
            />
          </div>
          <div>
            <label htmlFor="mp-phone" className="block text-xs font-semibold text-slate-700">
              Phone Number
            </label>
            <input
              id="mp-phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums"
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="mp-addr" className="block text-xs font-semibold text-slate-700">
              Residential Address
            </label>
            <input
              id="mp-addr"
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label htmlFor="mp-em-name" className="block text-xs font-semibold text-slate-700">
              Emergency Contact Name
            </label>
            <input
              id="mp-em-name"
              type="text"
              value={emName}
              onChange={(e) => setEmName(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label htmlFor="mp-em-phone" className="block text-xs font-semibold text-slate-700">
              Emergency Contact Phone
            </label>
            <input
              id="mp-em-phone"
              type="tel"
              value={emPhone}
              onChange={(e) => setEmPhone(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums"
            />
          </div>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="rounded-lg bg-[#006D77] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#005861] disabled:opacity-60"
        >
          {saving ? 'Saving...' : 'Save Changes'}
        </button>
      </form>
    </div>
  );
};

const MemberDataList: React.FC<{
  view: 'department' | 'activities' | 'attendance' | 'dues' | 'announcements' | 'notifications' | 'documents' | 'support';
}> = ({ view }) => {
  const { member, organizationId, userId } = useAuth();
  const { settings } = useOrganization();
  const [loading, setLoading] = useState(true);
  const [department, setDepartment] = useState<Department | null>(null);
  const [events, setEvents] = useState<EventRecord[]>([]);
  const [attendance, setAttendance] = useState<Array<{ id: string; status: string; checked_in_at: string; events: { title: string; event_date: string } | null }>>([]);
  const [dues, setDues] = useState<Array<{ id: string; period_label: string; amount_pesewas: number; paid_at: string; payment_method: string }>>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementRecord[]>([]);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [documents, setDocuments] = useState<Array<{ id: string; title: string; category: string; file_url: string }>>([]);

  const load = useCallback(async () => {
    const supabase = getSupabaseClient();
    if (!supabase || !organizationId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    if (view === 'department' && member?.primary_department_id) {
      const { data } = await supabase
        .from('departments')
        .select('*')
        .eq('id', member.primary_department_id)
        .maybeSingle();
      setDepartment(data as Department | null);
    } else if (view === 'activities') {
      const { data } = await supabase
        .from('events')
        .select('*')
        .eq('organization_id', organizationId)
        .order('event_date', { ascending: true });
      setEvents((data || []) as EventRecord[]);
    } else if (view === 'attendance' && member) {
      const { data } = await supabase
        .from('attendance')
        .select('id, status, checked_in_at, events(title, event_date)')
        .eq('member_id', member.id)
        .order('checked_in_at', { ascending: false });
      setAttendance((data || []) as unknown as Array<{ id: string; status: string; checked_in_at: string; events: { title: string; event_date: string } | null }>);
    } else if (view === 'dues' && member) {
      const { data } = await supabase
        .from('dues')
        .select('id, period_label, amount_pesewas, paid_at, payment_method')
        .eq('member_id', member.id)
        .order('paid_at', { ascending: false });
      setDues((data || []) as Array<{ id: string; period_label: string; amount_pesewas: number; paid_at: string; payment_method: string }>);
    } else if (view === 'announcements') {
      const { data } = await supabase
        .from('announcements')
        .select('*')
        .eq('organization_id', organizationId)
        .order('published_at', { ascending: false });
      setAnnouncements((data || []) as AnnouncementRecord[]);
    } else if (view === 'notifications' && userId) {
      const { data } = await supabase
        .from('notifications')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false });
      setNotifications((data || []) as NotificationRecord[]);
    } else if (view === 'documents') {
      const { data } = await supabase
        .from('documents')
        .select('id, title, category, file_url')
        .eq('organization_id', organizationId)
        .in('access_level', ['members', 'public'])
        .order('created_at', { ascending: false });
      setDocuments((data || []) as Array<{ id: string; title: string; category: string; file_url: string }>);
    }
    setLoading(false);
  }, [view, organizationId, member, userId]);

  useEffect(() => {
    load();
  }, [load]);

  if (view === 'support') {
    return (
      <div className="space-y-6 max-w-2xl">
        <h1 className="text-2xl font-extrabold text-slate-900">Member Support & Welfare Desk</h1>
        <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-3 text-sm text-slate-700">
          <p>
            Need to update your assigned cultural department, replace a lost credential, or report an attendance discrepancy? Reach the Efadzinam Borborbor Band Secretariat directly:
          </p>
          <p className="font-semibold text-[#006D77]">
            Phone: {settings?.contact_phone || 'Not yet published in Settings'}
          </p>
          <p className="font-semibold text-[#006D77]">
            Email: {settings?.contact_email || 'Not yet published in Settings'}
          </p>
        </div>
      </div>
    );
  }

  if (loading) return <div className="h-44 rounded-xl border border-slate-200 bg-white animate-pulse" />;

  if (view === 'department') {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-extrabold text-slate-900">My Cultural Department</h1>
        {!department ? (
          <EmptyState
            icon={Building2}
            title="No department assigned yet"
            description="Once the Super Admin assigns you to drumming, dancing, vocals, or logistics, your unit details will appear here."
          />
        ) : (
          <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-2">
            <h2 className="text-lg font-bold text-[#006D77]">{department.name}</h2>
            <p className="text-sm text-slate-600">{department.description || 'Active cultural department.'}</p>
          </div>
        )}
      </div>
    );
  }

  if (view === 'activities') {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-extrabold text-slate-900">Activities & Rehearsals</h1>
        {events.length === 0 ? (
          <EmptyState icon={Calendar} title="No scheduled activities yet" description="Rehearsals and events will show here." />
        ) : (
          <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
            {events.map((ev) => (
              <div key={ev.id} className="p-4 flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-bold text-slate-900">{ev.title}</p>
                  <p className="text-xs text-slate-500">
                    {ev.event_date} · {ev.start_time} · {ev.location}
                  </p>
                </div>
                <StatusText status={ev.status} />
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (view === 'attendance') {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-extrabold text-slate-900">My Attendance History</h1>
        {attendance.length === 0 ? (
          <EmptyState icon={CheckSquare} title="No attendance records yet" description="Check-ins from rehearsals and performances will appear here." />
        ) : (
          <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
            {attendance.map((a) => (
              <div key={a.id} className="p-4 flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-bold text-slate-900">{a.events?.title || 'Event Check-in'}</p>
                  <p className="text-xs text-slate-500">{a.events?.event_date || a.checked_in_at.slice(0, 10)}</p>
                </div>
                <StatusText status={a.status} />
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (view === 'dues') {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-extrabold text-slate-900">Dues & Contributions</h1>
        {dues.length === 0 ? (
          <EmptyState icon={Wallet} title="No dues recorded yet" description="Dues payments recorded by Finance will appear here." />
        ) : (
          <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
            {dues.map((d) => (
              <div key={d.id} className="p-4 flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-bold text-slate-900">{d.period_label}</p>
                  <p className="text-xs text-slate-500">
                    {new Date(d.paid_at).toLocaleDateString()} · {d.payment_method}
                  </p>
                </div>
                <span className="text-sm font-extrabold text-[#006D77] tabular-nums">
                  {formatPesewasToGHS(d.amount_pesewas)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (view === 'announcements') {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-extrabold text-slate-900">Announcements</h1>
        {announcements.length === 0 ? (
          <EmptyState icon={Megaphone} title="No announcements yet" description="Updates from executives will appear here." />
        ) : (
          <div className="space-y-3">
            {announcements.map((a) => (
              <div key={a.id} className="rounded-xl border border-slate-200 bg-white p-5">
                <p className="text-sm font-bold text-slate-900">{a.title}</p>
                <p className="mt-1 text-xs text-slate-600 leading-relaxed">{a.body}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (view === 'notifications') {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-extrabold text-slate-900">Notifications</h1>
        {notifications.length === 0 ? (
          <EmptyState icon={Bell} title="No notifications yet" description="Personal alerts and schedule updates appear here." />
        ) : (
          <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
            {notifications.map((n) => (
              <div key={n.id} className="p-4">
                <p className="text-sm font-bold text-slate-900">{n.title}</p>
                <p className="mt-1 text-xs text-slate-600">{n.message}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-extrabold text-slate-900">Member Documents</h1>
      {documents.length === 0 ? (
        <EmptyState icon={FileText} title="No shared documents yet" description="Constitutions, guidelines, and member circulars will appear here." />
      ) : (
        <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
          {documents.map((doc) => (
            <div key={doc.id} className="p-4 flex items-center justify-between gap-4">
              <div>
                <p className="text-sm font-bold text-slate-900">{doc.title}</p>
                <p className="text-xs text-slate-500">{doc.category}</p>
              </div>
              <a
                href={doc.file_url}
                target="_blank"
                rel="noreferrer"
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-bold text-[#006D77] hover:bg-[#F1F8F7]"
              >
                Download
              </a>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export const MemberPortal: React.FC = () => {
  return (
    <PortalShell
      portalTitle="Member Portal"
      portalSubtitle="Efadzinam Borborbor Band"
      navItems={NAV_ITEMS}
    >
      <Routes>
        <Route index element={<Navigate to="/member/dashboard" replace />} />
        <Route path="dashboard" element={<MemberDashboard />} />
        <Route path="membership-card" element={<MemberCardView />} />
        <Route path="profile" element={<MemberProfileView />} />
        <Route path="department" element={<MemberDataList view="department" />} />
        <Route path="activities" element={<MemberDataList view="activities" />} />
        <Route path="attendance" element={<MemberDataList view="attendance" />} />
        <Route path="dues" element={<MemberDataList view="dues" />} />
        <Route path="announcements" element={<MemberDataList view="announcements" />} />
        <Route path="notifications" element={<MemberDataList view="notifications" />} />
        <Route path="documents" element={<MemberDataList view="documents" />} />
        <Route path="support" element={<MemberDataList view="support" />} />
        <Route path="*" element={<Navigate to="/member/dashboard" replace />} />
      </Routes>
    </PortalShell>
  );
};
