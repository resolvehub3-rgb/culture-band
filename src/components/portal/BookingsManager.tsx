import React, { useCallback, useEffect, useState } from 'react';
import { Calendar, CheckCircle2, XCircle } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { getSupabaseClient } from '../../lib/supabase';
import { apiRequest } from '../../lib/api';
import type { BookingRecord } from '../../types/database';
import { formatPesewasToGHS } from '../../utils/finance';
import { EmptyState } from '../ui/EmptyState';
import { Modal } from '../ui/Modal';
import { StatusText } from '../ui/StatusText';

export const BookingsManager: React.FC = () => {
  const { organizationId, hasPermission } = useAuth();
  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('Pending Admin Review');
  const [decisionTarget, setDecisionTarget] = useState<{
    booking: BookingRecord;
    mode: 'approve' | 'reject';
  } | null>(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const canApprove = hasPermission('bookings.approve');

  const load = useCallback(async () => {
    const supabase = getSupabaseClient();
    if (!supabase || !organizationId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const { data } = await supabase
      .from('bookings')
      .select('*')
      .eq('organization_id', organizationId)
      .order('submitted_at', { ascending: false });
    setBookings((data || []) as BookingRecord[]);
    setLoading(false);
  }, [organizationId]);

  useEffect(() => {
    load();
    const supabase = getSupabaseClient();
    if (!supabase || !organizationId) return;

    const channel = supabase
      .channel('bookings-admin-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'bookings' }, () => {
        load();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [load, organizationId]);

  const handleDecision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!decisionTarget) return;
    setBusy(true);
    setError(null);
    try {
      await apiRequest(`/api/admin/bookings/${decisionTarget.booking.id}/decision`, {
        method: 'POST',
        requireAuth: true,
        body: {
          decision: decisionTarget.mode,
          note: note.trim(),
        },
      });
      setDecisionTarget(null);
      setNote('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to process booking decision.');
    } finally {
      setBusy(false);
    }
  };

  const handleMarkStatus = async (bookingId: string, decision: 'in_progress' | 'complete') => {
    setError(null);
    try {
      await apiRequest(`/api/admin/bookings/${bookingId}/decision`, {
        method: 'POST',
        requireAuth: true,
        body: { decision },
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update booking stage.');
    }
  };

  const tabs = [
    'Pending Admin Review',
    'Confirmed',
    'Awaiting Payment',
    'Rejected',
    'Completed',
    'All',
  ];

  const filtered = bookings.filter((b) => tab === 'All' || b.booking_status === tab);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-slate-900">Performance Bookings</h1>
        <p className="text-xs text-slate-500">
          Only verified Moolre-paid bookings enter the administrative review queue. Approving sends SasuSync SMS and schedules the organizational event.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-slate-200 bg-white p-1 w-fit">
        {tabs.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
              tab === t ? 'bg-[#006D77] text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
          {error}
        </div>
      )}

      {loading ? (
        <div className="h-44 rounded-xl border border-slate-200 bg-white animate-pulse" />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Calendar}
          title={`No bookings in "${tab}"`}
          description="Verified customer performance bookings will appear here in real time."
        />
      ) : (
        <div className="space-y-3">
          {filtered.map((bk) => (
            <div
              key={bk.id}
              className="rounded-xl border border-slate-200 bg-white p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="font-mono text-xs font-bold text-[#006D77]">
                    {bk.booking_reference}
                  </span>
                  <StatusText status={bk.payment_status} />
                  <StatusText status={bk.booking_status} />
                </div>
                <h2 className="text-base font-bold text-slate-900">
                  {bk.service_name_snapshot}
                  {bk.package_name_snapshot ? ` (${bk.package_name_snapshot})` : ''}
                </h2>
                <p className="text-xs text-slate-600">
                  Client: <strong>{bk.customer_name}</strong> ({bk.customer_phone}) · Event:{' '}
                  <span className="tabular-nums">
                    {bk.event_date} {bk.event_time}
                  </span>{' '}
                  · {bk.venue}, {bk.town_city}
                </p>
                {bk.rejection_reason && (
                  <p className="text-xs text-rose-700">Rejection reason: {bk.rejection_reason}</p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <div className="text-right mr-2">
                  <p className="text-[11px] text-slate-500">Total Amount</p>
                  <p className="text-base font-extrabold text-[#006D77] tabular-nums">
                    {formatPesewasToGHS(bk.total_amount_pesewas)}
                  </p>
                </div>

                {canApprove && bk.booking_status === 'Pending Admin Review' && bk.payment_status === 'Paid' && (
                  <>
                    <button
                      type="button"
                      onClick={() => setDecisionTarget({ booking: bk, mode: 'approve' })}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#00B894] px-3 py-2 text-xs font-bold text-white hover:bg-[#009c7d]"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => setDecisionTarget({ booking: bk, mode: 'reject' })}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-3 py-2 text-xs font-bold text-rose-700 hover:bg-rose-50"
                    >
                      <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      Reject
                    </button>
                  </>
                )}

                {canApprove && bk.booking_status === 'Confirmed' && (
                  <button
                    type="button"
                    onClick={() => handleMarkStatus(bk.id, 'complete')}
                    className="rounded-lg bg-[#006D77] px-3 py-2 text-xs font-bold text-white hover:bg-[#005861]"
                  >
                    Mark Completed
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={Boolean(decisionTarget)}
        onClose={() => setDecisionTarget(null)}
        title={
          decisionTarget?.mode === 'approve'
            ? `Approve Booking ${decisionTarget.booking.booking_reference}`
            : `Reject Booking ${decisionTarget?.booking.booking_reference}`
        }
      >
        <form onSubmit={handleDecision} className="space-y-4">
          <p className="text-xs text-slate-600 leading-relaxed">
            {decisionTarget?.mode === 'approve'
              ? 'Approving confirms the booking, schedules the performance on the organization calendar, and dispatches a SasuSync confirmation SMS to the customer.'
              : 'Rejecting records the reason, sends a SasuSync notification SMS, and queues a Refund Pending record for the verified payment.'}
          </p>
          <div>
            <label htmlFor="bk-dec-note" className="block text-xs font-semibold text-slate-700">
              {decisionTarget?.mode === 'reject' ? 'Rejection Reason *' : 'Internal Notes (Optional)'}
            </label>
            <textarea
              id="bk-dec-note"
              rows={3}
              required={decisionTarget?.mode === 'reject'}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setDecisionTarget(null)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className={`rounded-lg px-4 py-2 text-xs font-bold text-white ${
                decisionTarget?.mode === 'reject' ? 'bg-rose-600' : 'bg-[#006D77]'
              }`}
            >
              {busy ? 'Processing...' : decisionTarget?.mode === 'approve' ? 'Confirm & Notify' : 'Reject & Queue Refund'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
