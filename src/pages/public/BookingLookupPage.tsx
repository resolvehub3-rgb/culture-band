import React, { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Mail, MapPin, Phone, Search } from 'lucide-react';
import { useOrganization } from '../../contexts/OrganizationContext';
import { apiRequest } from '../../lib/api';
import { formatPesewasToGHS } from '../../utils/finance';
import { StatusText } from '../../components/ui/StatusText';

interface LookupBookingResult {
  booking: {
    booking_reference: string;
    customer_name: string;
    customer_phone: string;
    event_type: string;
    service_name_snapshot: string;
    package_name_snapshot: string | null;
    event_date: string;
    event_time: string;
    venue: string;
    town_city: string;
    total_amount_pesewas: number;
    payment_status: string;
    booking_status: string;
    rejection_reason: string | null;
  };
  payments: Array<{
    external_ref: string;
    moolre_transaction_id: string | null;
    payer_network: string;
    amount_pesewas: number;
    status: string;
    verified_at: string | null;
  }>;
}

export const BookingLookupPage: React.FC = () => {
  const { reference } = useParams<{ reference?: string }>();
  const { organization, settings } = useOrganization();

  const [bookingRef, setBookingRef] = useState(reference || '');
  const [phoneLast4, setPhoneLast4] = useState('');
  const [result, setResult] = useState<LookupBookingResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setResult(null);
    setLoading(true);
    try {
      const res = await apiRequest<LookupBookingResult>('/api/public/bookings/lookup', {
        method: 'POST',
        body: {
          bookingReference: bookingRef.trim().toUpperCase(),
          phoneLast4: phoneLast4.trim(),
        },
      });
      setResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to locate booking.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-14">
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
        <div className="lg:col-span-5 space-y-6">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-[#00B894]">
              Reach Our Secretariat
            </p>
            <h1 className="mt-2 text-3xl font-extrabold text-slate-900">
              Contact & Booking Lookup
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Contact {organization.name} ({organization.tagline || 'Amenuveve'}) directly or verify your performance booking and Moolre payment status.
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-[#F1F8F7]/60 p-6 space-y-4 text-sm text-slate-700">
            <div className="flex items-start gap-3">
              <Phone className="h-4 w-4 text-[#006D77] mt-1 shrink-0" aria-hidden="true" />
              <div>
                <p className="text-xs font-semibold text-slate-500">Official Phone</p>
                <p className="font-semibold tabular-nums">
                  {settings?.contact_phone || 'Not configured yet in Organization Settings'}
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Mail className="h-4 w-4 text-[#006D77] mt-1 shrink-0" aria-hidden="true" />
              <div>
                <p className="text-xs font-semibold text-slate-500">Email</p>
                <p className="font-semibold">
                  {settings?.contact_email || 'Not configured yet in Organization Settings'}
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <MapPin className="h-4 w-4 text-[#006D77] mt-1 shrink-0" aria-hidden="true" />
              <div>
                <p className="text-xs font-semibold text-slate-500">Location</p>
                <p className="font-semibold">
                  {settings?.contact_address || settings?.city || 'Location awaiting configuration'}
                  {settings?.region ? `, ${settings.region}` : ''}
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-7 space-y-6">
          <form
            onSubmit={handleLookup}
            className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4"
          >
            <h2 className="text-lg font-bold text-slate-900">Verify Booking Progress</h2>
            <p className="text-xs text-slate-500">
              Enter your booking reference and the last 4 digits of the phone number used when booking.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="lk-ref" className="block text-xs font-semibold text-slate-700">
                  Booking Reference *
                </label>
                <input
                  id="lk-ref"
                  type="text"
                  placeholder="EBB-XXXXXX-XXXX"
                  value={bookingRef}
                  onChange={(e) => setBookingRef(e.target.value.toUpperCase())}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono uppercase focus:border-[#006D77] focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="lk-last4" className="block text-xs font-semibold text-slate-700">
                  Phone Last 4 Digits *
                </label>
                <input
                  id="lk-last4"
                  type="text"
                  maxLength={4}
                  placeholder="4567"
                  value={phoneLast4}
                  onChange={(e) => setPhoneLast4(e.target.value.replace(/\D/g, ''))}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-mono tabular-nums focus:border-[#006D77] focus:outline-none"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-lg bg-[#006D77] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#005861] disabled:opacity-60"
            >
              <Search className="h-4 w-4" aria-hidden="true" />
              {loading ? 'Checking...' : 'Check Status'}
            </button>
          </form>

          {error && (
            <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
              {error}
            </div>
          )}

          {result && (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
                <div>
                  <p className="text-xs font-mono text-slate-500">{result.booking.booking_reference}</p>
                  <h3 className="text-lg font-bold text-slate-900">
                    {result.booking.service_name_snapshot}
                  </h3>
                </div>
                <div className="flex items-center gap-4">
                  <div>
                    <p className="text-[11px] text-slate-500">Payment</p>
                    <StatusText status={result.booking.payment_status} />
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500">Booking</p>
                    <StatusText status={result.booking.booking_status} />
                  </div>
                </div>
              </div>

              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <dt className="text-slate-500">Client</dt>
                  <dd className="font-semibold text-slate-900">{result.booking.customer_name}</dd>
                </div>
                <div>
                  <dt className="text-slate-500">Schedule</dt>
                  <dd className="font-semibold text-slate-900 tabular-nums">
                    {result.booking.event_date} · {result.booking.event_time}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Venue</dt>
                  <dd className="font-semibold text-slate-900">
                    {result.booking.venue}, {result.booking.town_city}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500">Total Amount</dt>
                  <dd className="font-bold text-[#006D77] tabular-nums">
                    {formatPesewasToGHS(result.booking.total_amount_pesewas)}
                  </dd>
                </div>
              </dl>

              {result.booking.rejection_reason && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
                  <strong>Note from Secretariat:</strong> {result.booking.rejection_reason}
                </div>
              )}

              {result.booking.payment_status !== 'Paid' && (
                <Link
                  to={`/booking/payment?ref=${encodeURIComponent(result.booking.booking_reference)}`}
                  className="inline-block rounded-lg bg-[#00B894] px-4 py-2 text-xs font-bold text-white hover:bg-[#009c7d]"
                >
                  Complete Payment Now
                </Link>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
