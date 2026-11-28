import React, { useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Music } from 'lucide-react';
import { useOrganization } from '../../contexts/OrganizationContext';
import { apiRequest } from '../../lib/api';
import { formatPesewasToGHS } from '../../utils/finance';
import { validateBookingDraft } from '../../utils/bookingValidation';
import { EmptyState } from '../../components/ui/EmptyState';

export const BookPerformancePage: React.FC = () => {
  const { services, settings } = useOrganization();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();

  const prefill = (location.state as { prefill?: Record<string, unknown> } | null)?.prefill;

  const [customerName, setCustomerName] = useState(String(prefill?.customerName || ''));
  const [customerPhone, setCustomerPhone] = useState(String(prefill?.customerPhone || ''));
  const [customerEmail, setCustomerEmail] = useState(String(prefill?.customerEmail || ''));
  const [eventType, setEventType] = useState(String(prefill?.eventType || ''));
  const [serviceId, setServiceId] = useState(
    String(prefill?.serviceId || searchParams.get('service') || services[0]?.id || '')
  );
  const [packageId, setPackageId] = useState(
    String(prefill?.packageId || searchParams.get('package') || '')
  );
  const [eventDate, setEventDate] = useState(String(prefill?.eventDate || ''));
  const [eventTime, setEventTime] = useState(String(prefill?.eventTime || ''));
  const [venue, setVenue] = useState(String(prefill?.venue || ''));
  const [townCity, setTownCity] = useState(String(prefill?.townCity || ''));
  const [expectedAudienceSize, setExpectedAudienceSize] = useState(
    prefill?.expectedAudienceSize ? String(prefill.expectedAudienceSize) : ''
  );
  const [additionalRequests, setAdditionalRequests] = useState(
    String(prefill?.additionalRequests || '')
  );

  const [showPreview, setShowPreview] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const selectedService = useMemo(
    () => services.find((s) => s.id === serviceId) || null,
    [services, serviceId]
  );

  const availablePackages = useMemo(
    () => selectedService?.packages || [],
    [selectedService]
  );

  const selectedPackage = useMemo(
    () => availablePackages.find((p) => p.id === packageId) || null,
    [availablePackages, packageId]
  );

  const pricePesewas = selectedPackage
    ? selectedPackage.price_pesewas
    : selectedService?.base_price_pesewas ?? 0;
  const additionalChargePesewas = selectedPackage ? selectedPackage.additional_charge_pesewas : 0;
  const totalPesewas = pricePesewas + additionalChargePesewas;
  const hasValidPrice = totalPesewas > 0;

  const handleReviewBooking = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    const validation = validateBookingDraft(
      {
        customerName,
        customerPhone,
        customerEmail: customerEmail || undefined,
        eventType,
        serviceId,
        packageId: packageId || undefined,
        eventDate,
        eventTime,
        venue,
        townCity,
        expectedAudienceSize: expectedAudienceSize ? Number(expectedAudienceSize) : undefined,
        additionalRequests: additionalRequests || undefined,
      },
      {
        requireEmail: Boolean(settings?.require_customer_email),
        requireAudienceSize: Boolean(settings?.require_audience_size),
        minLeadDays: Number(settings?.booking_lead_days ?? 3),
      }
    );

    setFieldErrors(validation.errors);
    if (!validation.valid) return;

    if (!hasValidPrice) {
      setSubmitError(
        'The selected service has no published online price. Please choose a priced package or contact the band office.'
      );
      return;
    }

    setShowPreview(true);
  };

  const handleProceedToPayment = async () => {
    setSubmitting(true);
    setSubmitError(null);
    try {
      const res = await apiRequest<{ booking: { booking_reference: string } }>('/api/public/bookings', {
        method: 'POST',
        body: {
          customerName,
          customerPhone,
          customerEmail: customerEmail || undefined,
          eventType,
          serviceId,
          packageId: packageId || undefined,
          eventDate,
          eventTime,
          venue,
          townCity,
          expectedAudienceSize: expectedAudienceSize ? Number(expectedAudienceSize) : undefined,
          additionalRequests: additionalRequests || undefined,
          source: 'web',
        },
      });
      navigate(`/booking/payment?ref=${encodeURIComponent(res.booking.booking_reference)}`);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to submit booking.');
      setShowPreview(false);
    } finally {
      setSubmitting(false);
    }
  };

  if (services.length === 0) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-16">
        <EmptyState
          icon={Music}
          title="No bookable performances published yet"
          description="Booking opens automatically once administrators publish performance services and official rates in Supabase."
          action={
            <Link
              to="/contact"
              className="rounded-lg bg-[#006D77] px-4 py-2 text-xs font-semibold text-white"
            >
              Contact Band Office
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 py-14 space-y-8">
      <header className="border-b border-slate-200 pb-6">
        <p className="text-xs font-bold uppercase tracking-widest text-[#00B894]">
          No Account Required
        </p>
        <h1 className="mt-2 text-3xl font-extrabold text-slate-900">
          Book a Cultural Performance
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-slate-600">
          Complete your event details, verify the exact published total, and authorize payment via Moolre Mobile Money to place your request in our review queue.
        </p>
      </header>

      {submitError && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {submitError}
        </div>
      )}

      {!showPreview ? (
        <form onSubmit={handleReviewBooking} noValidate className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="lg:col-span-8 space-y-6 rounded-2xl border border-slate-200 bg-white p-6">
            <h2 className="text-base font-bold text-slate-900">1. Client & Event Details</h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="bk-name" className="block text-xs font-semibold text-slate-700">
                  Full Name *
                </label>
                <input
                  id="bk-name"
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#006D77] focus:outline-none"
                />
                {fieldErrors.customerName && (
                  <p className="mt-1 text-xs text-rose-600">{fieldErrors.customerName}</p>
                )}
              </div>

              <div>
                <label htmlFor="bk-phone" className="block text-xs font-semibold text-slate-700">
                  Phone Number (Ghana) *
                </label>
                <input
                  id="bk-phone"
                  type="tel"
                  placeholder="024XXXXXXX"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-[#006D77] focus:outline-none"
                />
                {fieldErrors.customerPhone && (
                  <p className="mt-1 text-xs text-rose-600">{fieldErrors.customerPhone}</p>
                )}
              </div>

              <div>
                <label htmlFor="bk-email" className="block text-xs font-semibold text-slate-700">
                  Email Address {settings?.require_customer_email ? '*' : '(Optional)'}
                </label>
                <input
                  id="bk-email"
                  type="email"
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#006D77] focus:outline-none"
                />
                {fieldErrors.customerEmail && (
                  <p className="mt-1 text-xs text-rose-600">{fieldErrors.customerEmail}</p>
                )}
              </div>

              <div>
                <label htmlFor="bk-type" className="block text-xs font-semibold text-slate-700">
                  Event Type *
                </label>
                <input
                  id="bk-type"
                  type="text"
                  placeholder="Traditional Wedding, Durbar, Funeral, Festival..."
                  value={eventType}
                  onChange={(e) => setEventType(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#006D77] focus:outline-none"
                />
                {fieldErrors.eventType && (
                  <p className="mt-1 text-xs text-rose-600">{fieldErrors.eventType}</p>
                )}
              </div>
            </div>

            <div className="border-t border-slate-100 pt-5 space-y-4">
              <h2 className="text-base font-bold text-slate-900">2. Service & Package</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="bk-service" className="block text-xs font-semibold text-slate-700">
                    Performance Service *
                  </label>
                  <select
                    id="bk-service"
                    value={serviceId}
                    onChange={(e) => {
                      setServiceId(e.target.value);
                      setPackageId('');
                    }}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[#006D77] focus:outline-none"
                  >
                    <option value="">Select a performance service...</option>
                    {services.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                  {fieldErrors.serviceId && (
                    <p className="mt-1 text-xs text-rose-600">{fieldErrors.serviceId}</p>
                  )}
                </div>

                {availablePackages.length > 0 && (
                  <div>
                    <label htmlFor="bk-package" className="block text-xs font-semibold text-slate-700">
                      Package Tier
                    </label>
                    <select
                      id="bk-package"
                      value={packageId}
                      onChange={(e) => setPackageId(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[#006D77] focus:outline-none"
                    >
                      <option value="">Standard / Base Service</option>
                      {availablePackages.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} — {formatPesewasToGHS(p.price_pesewas + p.additional_charge_pesewas)}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            </div>

            <div className="border-t border-slate-100 pt-5 space-y-4">
              <h2 className="text-base font-bold text-slate-900">3. Date, Time & Venue</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="bk-date" className="block text-xs font-semibold text-slate-700">
                    Event Date *
                  </label>
                  <input
                    id="bk-date"
                    type="date"
                    value={eventDate}
                    onChange={(e) => setEventDate(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-[#006D77] focus:outline-none"
                  />
                  {fieldErrors.eventDate && (
                    <p className="mt-1 text-xs text-rose-600">{fieldErrors.eventDate}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="bk-time" className="block text-xs font-semibold text-slate-700">
                    Start Time *
                  </label>
                  <input
                    id="bk-time"
                    type="time"
                    value={eventTime}
                    onChange={(e) => setEventTime(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-[#006D77] focus:outline-none"
                  />
                  {fieldErrors.eventTime && (
                    <p className="mt-1 text-xs text-rose-600">{fieldErrors.eventTime}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="bk-venue" className="block text-xs font-semibold text-slate-700">
                    Venue / Street Location *
                  </label>
                  <input
                    id="bk-venue"
                    type="text"
                    value={venue}
                    onChange={(e) => setVenue(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#006D77] focus:outline-none"
                  />
                  {fieldErrors.venue && (
                    <p className="mt-1 text-xs text-rose-600">{fieldErrors.venue}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="bk-city" className="block text-xs font-semibold text-slate-700">
                    Town / City *
                  </label>
                  <input
                    id="bk-city"
                    type="text"
                    value={townCity}
                    onChange={(e) => setTownCity(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#006D77] focus:outline-none"
                  />
                  {fieldErrors.townCity && (
                    <p className="mt-1 text-xs text-rose-600">{fieldErrors.townCity}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="bk-audience" className="block text-xs font-semibold text-slate-700">
                    Expected Audience Size {settings?.require_audience_size ? '*' : '(Optional)'}
                  </label>
                  <input
                    id="bk-audience"
                    type="number"
                    min={1}
                    value={expectedAudienceSize}
                    onChange={(e) => setExpectedAudienceSize(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums focus:border-[#006D77] focus:outline-none"
                  />
                  {fieldErrors.expectedAudienceSize && (
                    <p className="mt-1 text-xs text-rose-600">{fieldErrors.expectedAudienceSize}</p>
                  )}
                </div>
              </div>

              <div>
                <label htmlFor="bk-notes" className="block text-xs font-semibold text-slate-700">
                  Additional Requests / Cultural Instructions
                </label>
                <textarea
                  id="bk-notes"
                  rows={3}
                  value={additionalRequests}
                  onChange={(e) => setAdditionalRequests(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-[#006D77] focus:outline-none"
                />
              </div>
            </div>
          </div>

          <aside className="lg:col-span-4">
            <div className="sticky top-24 rounded-2xl border border-slate-200 bg-[#F1F8F7]/80 p-6 space-y-5">
              <h2 className="text-base font-bold text-slate-900">Booking Summary</h2>
              {selectedService ? (
                <div className="space-y-3 text-sm">
                  <div>
                    <p className="font-bold text-[#006D77]">{selectedService.name}</p>
                    {selectedPackage && (
                      <p className="text-xs text-slate-600">Package: {selectedPackage.name}</p>
                    )}
                  </div>
                  <div className="border-t border-slate-200 pt-3 space-y-1.5 text-xs">
                    <div className="flex justify-between">
                      <span className="text-slate-600">Service Rate</span>
                      <span className="font-semibold tabular-nums">
                        {pricePesewas > 0 ? formatPesewasToGHS(pricePesewas) : 'Not priced'}
                      </span>
                    </div>
                    {additionalChargePesewas > 0 && (
                      <div className="flex justify-between">
                        <span className="text-slate-600">
                          {selectedPackage?.additional_charge_label || 'Additional Charge'}
                        </span>
                        <span className="font-semibold tabular-nums">
                          {formatPesewasToGHS(additionalChargePesewas)}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-extrabold text-[#006D77]">
                      <span>Total Payable</span>
                      <span className="tabular-nums">
                        {hasValidPrice ? formatPesewasToGHS(totalPesewas) : 'Enquiry Required'}
                      </span>
                    </div>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-slate-500">Select a service to see published pricing.</p>
              )}

              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#006D77] py-3 text-sm font-bold text-white hover:bg-[#005861] transition-colors"
              >
                Review Booking Preview
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </aside>
        </form>
      ) : (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 max-w-2xl space-y-6">
          <div className="flex items-center gap-2 text-[#006D77]">
            <CheckCircle2 className="h-5 w-5 text-[#00B894]" aria-hidden="true" />
            <h2 className="text-lg font-extrabold">Confirm Your Booking Details</h2>
          </div>

          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm border-y border-slate-200 py-5">
            <div>
              <dt className="text-xs text-slate-500">Customer</dt>
              <dd className="font-semibold text-slate-900">{customerName}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Phone</dt>
              <dd className="font-semibold text-slate-900 tabular-nums">{customerPhone}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Service & Package</dt>
              <dd className="font-semibold text-slate-900">
                {selectedService?.name}
                {selectedPackage ? ` — ${selectedPackage.name}` : ''}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Schedule</dt>
              <dd className="font-semibold text-slate-900 tabular-nums">
                {eventDate} at {eventTime}
              </dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-xs text-slate-500">Venue & Location</dt>
              <dd className="font-semibold text-slate-900">
                {venue}, {townCity}
              </dd>
            </div>
            <div className="sm:col-span-2 flex items-center justify-between bg-[#F1F8F7] rounded-xl p-4">
              <dt className="text-sm font-bold text-slate-900">Total Amount Payable</dt>
              <dd className="text-xl font-extrabold text-[#006D77] tabular-nums">
                {formatPesewasToGHS(totalPesewas)}
              </dd>
            </div>
          </dl>

          <p className="text-xs text-slate-600 leading-relaxed">
            Your booking enters the Efadzinam administration review queue automatically once Moolre Mobile Money payment is verified.
          </p>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => setShowPreview(false)}
              disabled={submitting}
              className="rounded-lg border border-slate-200 px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Edit Details
            </button>
            <button
              type="button"
              onClick={handleProceedToPayment}
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-lg bg-[#00B894] px-6 py-2.5 text-sm font-bold text-white hover:bg-[#009c7d] disabled:opacity-60"
            >
              {submitting ? 'Preparing Checkout...' : 'Continue to Moolre Payment'}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
