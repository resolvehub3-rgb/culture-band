import React, { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Clock, RefreshCw, ShieldCheck, Smartphone } from 'lucide-react';
import { apiRequest } from '../../lib/api';
import { useOrganization } from '../../contexts/OrganizationContext';
import { StatusText } from '../../components/ui/StatusText';

export const BookingPaymentPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const { systemStatus } = useOrganization();
  const initialRef = searchParams.get('ref') || '';

  const [bookingReference, setBookingReference] = useState(initialRef);
  const [channel, setChannel] = useState<'MTN' | 'VODAFONE' | 'AIRTELTIGO'>('MTN');
  const [payerPhone, setPayerPhone] = useState('');
  const [externalRef, setExternalRef] = useState<string | null>(null);
  const [paymentStatus, setPaymentStatus] = useState<'Idle' | 'Pending' | 'Paid' | 'Failed'>('Idle');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handlePayNow = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setStatusMessage(null);

    if (!bookingReference.trim() || !payerPhone.trim()) {
      setError('Enter your booking reference and Mobile Money phone number.');
      return;
    }

    setBusy(true);
    try {
      const res = await apiRequest<{
        externalRef: string;
        status: string;
        message: string;
      }>('/api/payments/moolre/initiate', {
        method: 'POST',
        body: {
          bookingReference: bookingReference.trim().toUpperCase(),
          payerPhone: payerPhone.trim(),
          channel,
        },
      });
      setExternalRef(res.externalRef);
      setPaymentStatus('Pending');
      setStatusMessage(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to initiate Moolre payment.');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyStatus = async () => {
    if (!externalRef) return;
    setBusy(true);
    setError(null);
    try {
      const res = await apiRequest<{
        status: 'Paid' | 'Failed' | 'Pending';
        verified: boolean;
        reason?: string | null;
      }>('/api/payments/moolre/verify', {
        method: 'POST',
        body: { externalRef },
      });
      setPaymentStatus(res.status);
      if (res.verified) {
        setStatusMessage(
          'Moolre payment verified! Your booking has entered the Efadzinam administration review queue.'
        );
      } else if (res.status === 'Failed') {
        setError(res.reason || 'Payment failed or was declined on Mobile Money.');
      } else {
        setStatusMessage('Payment is still pending Mobile Money authorization on your phone.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to verify Moolre status.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl px-4 sm:px-6 lg:px-8 py-14 space-y-8">
      <header className="border-b border-slate-200 pb-6">
        <p className="text-xs font-bold uppercase tracking-widest text-[#00B894]">
          Moolre Mobile Money Checkout
        </p>
        <h1 className="mt-2 text-3xl font-extrabold text-slate-900">
          Complete Performance Booking Payment
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Authorize payment securely on your Mobile Money handset. Bookings advance to administrative review only after verified Moolre confirmation.
        </p>
      </header>

      {systemStatus && !systemStatus.moolreConfigured && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-900 flex items-start gap-3">
          <AlertTriangle className="h-5 w-5 shrink-0 text-amber-700" aria-hidden="true" />
          <div>
            <p className="font-bold">Moolre Gateway Configuration Required</p>
            <p className="mt-1 leading-relaxed">
              Live Mobile Money payments require the following server environment variables:{' '}
              <span className="font-mono">{systemStatus.moolreMissing.join(', ')}</span>. Simulated payments are strictly disabled.
            </p>
          </div>
        </div>
      )}

      {error && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}

      {paymentStatus === 'Paid' ? (
        <div className="rounded-2xl border border-[#00B894]/40 bg-[#F1F8F7] p-8 space-y-4">
          <div className="flex items-center gap-2 text-[#006D77]">
            <CheckCircle2 className="h-6 w-6 text-[#00B894]" aria-hidden="true" />
            <h2 className="text-xl font-extrabold">Payment Verified & Booking Submitted</h2>
          </div>
          <p className="text-sm leading-relaxed text-slate-700">
            {statusMessage}
          </p>
          <p className="text-xs text-slate-600">
            Reference: <span className="font-mono font-bold text-slate-900">{bookingReference}</span>
          </p>
          <div className="pt-2 flex flex-wrap gap-3">
            <Link
              to={`/booking/${encodeURIComponent(bookingReference)}`}
              className="rounded-lg bg-[#006D77] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#005861]"
            >
              Track Booking Status
            </Link>
            <Link
              to="/"
              className="rounded-lg border border-slate-200 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Return Home
            </Link>
          </div>
        </div>
      ) : (
        <form onSubmit={handlePayNow} className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
          <div>
            <label htmlFor="pay-ref" className="block text-xs font-semibold text-slate-700">
              Booking Reference *
            </label>
            <input
              id="pay-ref"
              type="text"
              placeholder="EBB-XXXXXX-XXXX"
              value={bookingReference}
              onChange={(e) => setBookingReference(e.target.value.toUpperCase())}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono uppercase focus:border-[#006D77] focus:outline-none"
            />
          </div>

          <div>
            <p className="block text-xs font-semibold text-slate-700 mb-2">Mobile Money Network *</p>
            <div className="grid grid-cols-3 gap-2">
              {(['MTN', 'VODAFONE', 'AIRTELTIGO'] as const).map((net) => (
                <button
                  key={net}
                  type="button"
                  onClick={() => setChannel(net)}
                  className={`rounded-lg border py-2.5 text-xs font-bold transition-colors ${
                    channel === net
                      ? 'border-[#006D77] bg-[#F1F8F7] text-[#006D77]'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {net === 'VODAFONE' ? 'Telecel / Vodafone' : net}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="pay-phone" className="block text-xs font-semibold text-slate-700">
              Mobile Money Number *
            </label>
            <div className="relative mt-1">
              <Smartphone className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" aria-hidden="true" />
              <input
                id="pay-phone"
                type="tel"
                placeholder="024XXXXXXX"
                value={payerPhone}
                onChange={(e) => setPayerPhone(e.target.value)}
                className="w-full rounded-lg border border-slate-200 pl-9 pr-3 py-2 text-sm tabular-nums focus:border-[#006D77] focus:outline-none"
              />
            </div>
          </div>

          {paymentStatus !== 'Idle' && (
            <div className="rounded-xl border border-slate-200 bg-[#F1F8F7] p-4 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700">Transaction State</span>
                <StatusText status={paymentStatus} />
              </div>
              {externalRef && (
                <p className="text-xs text-slate-600 font-mono">Tx Ref: {externalRef}</p>
              )}
              {statusMessage && <p className="text-xs text-slate-700">{statusMessage}</p>}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="submit"
              disabled={busy}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg bg-[#006D77] px-5 py-3 text-sm font-bold text-white hover:bg-[#005861] disabled:opacity-60"
            >
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              {busy ? 'Communicating with Moolre...' : 'Pay Now'}
            </button>

            {externalRef && paymentStatus === 'Pending' && (
              <button
                type="button"
                onClick={handleVerifyStatus}
                disabled={busy}
                className="inline-flex items-center gap-2 rounded-lg border border-[#006D77] px-4 py-3 text-xs font-bold text-[#006D77] hover:bg-[#F1F8F7]"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Verify Payment Status
              </button>
            )}
          </div>

          <p className="flex items-center gap-1.5 text-[11px] text-slate-500">
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            Payment verification is performed strictly server-side via Moolre API and signed webhooks.
          </p>
        </form>
      )}
    </div>
  );
};
