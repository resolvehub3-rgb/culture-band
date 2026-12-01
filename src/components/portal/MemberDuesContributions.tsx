import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Lock,
  Plus,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Wallet,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useOrganization } from '../../contexts/OrganizationContext';
import { apiRequest } from '../../lib/api';
import { getSupabaseClient } from '../../lib/supabase';
import { formatPesewasToGHS } from '../../utils/finance';
import {
  type CanonicalMoolreNetwork,
  type ContributionCategory,
  formatMoolreNetworkLabel,
  inferGhanaMomoNetwork,
  type MemberContributionRow,
  type MemberDuesRow,
  type MemberPaymentPurpose,
  mergeMemberLedgerRows,
  validateMemberPaymentInput,
} from '../../utils/memberContributions';
import { AnimatedCounter } from '../ui/AnimatedCounter';
import { EmptyState } from '../ui/EmptyState';
import { Modal } from '../ui/Modal';
import { StatusText } from '../ui/StatusText';

interface PendingPaymentAttempt {
  id: string;
  external_ref: string;
  payment_purpose: string;
  purpose_label: string | null;
  payer_phone: string;
  payer_network: string;
  amount_pesewas: number;
  status: string;
  created_at: string;
}

const PRESET_AMOUNTS = ['20', '50', '100', '200'];

