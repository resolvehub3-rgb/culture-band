import React, { useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Calendar, CheckCircle2, Clock, Users, Wallet } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { getSupabaseClient } from '../../lib/supabase';
import { formatPesewasToGHS, summarizeFinancialTransactions } from '../../utils/finance';
import { AnimatedCounter } from '../ui/AnimatedCounter';
import { EmptyState } from '../ui/EmptyState';

interface DashboardMetrics {
  totalMembers: number;
  activeMembers: number;
  inactiveMembers: number;
  departmentsCount: number;
  pendingPaidBookings: number;
  confirmedBookings: number;
  completedPerformances: number;
  verifiedRevenuePesewas: number;
  expensesPesewas: number;
  upcomingEventsCount: number;
}

export const DashboardOverview: React.FC<{ portalMode: 'super_admin' | 'admin' }> = ({
  portalMode,
}) => {
  const { organizationId, hasPermission, headDepartmentIds, roles } = useAuth();
  const [loading, setLoading] = useState(true);
  const [metrics, setMetrics] = useState<DashboardMetrics>({
    totalMembers: 0,
    activeMembers: 0,
    inactiveMembers: 0,
    departmentsCount: 0,
    pendingPaidBookings: 0,
    confirmedBookings: 0,
    completedPerformances: 0,
    verifiedRevenuePesewas: 0,
    expensesPesewas: 0,
    upcomingEventsCount: 0,
  });
  const [monthlySeries, setMonthlySeries] = useState<
    Array<{ month: string; revenueGHS: number; expensesGHS: number }>
  >([]);

  const canViewFinance = portalMode === 'super_admin' || hasPermission('finance.view');
  const isDeptHeadOnly =
    portalMode === 'admin' &&
    !roles.includes('super_admin') &&
    !roles.includes('executive') &&
    roles.includes('department_head');

  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase || !organizationId) {
      setLoading(false);
      return;
    }

    const load = async (silent = false) => {
      if (!silent) setLoading(true);
      let membersQuery = supabase
        .from('members')
        .select('id, membership_status, primary_department_id')
        .eq('organization_id', organizationId);
      if (isDeptHeadOnly && headDepartmentIds.length > 0) {
        membersQuery = membersQuery.in('primary_department_id', headDepartmentIds);
      }

      const [membersRes, deptsRes, bookingsRes, eventsRes, finRes] = await Promise.all([
        membersQuery,
        supabase
          .from('departments')
          .select('id', { count: 'exact', head: true })
          .eq('organization_id', organizationId)
          .eq('status', 'active'),
        supabase
          .from('bookings')
          .select('booking_status, payment_status')
          .eq('organization_id', organizationId),
        supabase
          .from('events')
          .select('id', { count: 'exact', head: true })
          .eq('organization_id', organizationId)
          .gte('event_date', new Date().toISOString().slice(0, 10)),
        canViewFinance
          ? supabase
              .from('financial_transactions')
              .select('transaction_type, direction, amount_pesewas, transaction_date')
              .eq('organization_id', organizationId)
              .order('transaction_date', { ascending: true })
          : Promise.resolve({ data: [] }),
      ]);

      const memberRows = membersRes.data || [];
      const activeMembers = memberRows.filter((m) => m.membership_status === 'active').length;
      const bookingRows = bookingsRes.data || [];
      const finRows = (finRes.data || []) as Array<{
        transaction_type: string;
        direction: 'inflow' | 'outflow';
        amount_pesewas: number;
        transaction_date: string;
      }>;

      const summary = summarizeFinancialTransactions(finRows);

      const monthMap = new Map<string, { revenue: number; expenses: number }>();
      for (const tx of finRows) {
        const key = tx.transaction_date.slice(0, 7);
        const cur = monthMap.get(key) || { revenue: 0, expenses: 0 };
        if (tx.direction === 'inflow') {
          cur.revenue += tx.amount_pesewas / 100;
        } else {
          cur.expenses += tx.amount_pesewas / 100;
        }
        monthMap.set(key, cur);
      }

      setMonthlySeries(
        Array.from(monthMap.entries()).map(([month, v]) => ({
          month,
          revenueGHS: Math.round(v.revenue * 100) / 100,
          expensesGHS: Math.round(v.expenses * 100) / 100,
        }))
      );

      setMetrics({
        totalMembers: memberRows.length,
        activeMembers,
        inactiveMembers: memberRows.length - activeMembers,
        departmentsCount: deptsRes.count ?? 0,
        pendingPaidBookings: bookingRows.filter(
          (b) => b.payment_status === 'Paid' && b.booking_status === 'Pending Admin Review'
        ).length,
        confirmedBookings: bookingRows.filter((b) => b.booking_status === 'Confirmed').length,
        completedPerformances: bookingRows.filter((b) => b.booking_status === 'Completed').length,
        verifiedRevenuePesewas: summary.verifiedRevenuePesewas,
        expensesPesewas: summary.totalOutflowPesewas,
        upcomingEventsCount: eventsRes.count ?? 0,
      });
      setLoading(false);
    };

    load();

    const channel = supabase
      .channel(`dashboard-overview-realtime-${organizationId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'members', filter: `organization_id=eq.${organizationId}` },
        () => load(true)
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'departments', filter: `organization_id=eq.${organizationId}` },
        () => load(true)
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'bookings', filter: `organization_id=eq.${organizationId}` },
        () => load(true)
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'events', filter: `organization_id=eq.${organizationId}` },
        () => load(true)
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'financial_transactions',
          filter: `organization_id=eq.${organizationId}`,
        },
        () => load(true)
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [organizationId, canViewFinance, isDeptHeadOnly, headDepartmentIds]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">
            {portalMode === 'super_admin'
              ? 'Super Admin Oversight'
              : isDeptHeadOnly
              ? 'Department Workspace Overview'
              : 'Executive Dashboard'}
          </h1>
          <p className="text-xs text-slate-500">
            Live metrics calculated directly from Efadzinam Borborbor Band Supabase records.
          </p>
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 rounded-xl border border-slate-200 bg-white animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">Registered Members</span>
              <Users className="h-4 w-4 text-[#006D77]" aria-hidden="true" />
            </div>
            <p className="mt-2 text-2xl font-extrabold text-slate-900">
              <AnimatedCounter value={metrics.totalMembers} />
            </p>
            <p className="mt-1 text-xs text-slate-500 tabular-nums">
              {metrics.activeMembers} active · {metrics.inactiveMembers} inactive
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">Pending Paid Bookings</span>
              <Clock className="h-4 w-4 text-amber-600" aria-hidden="true" />
            </div>
            <p className="mt-2 text-2xl font-extrabold text-slate-900">
              <AnimatedCounter value={metrics.pendingPaidBookings} />
            </p>
            <p className="mt-1 text-xs text-slate-500 tabular-nums">
              {metrics.confirmedBookings} confirmed · {metrics.completedPerformances} completed
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500">Active Departments</span>
              <CheckCircle2 className="h-4 w-4 text-[#00B894]" aria-hidden="true" />
            </div>
            <p className="mt-2 text-2xl font-extrabold text-slate-900">
              <AnimatedCounter value={metrics.departmentsCount} />
            </p>
            <p className="mt-1 text-xs text-slate-500 tabular-nums">
              {metrics.upcomingEventsCount} upcoming scheduled events
            </p>
          </div>

          {canViewFinance ? (
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">Verified Booking Revenue</span>
                <Wallet className="h-4 w-4 text-[#006D77]" aria-hidden="true" />
              </div>
              <p className="mt-2 text-2xl font-extrabold text-[#006D77]">
                <AnimatedCounter
                  value={metrics.verifiedRevenuePesewas}
                  formatter={(v) => formatPesewasToGHS(v)}
                />
              </p>
              <p className="mt-1 text-xs text-slate-500 tabular-nums">
                Outflows: {formatPesewasToGHS(metrics.expensesPesewas)}
              </p>
            </div>
          ) : (
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">Upcoming Schedule</span>
                <Calendar className="h-4 w-4 text-[#006D77]" aria-hidden="true" />
              </div>
              <p className="mt-2 text-2xl font-extrabold text-slate-900">
                <AnimatedCounter value={metrics.upcomingEventsCount} />
              </p>
              <p className="mt-1 text-xs text-slate-500">Events & rehearsals ahead</p>
            </div>
          )}
        </div>
      )}

      {canViewFinance && (
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex items-center justify-between gap-4 mb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Verified Financial Inflows vs Outflows
              </h2>
              <p className="text-xs text-slate-500">
                Generated strictly from verified Supabase financial_transactions records.
              </p>
            </div>
          </div>

          {monthlySeries.length === 0 ? (
            <EmptyState
              icon={Wallet}
              title="No financial transaction history yet"
              description="Once verified Moolre booking payments, member dues, or organizational expenses are recorded in Supabase, analytics will plot automatically here."
            />
          ) : (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={monthlySeries} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#006D77" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#006D77" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="expGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#00B894" stopOpacity={0.22} />
                      <stop offset="95%" stopColor="#00B894" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#64748B' }} />
                  <YAxis tick={{ fontSize: 12, fill: '#64748B' }} />
                  <Tooltip />
                  <Area
                    type="monotone"
                    dataKey="revenueGHS"
                    name="Inflows (GHS)"
                    stroke="#006D77"
                    strokeWidth={2.5}
                    fillOpacity={1}
                    fill="url(#revGrad)"
                  />
                  <Area
                    type="monotone"
                    dataKey="expensesGHS"
                    name="Outflows (GHS)"
                    stroke="#00B894"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#expGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      )}
    </div>
  );
};
