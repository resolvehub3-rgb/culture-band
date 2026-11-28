import React, { useCallback, useEffect, useState } from 'react';
import { Calendar, Check, Plus, QrCode } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { getSupabaseClient } from '../../lib/supabase';
import { apiRequest } from '../../lib/api';
import type { Department, EventRecord } from '../../types/database';
import { EmptyState } from '../ui/EmptyState';
import { Modal } from '../ui/Modal';
import { StatusText } from '../ui/StatusText';

interface MemberOption {
  id: string;
  membership_code: string;
  profiles: { full_name: string } | null;
}

export const EventsAttendanceManager: React.FC<{
  mode: 'events' | 'rehearsals' | 'attendance';
}> = ({ mode }) => {
  const { organizationId, userId, hasPermission, headDepartmentIds, roles } = useAuth();
  const [events, setEvents] = useState<EventRecord[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [members, setMembers] = useState<MemberOption[]>([]);
  const [selectedEventId, setSelectedEventId] = useState<string>('');
  const [attendanceRows, setAttendanceRows] = useState<
    Array<{ id: string; member_id: string; status: string; check_in_method: string; checked_in_at: string }>
  >([]);
  const [qrInput, setQrInput] = useState('');
  const [qrFeedback, setQrFeedback] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);

  // Event form
  const [title, setTitle] = useState('');
  const [eventType, setEventType] = useState<EventRecord['event_type']>(
    mode === 'rehearsals' ? 'rehearsal' : 'event'
  );
  const [eventDate, setEventDate] = useState('');
  const [startTime, setStartTime] = useState('16:00');
  const [endTime, setEndTime] = useState('18:30');
  const [location, setLocation] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [isPublic, setIsPublic] = useState(false);
  const [description, setDescription] = useState('');

  const isDeptHeadOnly =
    !roles.includes('super_admin') && !roles.includes('executive') && roles.includes('department_head');
  const canManageEvents = hasPermission('events.manage') || roles.includes('department_head');
  const canManageAttendance = hasPermission('attendance.manage') || roles.includes('department_head');

  const load = useCallback(async () => {
    const supabase = getSupabaseClient();
    if (!supabase || !organizationId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    let evQuery = supabase
      .from('events')
      .select('*')
      .eq('organization_id', organizationId)
      .order('event_date', { ascending: false });

    if (mode === 'rehearsals') {
      evQuery = evQuery.eq('event_type', 'rehearsal');
    }
    if (isDeptHeadOnly && headDepartmentIds.length > 0) {
      evQuery = evQuery.in('department_id', headDepartmentIds);
    }

    const [evRes, deptRes, memRes] = await Promise.all([
      evQuery,
      supabase.from('departments').select('*').eq('organization_id', organizationId).order('name'),
      supabase
        .from('members')
        .select('id, membership_code, profiles(full_name)')
        .eq('organization_id', organizationId)
        .eq('membership_status', 'active'),
    ]);

    const evList = (evRes.data || []) as EventRecord[];
    setEvents(evList);
    if (!selectedEventId && evList[0]?.id) {
      setSelectedEventId(evList[0].id);
    }
    setDepartments((deptRes.data || []) as Department[]);
    setMembers((memRes.data || []) as unknown as MemberOption[]);
    setLoading(false);
  }, [organizationId, mode, isDeptHeadOnly, headDepartmentIds, selectedEventId]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase || !selectedEventId) return;
    supabase
      .from('attendance')
      .select('id, member_id, status, check_in_method, checked_in_at')
      .eq('event_id', selectedEventId)
      .then(({ data }) => {
        setAttendanceRows(data || []);
      });
  }, [selectedEventId]);

  const handleCreateEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    const supabase = getSupabaseClient();
    if (!supabase || !organizationId) return;

    const { data: created } = await supabase
      .from('events')
      .insert({
        organization_id: organizationId,
        title: title.trim(),
        description: description.trim() || null,
        event_type: eventType,
        event_date: eventDate,
        start_time: startTime,
        end_time: endTime || null,
        location: location.trim(),
        department_id: departmentId || null,
        organizer_id: userId,
        is_public: isPublic,
        created_by: userId,
      })
      .select()
      .single();

    if (created && eventType === 'rehearsal') {
      await supabase.from('rehearsals').insert({
        organization_id: organizationId,
        event_id: created.id,
        department_id: departmentId || null,
        focus_pieces: description.trim() || null,
        instructor_id: userId,
      });
    }

    setModalOpen(false);
    setTitle('');
    setLocation('');
    setDescription('');
    await load();
  };

  const markManualAttendance = async (memberId: string, status: 'present' | 'late' | 'absent' | 'excused') => {
    const supabase = getSupabaseClient();
    if (!supabase || !organizationId || !selectedEventId) return;

    await supabase.from('attendance').upsert(
      {
        organization_id: organizationId,
        event_id: selectedEventId,
        member_id: memberId,
        status,
        check_in_method: 'manual',
        checked_in_at: new Date().toISOString(),
        recorded_by: userId,
      },
      { onConflict: 'event_id,member_id' }
    );

    const { data } = await supabase
      .from('attendance')
      .select('id, member_id, status, check_in_method, checked_in_at')
      .eq('event_id', selectedEventId);
    setAttendanceRows(data || []);
  };

  const handleQrCheckin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEventId || !qrInput.trim()) return;
    setQrFeedback(null);
    try {
      const res = await apiRequest<{ memberName: string; membershipCode: string }>(
        '/api/admin/attendance/qr-checkin',
        {
          method: 'POST',
          requireAuth: true,
          body: { eventId: selectedEventId, qrToken: qrInput.trim() },
        }
      );
      setQrFeedback(`Checked in: ${res.memberName} (${res.membershipCode})`);
      setQrInput('');
      const supabase = getSupabaseClient();
      if (supabase) {
        const { data } = await supabase
          .from('attendance')
          .select('id, member_id, status, check_in_method, checked_in_at')
          .eq('event_id', selectedEventId);
        setAttendanceRows(data || []);
      }
    } catch (err) {
      setQrFeedback(err instanceof Error ? err.message : 'QR check-in failed.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">
            {mode === 'rehearsals'
              ? 'Rehearsal Schedule'
              : mode === 'attendance'
              ? 'Attendance & QR Check-In'
              : 'Events & Activities'}
          </h1>
          <p className="text-xs text-slate-500">
            Manage organizational schedules and verify member attendance via manual roll or QR token.
          </p>
        </div>

        {mode !== 'attendance' && canManageEvents && (
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-[#006D77] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#005861]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            {mode === 'rehearsals' ? 'Schedule Rehearsal' : 'Schedule Event'}
          </button>
        )}
      </div>

      {mode === 'attendance' ? (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-2">
              <label htmlFor="att-ev" className="block text-xs font-bold text-slate-700">
                Select Event / Rehearsal
              </label>
              <select
                id="att-ev"
                value={selectedEventId}
                onChange={(e) => setSelectedEventId(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
              >
                <option value="">Choose scheduled event...</option>
                {events.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.event_date} — {ev.title}
                  </option>
                ))}
              </select>
            </div>

            {canManageAttendance && (
              <form
                onSubmit={handleQrCheckin}
                className="rounded-xl border border-slate-200 bg-white p-5 space-y-2"
              >
                <label htmlFor="qr-token" className="block text-xs font-bold text-slate-700">
                  Member QR Token Check-In
                </label>
                <div className="flex gap-2">
                  <input
                    id="qr-token"
                    type="text"
                    placeholder="Paste or scan member QR token..."
                    value={qrInput}
                    onChange={(e) => setQrInput(e.target.value)}
                    className="flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#00B894] px-4 py-2 text-xs font-bold text-white"
                  >
                    <QrCode className="h-4 w-4" aria-hidden="true" />
                    Check In
                  </button>
                </div>
                {qrFeedback && <p className="text-xs font-semibold text-[#006D77]">{qrFeedback}</p>}
              </form>
            )}
          </div>

          {!selectedEventId || members.length === 0 ? (
            <EmptyState
              icon={Check}
              title="No event or active members selected"
              description="Schedule an event and register members to track manual or QR attendance."
            />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-[#F1F8F7] text-xs font-bold text-slate-700">
                  <tr>
                    <th className="px-4 py-3">Member</th>
                    <th className="px-4 py-3">ID</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Method</th>
                    {canManageAttendance && <th className="px-4 py-3 text-right">Mark Roll</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {members.map((m) => {
                    const rec = attendanceRows.find((a) => a.member_id === m.id);
                    return (
                      <tr key={m.id}>
                        <td className="px-4 py-3 font-semibold text-slate-900">
                          {m.profiles?.full_name || 'Member'}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-[#006D77]">
                          {m.membership_code}
                        </td>
                        <td className="px-4 py-3">
                          {rec ? <StatusText status={rec.status} /> : <span className="text-xs text-slate-400">Unmarked</span>}
                        </td>
                        <td className="px-4 py-3 text-xs uppercase text-slate-500">
                          {rec?.check_in_method || '—'}
                        </td>
                        {canManageAttendance && (
                          <td className="px-4 py-3 text-right space-x-1">
                            {(['present', 'late', 'excused', 'absent'] as const).map((st) => (
                              <button
                                key={st}
                                type="button"
                                onClick={() => markManualAttendance(m.id, st)}
                                className={`rounded px-2 py-1 text-[11px] font-semibold capitalize border ${
                                  rec?.status === st
                                    ? 'bg-[#006D77] text-white border-[#006D77]'
                                    : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                                }`}
                              >
                                {st}
                              </button>
                            ))}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : loading ? (
        <div className="h-44 rounded-xl border border-slate-200 bg-white animate-pulse" />
      ) : events.length === 0 ? (
        <EmptyState
          icon={Calendar}
          title={mode === 'rehearsals' ? 'No rehearsals scheduled' : 'No events scheduled'}
          description="Create your first event or rehearsal to begin coordinating attendance and band logistics."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {events.map((ev) => (
            <div key={ev.id} className="rounded-xl border border-slate-200 bg-white p-5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#006D77] tabular-nums">
                  {ev.event_date} · {ev.start_time.slice(0, 5)}
                </span>
                <StatusText status={ev.status} />
              </div>
              <h2 className="text-base font-bold text-slate-900">{ev.title}</h2>
              <p className="text-xs text-slate-500 capitalize">
                {ev.event_type.replace('_', ' ')} · {ev.location}
              </p>
              {ev.description && <p className="text-xs text-slate-600">{ev.description}</p>}
            </div>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={mode === 'rehearsals' ? 'Schedule Rehearsal' : 'Schedule Organization Event'}
      >
        <form onSubmit={handleCreateEvent} className="space-y-4">
          <div>
            <label htmlFor="ev-title" className="block text-xs font-semibold text-slate-700">
              Title *
            </label>
            <input
              id="ev-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="ev-type" className="block text-xs font-semibold text-slate-700">
                Type *
              </label>
              <select
                id="ev-type"
                value={eventType}
                onChange={(e) => setEventType(e.target.value as EventRecord['event_type'])}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
              >
                <option value="rehearsal">Rehearsal</option>
                <option value="event">Organization Event</option>
                <option value="meeting">Meeting</option>
                <option value="performance">Cultural Performance</option>
                <option value="training">Training Session</option>
                <option value="department_activity">Department Activity</option>
              </select>
            </div>
            <div>
              <label htmlFor="ev-dept" className="block text-xs font-semibold text-slate-700">
                Department (Optional)
              </label>
              <select
                id="ev-dept"
                value={departmentId}
                onChange={(e) => setDepartmentId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
              >
                <option value="">All Organization</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="ev-date" className="block text-xs font-semibold text-slate-700">
                Date *
              </label>
              <input
                id="ev-date"
                type="date"
                required
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="ev-start" className="block text-xs font-semibold text-slate-700">
                Start Time *
              </label>
              <input
                id="ev-start"
                type="time"
                required
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label htmlFor="ev-loc" className="block text-xs font-semibold text-slate-700">
              Location *
            </label>
            <input
              id="ev-loc"
              type="text"
              required
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label htmlFor="ev-desc" className="block text-xs font-semibold text-slate-700">
              Notes / Focus Pieces
            </label>
            <textarea
              id="ev-desc"
              rows={2}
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
            Publish on public events calendar
          </label>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[#006D77] px-4 py-2 text-xs font-bold text-white"
            >
              Save Schedule
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
