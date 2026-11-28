import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Wallet } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { getSupabaseClient } from '../../lib/supabase';
import type { FinancialTransaction } from '../../types/database';
import {
  formatPesewasToGHS,
  parseGHSToPesewas,
  summarizeFinancialTransactions,
} from '../../utils/finance';
import { AnimatedCounter } from '../ui/AnimatedCounter';
import { EmptyState } from '../ui/EmptyState';
import { Modal } from '../ui/Modal';

export const FinanceManager: React.FC = () => {
  const { organizationId, userId, hasPermission } = useAuth();
  const [transactions, setTransactions] = useState<FinancialTransaction[]>([]);
  const [members, setMembers] = useState<Array<{ id: string; membership_code: string; profiles: { full_name: string } | null }>>([]);
  const [loading, setLoading] = useState(true);
  const [modalMode, setModalMode] = useState<'expense' | 'dues' | 'contribution' | null>(null);

  const [title, setTitle] = useState('');
  const [amountGHS, setAmountGHS] = useState('');
  const [category, setCategory] = useState('Equipment & Costumes');
  const [memberId, setMemberId] = useState('');
  const [periodLabel, setPeriodLabel] = useState('');
  const [txDate, setTxDate] = useState(new Date().toISOString().slice(0, 10));
  const [error, setError] = useState<string | null>(null);

  const canManage = hasPermission('finance.manage');

  const load = useCallback(async () => {
    const supabase = getSupabaseClient();
    if (!supabase || !organizationId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const [txRes, memRes] = await Promise.all([
      supabase
        .from('financial_transactions')
        .select('*')
        .eq('organization_id', organizationId)
        .order('transaction_date', { ascending: false }),
      supabase
        .from('members')
        .select('id, membership_code, profiles(full_name)')
        .eq('organization_id', organizationId),
    ]);
    setTransactions((txRes.data || []) as FinancialTransaction[]);
    setMembers((memRes.data || []) as unknown as Array<{ id: string; membership_code: string; profiles: { full_name: string } | null }>);
    setLoading(false);
  }, [organizationId]);

  useEffect(() => {
    load();
  }, [load]);

  const summary = summarizeFinancialTransactions(transactions);

  const handleRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    const supabase = getSupabaseClient();
    if (!supabase || !organizationId || !modalMode) return;
    setError(null);

    try {
      const pesewas = parseGHSToPesewas(amountGHS);
      if (pesewas <= 0) throw new Error('Amount must be greater than zero.');

      if (modalMode === 'expense') {
        await supabase.from('expenses').insert({
          organization_id: organizationId,
          title: title.trim(),
          category,
          amount_pesewas: pesewas,
          expense_date: txDate,
          recorded_by: userId,
        });
        await supabase.from('financial_transactions').insert({
          organization_id: organizationId,
          transaction_type: 'expense',
          direction: 'outflow',
          amount_pesewas: pesewas,
          description: `${category}: ${title.trim()}`,
          transaction_date: txDate,
          recorded_by: userId,
        });
      } else if (modalMode === 'dues') {
        if (!memberId) throw new Error('Select a member.');
        await supabase.from('dues').insert({
          organization_id: organizationId,
          member_id: memberId,
          period_label: periodLabel.trim() || txDate.slice(0, 7),
          amount_pesewas: pesewas,
          status: 'paid',
          paid_date: txDate,
          recorded_by: userId,
        });
        await supabase.from('financial_transactions').insert({
          organization_id: organizationId,
          transaction_type: 'dues',
          direction: 'inflow',
          amount_pesewas: pesewas,
          member_id: memberId,
          description: `Membership dues (${periodLabel.trim() || txDate.slice(0, 7)})`,
          transaction_date: txDate,
          recorded_by: userId,
        });
      } else if (modalMode === 'contribution') {
        await supabase.from('contributions').insert({
          organization_id: organizationId,
          member_id: memberId || null,
          contributor_name: title.trim() || 'Contributor',
          contribution_type: 'donation',
          amount_pesewas: pesewas,
          contribution_date: txDate,
          recorded_by: userId,
        });
        await supabase.from('financial_transactions').insert({
          organization_id: organizationId,
          transaction_type: 'contribution',
          direction: 'inflow',
          amount_pesewas: pesewas,
          member_id: memberId || null,
          description: `Contribution / Donation: ${title.trim()}`,
          transaction_date: txDate,
          recorded_by: userId,
        });
      }

      setModalMode(null);
      setTitle('');
      setAmountGHS('');
      setPeriodLabel('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save financial record.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Financial Management</h1>
          <p className="text-xs text-slate-500">
            All monetary values stored in integer pesewas. Booking revenue enters strictly via verified Moolre callbacks.
          </p>
        </div>

        {canManage && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setModalMode('dues')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#006D77] px-3.5 py-2 text-xs font-bold text-white"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Record Dues
            </button>
            <button
              type="button"
              onClick={() => setModalMode('contribution')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#00B894] px-3.5 py-2 text-xs font-bold text-white"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Contribution
            </button>
            <button
              type="button"
              onClick={() => setModalMode('expense')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Log Expense
            </button>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Verified Booking Revenue</p>
          <p className="mt-1 text-2xl font-extrabold text-[#006D77]">
            <AnimatedCounter value={summary.verifiedRevenuePesewas} formatter={(v) => formatPesewasToGHS(v)} />
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Dues & Contributions</p>
          <p className="mt-1 text-2xl font-extrabold text-[#00B894]">
            <AnimatedCounter value={summary.duesAndContributionsPesewas} formatter={(v) => formatPesewasToGHS(v)} />
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Recorded Expenses</p>
          <p className="mt-1 text-2xl font-extrabold text-rose-700">
            <AnimatedCounter value={summary.totalOutflowPesewas} formatter={(v) => formatPesewasToGHS(v)} />
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-[#F1F8F7] p-5">
          <p className="text-xs font-medium text-slate-600">Net Organization Balance</p>
          <p className="mt-1 text-2xl font-extrabold text-slate-900">
            <AnimatedCounter value={summary.netBalancePesewas} formatter={(v) => formatPesewasToGHS(v)} />
          </p>
        </div>
      </div>

      {loading ? (
        <div className="h-44 rounded-xl border border-slate-200 bg-white animate-pulse" />
      ) : transactions.length === 0 ? (
        <EmptyState
          icon={Wallet}
          title="No financial records yet"
          description="Verified Moolre performance payments, manually logged member dues, contributions, and expenses will appear here."
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-[#F1F8F7] text-xs font-bold text-slate-700">
              <tr>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Description</th>
                <th className="px-4 py-3 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {transactions.map((tx) => (
                <tr key={tx.id}>
                  <td className="px-4 py-3 text-xs tabular-nums text-slate-600">
                    {tx.transaction_date}
                  </td>
                  <td className="px-4 py-3 text-xs font-semibold capitalize text-slate-700">
                    {tx.transaction_type.replace('_', ' ')}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-700">{tx.description}</td>
                  <td
                    className={`px-4 py-3 text-right text-xs font-bold tabular-nums ${
                      tx.direction === 'inflow' ? 'text-[#006D77]' : 'text-rose-700'
                    }`}
                  >
                    {tx.direction === 'inflow' ? '+' : '-'}
                    {formatPesewasToGHS(tx.amount_pesewas)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        open={Boolean(modalMode)}
        onClose={() => setModalMode(null)}
        title={
          modalMode === 'expense'
            ? 'Log Organizational Expense'
            : modalMode === 'dues'
            ? 'Record Member Dues Payment'
            : 'Record Contribution / Donation'
        }
      >
        <form onSubmit={handleRecord} className="space-y-4">
          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {error}
            </div>
          )}

          {(modalMode === 'dues' || modalMode === 'contribution') && (
            <div>
              <label htmlFor="fin-mem" className="block text-xs font-semibold text-slate-700">
                Member {modalMode === 'dues' ? '*' : '(Optional)'}
              </label>
              <select
                id="fin-mem"
                required={modalMode === 'dues'}
                value={memberId}
                onChange={(e) => setMemberId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
              >
                <option value="">Select member...</option>
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.profiles?.full_name || 'Member'} ({m.membership_code})
                  </option>
                ))}
              </select>
            </div>
          )}

          {modalMode === 'dues' ? (
            <div>
              <label htmlFor="fin-period" className="block text-xs font-semibold text-slate-700">
                Period Label (e.g. November 2026) *
              </label>
              <input
                id="fin-period"
                type="text"
                required
                value={periodLabel}
                onChange={(e) => setPeriodLabel(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          ) : (
            <div>
              <label htmlFor="fin-title" className="block text-xs font-semibold text-slate-700">
                {modalMode === 'expense' ? 'Expense Title *' : 'Donor / Contributor Name *'}
              </label>
              <input
                id="fin-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          )}

          {modalMode === 'expense' && (
            <div>
              <label htmlFor="fin-cat" className="block text-xs font-semibold text-slate-700">
                Category
              </label>
              <input
                id="fin-cat"
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          )}

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="fin-amt" className="block text-xs font-semibold text-slate-700">
                Amount (GHS) *
              </label>
              <input
                id="fin-amt"
                type="number"
                step="0.01"
                min="0.01"
                required
                value={amountGHS}
                onChange={(e) => setAmountGHS(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label htmlFor="fin-date" className="block text-xs font-semibold text-slate-700">
                Date *
              </label>
              <input
                id="fin-date"
                type="date"
                required
                value={txDate}
                onChange={(e) => setTxDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setModalMode(null)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[#006D77] px-4 py-2 text-xs font-bold text-white"
            >
              Save Record
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