export const MemberDuesContributions: React.FC = () => {
  const { member, profile, organizationId } = useAuth();
  const { systemStatus } = useOrganization();

  const [duesRows, setDuesRows] = useState<MemberDuesRow[]>([]);
  const [contributionRows, setContributionRows] = useState<MemberContributionRow[]>([]);
  const [pendingPayments, setPendingPayments] = useState<PendingPaymentAttempt[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadWarning, setLoadWarning] = useState<string | null>(null);
  const [filterKind, setFilterKind] = useState<'all' | 'contribution' | 'dues'>('all');

  // Pay / Contribute Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [purpose, setPurpose] = useState<MemberPaymentPurpose>('contribution');
  const [contributionType, setContributionType] = useState<ContributionCategory>('support');
  const [periodLabel, setPeriodLabel] = useState(() =>
    new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
  );
  const [notes, setNotes] = useState('');
  const [amountGHS, setAmountGHS] = useState('');
  const [payerPhone, setPayerPhone] = useState('');
  const [channel, setChannel] = useState<CanonicalMoolreNetwork>('MTN');
  const [channelManuallyChosen, setChannelManuallyChosen] = useState(false);

  // Moolre authorization step state
  const [stage, setStage] = useState<'form' | 'awaiting_pin' | 'paid'>('form');
  const [activeRef, setActiveRef] = useState<string | null>(null);
  const [requiresOtp, setRequiresOtp] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [activeAmountPesewas, setActiveAmountPesewas] = useState<number>(0);
  const [activePhone, setActivePhone] = useState<string>('');
  const [activeNetwork, setActiveNetwork] = useState<CanonicalMoolreNetwork>('MTN');
  const [moolreTransactionId, setMoolreTransactionId] = useState<string | null>(null);
  const [stageMessage, setStageMessage] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [verifyingRef, setVerifyingRef] = useState<string | null>(null);

  const loadHistory = useCallback(
    async (silent = false) => {
      const supabase = getSupabaseClient();
      if (!supabase || !member?.id) {
        setLoading(false);
        return;
      }

      if (!silent) {
        setLoading(true);
      }
      setLoadWarning(null);

      const [duesRes, contribRes, payRes] = await Promise.all([
        supabase
          .from('dues')
          .select('id, period_label, amount_pesewas, status, paid_date, receipt_number, notes, created_at')
          .eq('member_id', member.id)
          .order('created_at', { ascending: false }),
        supabase
          .from('contributions')
          .select('id, contributor_name, contribution_type, amount_pesewas, contribution_date, receipt_number, notes, created_at')
          .eq('member_id', member.id)
          .order('created_at', { ascending: false }),
        supabase
          .from('payments')
          .select('id, external_ref, payment_purpose, purpose_label, payer_phone, payer_network, amount_pesewas, status, created_at')
          .eq('member_id', member.id)
          .eq('status', 'Pending')
          .order('created_at', { ascending: false })
          .limit(5),
      ]);

      if (duesRes.data) {
        setDuesRows(duesRes.data as MemberDuesRow[]);
      }
      if (contribRes.data) {
        setContributionRows(contribRes.data as MemberContributionRow[]);
      }
      if (payRes.data) {
        setPendingPayments(payRes.data as PendingPaymentAttempt[]);
      }

      if (duesRes.error) {
        setLoadWarning(duesRes.error.message);
      }

      setLoading(false);
    },
    [member?.id]
  );

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  // Real-time sync strictly filtered to this member's own ID
  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase || !member?.id) return;

    const channelSub = supabase
      .channel(`member-finance-${member.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'dues', filter: `member_id=eq.${member.id}` },
        () => loadHistory(true)
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'contributions', filter: `member_id=eq.${member.id}` },
        () => loadHistory(true)
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'payments', filter: `member_id=eq.${member.id}` },
        () => loadHistory(true)
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channelSub);
    };
  }, [member?.id, loadHistory]);

  const { items, summary } = useMemo(
    () => mergeMemberLedgerRows(duesRows, contributionRows),
    [duesRows, contributionRows]
  );

  const visibleItems = useMemo(() => {
    if (filterKind === 'all') return items;
    return items.filter((item) => item.kind === filterKind);
  }, [items, filterKind]);

  const verifyExternalRef = useCallback(
    async (externalRef: string, isAutoPoll = false) => {
      if (!externalRef) return;
      if (!isAutoPoll) {
        setVerifyingRef(externalRef);
        setFormError(null);
      }

      try {
        const res = await apiRequest<{
          status: 'Paid' | 'Failed' | 'Pending';
          verified: boolean;
          moolreTransactionId?: string | null;
          reason?: string | null;
        }>('/api/payments/moolre/member/verify', {
          method: 'POST',
          requireAuth: true,
          body: { externalRef },
        });

        if (res.verified && res.status === 'Paid') {
          setMoolreTransactionId(res.moolreTransactionId ?? null);
          if (modalOpen && activeRef === externalRef) {
            setStage('paid');
            setStageMessage('Mobile Money payment confirmed and recorded in your personal history.');
          }
          await loadHistory(true);
        } else if (res.status === 'Failed') {
          if (modalOpen && activeRef === externalRef) {
            setFormError(res.reason || 'Payment was declined or cancelled on Mobile Money.');
          }
          await loadHistory(true);
        } else if (!isAutoPoll && modalOpen && activeRef === externalRef) {
          setStageMessage('Still waiting for MoMo PIN confirmation on your phone.');
        }
      } catch (err) {
        if (!isAutoPoll) {
          setFormError(err instanceof Error ? err.message : 'Unable to check Moolre status right now.');
        }
      } finally {
        if (!isAutoPoll) {
          setVerifyingRef(null);
        }
      }
    },
    [activeRef, loadHistory, modalOpen]
  );

  // Automatic polling while the member is confirming their MoMo PIN on their handset
  useEffect(() => {
    if (!modalOpen || stage !== 'awaiting_pin' || !activeRef || requiresOtp) return;

    const interval = window.setInterval(() => {
      verifyExternalRef(activeRef, true);
    }, 4500);

    return () => {
      window.clearInterval(interval);
    };
  }, [modalOpen, stage, activeRef, requiresOtp, verifyExternalRef]);

  const openContributeModal = (defaultPurpose: MemberPaymentPurpose = 'contribution') => {
    setPurpose(defaultPurpose);
    setStage('form');
    setActiveRef(null);
    setRequiresOtp(false);
    setOtpCode('');
    setMoolreTransactionId(null);
    setStageMessage(null);
    setFormError(null);

    const initialPhone = profile?.phone || '';
    setPayerPhone(initialPhone);
    const inferred = inferGhanaMomoNetwork(initialPhone);
    if (inferred) {
      setChannel(inferred);
    } else {
      setChannel('MTN');
    }
    setChannelManuallyChosen(false);
    setModalOpen(true);
  };

  const handlePhoneChange = (nextPhone: string) => {
    setPayerPhone(nextPhone);
    if (!channelManuallyChosen) {
      const detected = inferGhanaMomoNetwork(nextPhone);
      if (detected) setChannel(detected);
    }
  };

  const handlePayNow = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setStageMessage(null);

    const check = validateMemberPaymentInput({
      purpose,
      amountGHS,
      payerPhone,
      channel,
      periodLabel: purpose === 'dues' ? periodLabel : undefined,
      contributionType,
      notes,
    });

    if (!check.valid) {
      setFormError(check.error);
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiRequest<{
        externalRef: string;
        status: string;
        requiresOtp?: boolean;
        amountPesewas: number;
        payerPhone: string;
        channel: CanonicalMoolreNetwork;
        message: string;
      }>('/api/payments/moolre/member/initiate', {
        method: 'POST',
        requireAuth: true,
        body: {
          purpose,
          amountGHS,
          payerPhone: check.data.payerPhoneLocal,
          channel: check.data.channel,
          periodLabel: purpose === 'dues' ? periodLabel : undefined,
          contributionType,
          notes,
        },
      });

      setActiveRef(res.externalRef);
      setActiveAmountPesewas(res.amountPesewas);
      setActivePhone(res.payerPhone);
      setActiveNetwork(res.channel);
      setRequiresOtp(Boolean(res.requiresOtp));
      setStage('awaiting_pin');
      setStageMessage(res.message);
      await loadHistory(true);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to send Moolre Mobile Money prompt.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRef || !otpCode.trim()) {
      setFormError('Enter the verification OTP code sent to your phone.');
      return;
    }

    setFormError(null);
    setSubmitting(true);
    try {
      const res = await apiRequest<{
        externalRef: string;
        message: string;
      }>('/api/payments/moolre/member/initiate', {
        method: 'POST',
        requireAuth: true,
        body: {
          purpose,
          amountGHS,
          payerPhone: activePhone || payerPhone,
          channel: activeNetwork,
          periodLabel: purpose === 'dues' ? periodLabel : undefined,
          contributionType,
          notes,
          otpCode: otpCode.trim(),
          existingExternalRef: activeRef,
        },
      });
      setRequiresOtp(false);
      setOtpCode('');
      setStageMessage(
        res.message || 'MoMo PIN prompt sent to your phone. Enter your MoMo PIN to confirm.'
      );
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'OTP verification failed.');
    } finally {
      setSubmitting(false);
    }
  };

  if (!member) {
    return (
      <EmptyState
        icon={Wallet}
        title="Member profile not linked yet"
        description="Your login does not have an active member record linked for dues and contributions. Contact the Super Admin to activate your membership profile."
      />
    );
  }

  const moolreNotReady =
    systemStatus !== null && (!systemStatus.moolreConfigured || !systemStatus.supabaseAdminConfigured);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">
            My Dues & Contributions
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600">
            <span className="font-semibold text-slate-800">{profile?.full_name || 'Member'}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono font-semibold text-[#006D77]">{member.membership_code}</span>
            <span aria-hidden="true">·</span>
            <span>Private Personal Ledger Only</span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => openContributeModal('contribution')}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#006D77] px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-[#005861] transition-colors shrink-0"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Make Contribution
        </button>
      </div>

      {/* Personal Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-semibold text-slate-500">My Total Recorded</p>
          <p className="mt-1.5 text-2xl font-extrabold text-[#006D77] tabular-nums">
            <AnimatedCounter value={summary.totalPesewas} formatter={(v) => formatPesewasToGHS(v)} />
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {summary.totalCount} personal {summary.totalCount === 1 ? 'record' : 'records'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-semibold text-slate-500">My Contributions</p>
          <p className="mt-1.5 text-2xl font-extrabold text-[#00B894] tabular-nums">
            <AnimatedCounter value={summary.contributionsPesewas} formatter={(v) => formatPesewasToGHS(v)} />
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {summary.contributionsCount} {summary.contributionsCount === 1 ? 'contribution' : 'contributions'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-semibold text-slate-500">My Dues Paid</p>
          <p className="mt-1.5 text-2xl font-extrabold text-slate-900 tabular-nums">
            <AnimatedCounter value={summary.duesPesewas} formatter={(v) => formatPesewasToGHS(v)} />
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {summary.duesCount} {summary.duesCount === 1 ? 'dues entry' : 'dues entries'}
          </p>
        </div>
      </div>

      {/* Pending MoMo Confirmations (only visible if this member has unverified MoMo prompts) */}
      {pendingPayments.length > 0 && (
        <section className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-bold text-amber-950 flex items-center gap-1.5">
              <Clock className="h-4 w-4 text-amber-700" aria-hidden="true" />
              Pending MoMo Authorizations
            </p>
            <span className="text-xs text-amber-800">Approve the MoMo prompt on your phone, then verify</span>
          </div>
          <div className="divide-y divide-amber-200/70 rounded-lg border border-amber-200 bg-white">
            {pendingPayments.map((p) => (
              <div key={p.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs">
                <div>
                  <p className="font-bold text-slate-900">
                    {p.purpose_label || (p.payment_purpose === 'dues' ? 'Membership Dues' : 'Contribution')}
                  </p>
                  <p className="mt-0.5 text-slate-500">
                    {p.payer_network} · {p.payer_phone} · <span className="font-mono">{p.external_ref}</span>
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-extrabold text-slate-900 tabular-nums">
                    {formatPesewasToGHS(p.amount_pesewas)}
                  </span>
                  <button
                    type="button"
                    disabled={verifyingRef === p.external_ref}
                    onClick={() => verifyExternalRef(p.external_ref)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#006D77] px-3 py-1.5 text-xs font-bold text-[#006D77] hover:bg-[#F1F8F7] disabled:opacity-60"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${verifyingRef === p.external_ref ? 'animate-spin' : ''}`}
                      aria-hidden="true"
                    />
                    Verify Status
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {loadWarning && (
        <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          {loadWarning}
        </div>
      )}

      {/* Personal History Section */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-bold text-slate-900">Personal Payment History</h2>

          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
            {([
              { key: 'all', label: `All (${summary.totalCount})` },
              { key: 'contribution', label: `Contributions (${summary.contributionsCount})` },
              { key: 'dues', label: `Dues (${summary.duesCount})` },
            ] as const).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFilterKind(tab.key)}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                  filterKind === tab.key
                    ? 'bg-white text-[#006D77] shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="h-44 rounded-xl border border-slate-200 bg-white animate-pulse" />
        ) : visibleItems.length === 0 ? (
          <EmptyState
            icon={Wallet}
            title={
              filterKind === 'all'
                ? 'No dues or contributions yet'
                : filterKind === 'contribution'
                ? 'No contributions recorded yet'
                : 'No dues recorded yet'
            }
            description="Your verified Moolre Mobile Money payments and Finance-recorded dues appear strictly in your personal history."
            action={
              <button
                type="button"
                onClick={() => openContributeModal(filterKind === 'dues' ? 'dues' : 'contribution')}
                className="inline-flex items-center gap-2 rounded-lg bg-[#006D77] px-4 py-2 text-xs font-bold text-white hover:bg-[#005861]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                {filterKind === 'dues' ? 'Pay Dues via MoMo' : 'Make Contribution'}
              </button>
            }
          />
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-[#F1F8F7] text-xs font-bold text-slate-700">
                <tr>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Details</th>
                  <th className="px-4 py-3">Receipt Ref</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleItems.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3.5 text-xs text-slate-600 tabular-nums whitespace-nowrap">
                      {item.date}
                    </td>
                    <td className="px-4 py-3.5 text-xs font-bold text-slate-900 whitespace-nowrap">
                      {item.title}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600">
                      {item.subtitle}
                    </td>
                    <td className="px-4 py-3.5 text-xs font-mono text-slate-500 whitespace-nowrap">
                      {item.receiptNumber || 'Ledger'}
                    </td>
                    <td className="px-4 py-3.5 text-right text-xs font-extrabold text-[#006D77] tabular-nums whitespace-nowrap">
                      {formatPesewasToGHS(item.amountPesewas)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Moolre Contribution & Dues Payment Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={
          stage === 'paid'
            ? 'Payment Confirmed'
            : stage === 'awaiting_pin'
            ? 'Confirm MoMo PIN on Your Phone'
            : 'Make Contribution or Pay Dues'
        }
        subtitle={
          stage === 'form'
            ? 'Instant Mobile Money prompt powered by Moolre. Verified payments update your personal history automatically.'
            : undefined
        }
        maxWidthClass="max-w-lg"
      >
        {moolreNotReady && (
          <div className="mb-4 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950 flex items-start gap-2.5">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700 mt-0.5" aria-hidden="true" />
            <div>
              <p className="font-bold">Live Moolre Gateway Secrets Required</p>
              <p className="mt-1 leading-relaxed">
                Real MoMo prompts require server secrets:{' '}
                <span className="font-mono">
                  {[
                    ...(systemStatus?.moolreMissing || []),
                    ...(!systemStatus?.supabaseAdminConfigured ? ['SUPABASE_SERVICE_ROLE_KEY'] : []),
                  ].join(', ')}
                </span>
                . Simulated payments are disabled.
              </p>
            </div>
          </div>
        )}

        {formError && (
          <div role="alert" className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
            {formError}
          </div>
        )}

        {stage === 'form' && (
          <form onSubmit={handlePayNow} className="space-y-4">
            {/* Payment Purpose Segmented Switch */}
            <div>
              <p className="block text-xs font-semibold text-slate-700 mb-1.5">Payment For</p>
              <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setPurpose('contribution')}
                  className={`rounded-md py-2 text-xs font-bold transition-colors ${
                    purpose === 'contribution'
                      ? 'bg-white text-[#006D77] shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Contribution
                </button>
                <button
                  type="button"
                  onClick={() => setPurpose('dues')}
                  className={`rounded-md py-2 text-xs font-bold transition-colors ${
                    purpose === 'dues'
                      ? 'bg-white text-[#006D77] shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Monthly Dues
                </button>
              </div>
            </div>

            {purpose === 'contribution' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="mc-category" className="block text-xs font-semibold text-slate-700">
                    Contribution Type
                  </label>
                  <select
                    id="mc-category"
                    value={contributionType}
                    onChange={(e) => setContributionType(e.target.value as ContributionCategory)}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[#006D77] focus:outline-none"
                  >
                    <option value="support">Band Support</option>
                    <option value="welfare">Welfare Fund</option>
                    <option value="special_levy">Special Levy</option>
                    <option value="donation">Donation</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="mc-note" className="block text-xs font-semibold text-slate-700">
                    Note (Optional)
                  </label>
                  <input
                    id="mc-note"
                    type="text"
                    placeholder="e.g. Drum & costume support"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#006D77] focus:outline-none"
                  />
                </div>
              </div>
            ) : (
              <div>
                <label htmlFor="mc-period" className="block text-xs font-semibold text-slate-700">
                  Dues Period *
                </label>
                <input
                  id="mc-period"
                  type="text"
                  required
                  placeholder="e.g. December 2026"
                  value={periodLabel}
                  onChange={(e) => setPeriodLabel(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#006D77] focus:outline-none"
                />
              </div>
            )}

            {/* Amount Field */}
            <div>
              <div className="flex items-center justify-between">
                <label htmlFor="mc-amount" className="block text-xs font-semibold text-slate-700">
                  Amount (GHS) *
                </label>
                <span className="text-[11px] text-slate-500">Min GHS 1.00</span>
              </div>
              <div className="relative mt-1">
                <span className="pointer-events-none absolute left-3 top-2.5 text-xs font-bold text-slate-500">
                  GHS
                </span>
                <input
                  id="mc-amount"
                  type="number"
                  step="0.01"
                  min="1"
                  required
                  placeholder="0.00"
                  value={amountGHS}
                  onChange={(e) => setAmountGHS(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 pl-12 pr-3 py-2.5 text-base font-bold text-slate-900 tabular-nums focus:border-[#006D77] focus:outline-none"
                />
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {PRESET_AMOUNTS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setAmountGHS(preset)}
                    className={`rounded-md border px-2.5 py-1 text-xs font-semibold tabular-nums transition-colors ${
                      amountGHS === preset
                        ? 'border-[#006D77] bg-[#F1F8F7] text-[#006D77]'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    GHS {preset}
                  </button>
                ))}
              </div>
            </div>

            {/* MoMo Phone Number */}
            <div>
              <label htmlFor="mc-phone" className="block text-xs font-semibold text-slate-700">
                MoMo Phone Number for Payment *
              </label>
              <div className="relative mt-1">
                <Smartphone className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" aria-hidden="true" />
                <input
                  id="mc-phone"
                  type="tel"
                  required
                  placeholder="024XXXXXXX"
                  value={payerPhone}
                  onChange={(e) => handlePhoneChange(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 pl-9 pr-3 py-2.5 text-sm font-medium tabular-nums focus:border-[#006D77] focus:outline-none"
                />
              </div>
            </div>

            {/* Mobile Money Network */}
            <div>
              <p className="block text-xs font-semibold text-slate-700 mb-1.5">Mobile Money Network *</p>
              <div className="grid grid-cols-3 gap-2">
                {(['MTN', 'TELECEL', 'AT'] as const).map((net) => (
                  <button
                    key={net}
                    type="button"
                    onClick={() => {
                      setChannel(net);
                      setChannelManuallyChosen(true);
                    }}
                    className={`rounded-lg border py-2 text-xs font-bold transition-colors ${
                      channel === net
                        ? 'border-[#006D77] bg-[#F1F8F7] text-[#006D77]'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {formatMoolreNetworkLabel(net)}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg border border-slate-200 px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#006D77] px-6 py-2.5 text-xs font-bold text-white hover:bg-[#005861] disabled:opacity-60"
              >
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                {submitting ? 'Sending MoMo Prompt...' : 'Pay Now'}
              </button>
            </div>
          </form>
        )}

        {stage === 'awaiting_pin' && (
          <div className="space-y-4">
            <div className="rounded-xl border border-[#006D77]/25 bg-[#F1F8F7] p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#006D77]">
                  {formatMoolreNetworkLabel(activeNetwork)} · {activePhone}
                </span>
                <StatusText status="Pending" />
              </div>

              <p className="text-2xl font-extrabold text-slate-900 tabular-nums">
                {formatPesewasToGHS(activeAmountPesewas)}
              </p>

              <p className="text-xs leading-relaxed text-slate-700">
                {stageMessage ||
                  `A Mobile Money authorization prompt has been sent to ${activePhone}. Enter your MoMo PIN on your phone to confirm payment.`}
              </p>

              {activeRef && (
                <p className="text-[11px] font-mono text-slate-500">
                  Reference: {activeRef}
                </p>
              )}
            </div>

            {requiresOtp ? (
              <form onSubmit={handleSubmitOtp} className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
                <label htmlFor="mc-otp" className="block text-xs font-bold text-slate-800">
                  Enter Moolre SMS OTP Code
                </label>
                <p className="text-xs text-slate-500">
                  Moolre sends a one-time verification code the first time you pay with a phone number.
                </p>
                <input
                  id="mc-otp"
                  type="text"
                  inputMode="numeric"
                  required
                  placeholder="Enter OTP code"
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono tracking-wider focus:border-[#006D77] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full rounded-lg bg-[#006D77] py-2.5 text-xs font-bold text-white hover:bg-[#005861] disabled:opacity-60"
                >
                  {submitting ? 'Verifying OTP...' : 'Confirm OTP & Trigger MoMo PIN Prompt'}
                </button>
              </form>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={!activeRef || verifyingRef === activeRef}
                  onClick={() => activeRef && verifyExternalRef(activeRef, false)}
                  className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg bg-[#006D77] px-4 py-2.5 text-xs font-bold text-white hover:bg-[#005861] disabled:opacity-60"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${verifyingRef === activeRef ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  {verifyingRef === activeRef ? 'Checking Moolre...' : 'Verify PIN Confirmation'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStage('form');
                    setFormError(null);
                  }}
                  className="rounded-lg border border-slate-200 px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Change Details
                </button>
              </div>
            )}

            <p className="flex items-center gap-1.5 text-[11px] text-slate-500">
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              Your MoMo PIN is always entered privately on your phone, never on this website.
            </p>
          </div>
        )}

        {stage === 'paid' && (
          <div className="space-y-4">
            <div className="rounded-xl border border-[#00B894]/40 bg-[#F1F8F7] p-5 space-y-2">
              <div className="flex items-center gap-2 text-[#006D77]">
                <CheckCircle2 className="h-5 w-5 text-[#00B894]" aria-hidden="true" />
                <h3 className="text-base font-extrabold">Mobile Money Payment Confirmed</h3>
              </div>
              <p className="text-xs leading-relaxed text-slate-700">
                {stageMessage || 'Your contribution has been confirmed by Moolre and added to your personal ledger.'}
              </p>
              <div className="pt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
                <span className="font-bold text-slate-900 tabular-nums">
                  {formatPesewasToGHS(activeAmountPesewas)}
                </span>
                {moolreTransactionId && (
                  <span className="font-mono">Tx ID: {moolreTransactionId}</span>
                )}
                {activeRef && <span className="font-mono">Ref: {activeRef}</span>}
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg bg-[#006D77] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#005861]"
              >
                Done
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
