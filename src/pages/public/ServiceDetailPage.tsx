import React, { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Clock, Drum, ShieldAlert } from 'lucide-react';
import { useOrganization } from '../../contexts/OrganizationContext';
import { formatPesewasToGHS } from '../../utils/finance';
import { EmptyState } from '../../components/ui/EmptyState';

export const ServiceDetailPage: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const { services } = useOrganization();
  const navigate = useNavigate();

  const service = services.find((s) => s.slug === slug);
  const [selectedPkgId, setSelectedPkgId] = useState<string>(
    service?.packages?.[0]?.id || ''
  );

  if (!service) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-16">
        <EmptyState
          icon={Drum}
          title="Service not found or unpublished"
          description="This performance service may have been archived or is not currently published."
          action={
            <Link
              to="/services"
              className="rounded-lg bg-[#006D77] px-4 py-2 text-xs font-semibold text-white"
            >
              Back to Services
            </Link>
          }
        />
      </div>
    );
  }

  const packages = service.packages || [];
  const activePkg = packages.find((p) => p.id === selectedPkgId) || packages[0] || null;
  const effectivePricePesewas = activePkg
    ? activePkg.price_pesewas + activePkg.additional_charge_pesewas
    : service.base_price_pesewas ?? 0;
  const hasValidPrice = effectivePricePesewas > 0;

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-12 space-y-10">
      <Link
        to="/services"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#006D77] hover:underline"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        All Performance Services
      </Link>

      <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
        <div className="lg:col-span-7 space-y-6">
          <div className="aspect-[16/10] w-full overflow-hidden rounded-2xl border border-slate-200 bg-[#F1F8F7]">
            {service.cover_image_url ? (
              <img
                src={service.cover_image_url}
                alt={service.name}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full flex-col items-center justify-center p-8 text-center">
                <Drum className="h-12 w-12 text-[#006D77]/50" aria-hidden="true" />
                <p className="mt-3 text-sm font-semibold text-slate-600">{service.category}</p>
              </div>
            )}
          </div>

          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-[#00B894]">
              {service.category}
              {service.duration_label ? ` · ${service.duration_label}` : ''}
            </p>
            <h1 className="mt-2 text-3xl font-extrabold text-slate-900">{service.name}</h1>
            <p className="mt-4 text-sm leading-relaxed text-slate-700 whitespace-pre-line">
              {service.description}
            </p>
          </div>

          {Array.isArray(service.inclusions) && service.inclusions.length > 0 && (
            <div className="rounded-xl border border-slate-200 p-6">
              <h2 className="text-base font-bold text-slate-900">What Is Included</h2>
              <ul className="mt-3 space-y-2">
                {service.inclusions.map((inc, idx) => (
                  <li key={idx} className="flex items-start gap-2.5 text-sm text-slate-700">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-[#00B894] mt-0.5" aria-hidden="true" />
                    <span>{inc}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {Array.isArray(service.requirements) && service.requirements.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-[#F1F8F7]/60 p-6">
              <h2 className="text-base font-bold text-slate-900">Venue & Event Requirements</h2>
              <ul className="mt-3 space-y-2 list-disc list-inside text-sm text-slate-700">
                {service.requirements.map((req, idx) => (
                  <li key={idx}>{req}</li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <aside className="lg:col-span-5">
          <div className="sticky top-24 rounded-2xl border border-slate-200 bg-white p-6 space-y-6">
            <div>
              <p className="text-xs font-medium text-slate-500">Published Service Rate</p>
              <p className="mt-1 text-3xl font-extrabold text-[#006D77] tabular-nums">
                {hasValidPrice ? formatPesewasToGHS(effectivePricePesewas) : 'Enquiry Required'}
              </p>
              {activePkg?.additional_charge_pesewas ? (
                <p className="mt-1 text-xs text-slate-500 tabular-nums">
                  Includes {formatPesewasToGHS(activePkg.price_pesewas)} base +{' '}
                  {formatPesewasToGHS(activePkg.additional_charge_pesewas)}{' '}
                  ({activePkg.additional_charge_label || 'additional charge'})
                </p>
              ) : null}
            </div>

            {packages.length > 0 && (
              <div className="space-y-2.5">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-700">
                  Select Package Tier
                </p>
                {packages.map((pkg) => {
                  const selected = (activePkg?.id || '') === pkg.id;
                  return (
                    <button
                      key={pkg.id}
                      type="button"
                      onClick={() => setSelectedPkgId(pkg.id)}
                      className={`w-full rounded-xl border p-4 text-left transition-colors ${
                        selected
                          ? 'border-[#006D77] bg-[#F1F8F7]'
                          : 'border-slate-200 bg-white hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-slate-900">{pkg.name}</span>
                        <span className="text-sm font-extrabold text-[#006D77] tabular-nums">
                          {formatPesewasToGHS(pkg.price_pesewas + pkg.additional_charge_pesewas)}
                        </span>
                      </div>
                      {pkg.duration_label && (
                        <p className="mt-1 flex items-center gap-1 text-xs text-slate-500">
                          <Clock className="h-3 w-3" aria-hidden="true" />
                          <span>{pkg.duration_label}</span>
                        </p>
                      )}
                      {pkg.description && (
                        <p className="mt-1.5 text-xs text-slate-600">{pkg.description}</p>
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            {service.booking_restrictions && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900 flex items-start gap-2">
                <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5 text-amber-700" aria-hidden="true" />
                <span>{service.booking_restrictions}</span>
              </div>
            )}

            {hasValidPrice ? (
              <button
                type="button"
                onClick={() =>
                  navigate(
                    `/book?service=${encodeURIComponent(service.id)}${
                      activePkg ? `&package=${encodeURIComponent(activePkg.id)}` : ''
                    }`
                  )
                }
                className="w-full rounded-lg bg-[#006D77] py-3 text-sm font-bold text-white hover:bg-[#005861] transition-colors"
              >
                Book This Performance
              </button>
            ) : (
              <div className="space-y-3">
                <p className="text-xs text-slate-600">
                  Online payment is unavailable because pricing has not been published for this service yet.
                </p>
                <Link
                  to="/contact"
                  className="block w-full rounded-lg border border-[#006D77] py-2.5 text-center text-sm font-semibold text-[#006D77] hover:bg-[#F1F8F7]"
                >
                  Request Custom Quote
                </Link>
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
};
