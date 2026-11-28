import React, { useCallback, useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3, Download, FileSpreadsheet } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { getSupabaseClient } from '../../lib/supabase';
import { formatPesewasToGHS, summarizeFinancialTransactions, type FinancialSummary } from '../../utils/finance';
import { EmptyState } from '../ui/EmptyState';

interface StatusSlice {
  name: string;
  count: number;
}

interface DeptCount {
  department: string;
  members: number;
}

const CHART_COLORS = ['#006D77', '#00B894', '#2A9D8F', '#457B9D', '#E9C46A', '#E76F51'];

export const ReportsAnalyticsView: React.FC = () => {
  const { organizationId, hasPermission, hasRole } = useAuth();
  const [loading, setLoading] = useState(true);
  const [bookingSlices, setBookingSlices] = useState<StatusSlice[]>([]);
  const [deptCounts, setDeptCounts] = useState<DeptCount[]>([]);
  const [attendanceSummary, setAttendanceSummary] = useState({ present: 0, late: 0, absent: 0, excused: 0 });
  const [financeTotals, setFinanceTotals] = useState<FinancialSummary>({
    verifiedRevenuePesewas: 0,
    duesAndContributionsPesewas: 0,
    totalInflowPesewas: 0,
    totalOutflowPesewas: 0,
    netBalancePesewas: 0,
  });
  const [rawBookings, setRawBookings] = useState<Array<Record<string, unknown>>>([]);

  const canViewFinance = hasRole('super_admin') || hasPermission('finance.view');

  const loadReports = useCallback(async () => {
    const supabase = getSupabaseClient();
    if (!supabase || !organizationId) {
      setLoading(false);
      return;
    }

    setLoading(true);
    const [bookingsRes, membersRes, deptsRes, attRes, finRes] = await Promise.all([
      supabase
        .from('bookings')
        .select('booking_reference, customer_name, service_name_snapshot, event_date, total_amount_pesewas, payment_status, booking_status')
        .eq('organization_id', organizationId),
      supabase
        .from('members')
        .select('id, primary_department_id, membership_status')
        .eq('organization_id', organizationId),
      supabase
        .from('departments')
        .select('id, name')
        .eq('organization_id', organizationId),
      supabase
        .from('attendance')
        .select('status')
        .eq('organization_id', organizationId),
      canViewFinance
        ? supabase
            .from('financial_transactions')
            .select('transaction_type, direction, amount_pesewas')
            .eq('organization_id', organizationId)
        : Promise.resolve({ data: [] }),
    ]);

    const bRows = (bookingsRes.data || []) as Array<Record<string, unknown>>;
    setRawBookings(bRows);

    const statusMap = new Map<string, number>();
    for (const row of bRows) {
      const key = String(row.booking_status || 'Unknown');
      statusMap.set(key, (statusMap.get(key) || 0) + 1);
    }
    setBookingSlices(Array.from(statusMap.entries()).map(([name, count]) => ({ name, count })));

    const dMap = new Map<string, string>();
    for (const d of (deptsRes.data || []) as Array<{ id: string; name: string }>) {
      dMap.set(d.id, d.name);
    }
    const mDeptCounts = new Map<string, number>();
    for (const m of (membersRes.data || []) as Array<{ primary_department_id: string | null }>) {
      const label = m.primary_department_id ? dMap.get(m.primary_department_id) || 'Assigned' : 'Unassigned';
      mDeptCounts.set(label, (mDeptCounts.get(label) || 0) + 1);
    }
    setDeptCounts(
      Array.from(mDeptCounts.entries()).map(([department, members]) => ({ department, members }))
    );

    const att = { present: 0, late: 0, absent: 0, excused: 0 };
    for (const a of (attRes.data || []) as Array<{ status: string }>) {
      if (a.status === 'present') att.present += 1;
      else if (a.status === 'late') att.late += 1;
      else if (a.status === 'absent') att.absent += 1;
      else if (a.status === 'excused') att.excused += 1;
    }
    setAttendanceSummary(att);

    const finRows = (finRes.data || []) as Array<{
      transaction_type: string;
      direction: 'inflow' | 'outflow';
      amount_pesewas: number;
    }>;
    setFinanceTotals(summarizeFinancialTransactions(finRows));
    setLoading(false);
  }, [organizationId, canViewFinance]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  const exportBookingsCsv = () => {
    if (rawBookings.length === 0) return;
    const headers = [
      'Reference',
      'Customer',
      'Service',
      'Event Date',
      'Amount (GHS)',
      'Payment Status',
      'Booking Status',
    ];
    const lines = [
      headers.join(','),
      ...rawBookings.map((b) =>
        [
          b.booking_reference,
          `"${String(b.customer_name || '').replace(/"/g, '""')}"`,
          `"${String(b.service_name_snapshot || '').replace(/"/g, '""')}"`,
          b.event_date,
          (Number(b.total_amount_pesewas || 0) / 100).toFixed(2),
          b.payment_status,
          b.booking_status,
        ].join(',')
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `efadzinam-bookings-report-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Reports & Analytics</h1>
          <p className="text-xs text-slate-500">
            Real-time operational, membership, attendance, and financial summaries computed from Supabase.
          </p>
        </div>

        <button
          type="button"
          onClick={exportBookingsCsv}
          disabled={rawBookings.length === 0}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-[#006D77] hover:bg-[#F1F8F7] disabled:opacity-50"
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          Export Bookings CSV
        </button>
      </div>

      {loading ? (
        <div className="h-64 rounded-xl border border-slate-200 bg-white animate-pulse" />
      ) : (
        <>
          {canViewFinance && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <p className="text-xs font-semibold text-slate-500">Verified Booking Revenue</p>
                <p className="mt-1 text-xl font-extrabold text-[#006D77] tabular-nums">
                  {formatPesewasToGHS(financeTotals.verifiedRevenuePesewas)}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <p className="text-xs font-semibold text-slate-500">Member Dues & Contributions</p>
                <p className="mt-1 text-xl font-extrabold text-[#00B894] tabular-nums">
                  {formatPesewasToGHS(financeTotals.duesAndContributionsPesewas)}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-5">
                <p className="text-xs font-semibold text-slate-500">Net Cash Position</p>
                <p className="mt-1 text-xl font-extrabold text-slate-900 tabular-nums">
                  {formatPesewasToGHS(financeTotals.netBalancePesewas)}
                </p>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="rounded-xl border border-slate-200 bg-white p-6">
              <h2 className="text-base font-bold text-slate-900">Bookings by Status</h2>
              <p className="text-xs text-slate-500 mb-4">Distribution across live booking pipeline stages</p>
              {bookingSlices.length === 0 ? (
                <EmptyState
                  icon={BarChart3}
                  title="No booking analytics yet"
                  description="Booking distribution will appear as soon as customers submit bookings."
                />
              ) : (
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={bookingSlices}
                        dataKey="count"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        outerRadius={88}
                        label
                      >
                        {bookingSlices.map((entry, idx) => (
                          <Cell key={entry.name} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              )}
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-6">
              <h2 className="text-base font-bold text-slate-900">Members by Department</h2>
              <p className="text-xs text-slate-500 mb-4">Active roster allocation across cultural wings</p>
              {deptCounts.length === 0 ? (
                <EmptyState
                  icon={FileSpreadsheet}
                  title="No department roster data yet"
                  description="Assign members to departments to view cultural unit distribution."
                />
              ) : (
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={deptCounts}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="department" tick={{ fontSize: 11, fill: '#64748B' }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} />
                      <Tooltip />
                      <Bar dataKey="members" name="Members" fill="#006D77" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </section>
          </div>

          <section className="rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="text-base font-bold text-slate-900">Attendance Summary</h2>
            <p className="text-xs text-slate-500 mb-4">Aggregated check-ins across all rehearsals and events</p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div className="rounded-lg bg-[#F1F8F7] p-4">
                <p className="text-xs font-semibold text-slate-600">Present</p>
                <p className="mt-1 text-2xl font-extrabold text-[#006D77] tabular-nums">
                  {attendanceSummary.present}
                </p>
              </div>
              <div className="rounded-lg bg-[#F1F8F7] p-4">
                <p className="text-xs font-semibold text-slate-600">Late</p>
                <p className="mt-1 text-2xl font-extrabold text-amber-700 tabular-nums">
                  {attendanceSummary.late}
                </p>
              </div>
              <div className="rounded-lg bg-[#F1F8F7] p-4">
                <p className="text-xs font-semibold text-slate-600">Excused</p>
                <p className="mt-1 text-2xl font-extrabold text-slate-700 tabular-nums">
                  {attendanceSummary.excused}
                </p>
              </div>
              <div className="rounded-lg bg-[#F1F8F7] p-4">
                <p className="text-xs font-semibold text-slate-600">Absent</p>
                <p className="mt-1 text-2xl font-extrabold text-rose-700 tabular-nums">
                  {attendanceSummary.absent}
                </p>
              </div>
            </div>
          </section>
        </>
      )}
    </div>
  );
};
