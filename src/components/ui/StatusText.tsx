import React from 'react';
import { AlertCircle, CheckCircle2, Clock, XCircle } from 'lucide-react';

export const StatusText: React.FC<{ status: string }> = ({ status }) => {
  const s = status.toLowerCase();

  if (
    s === 'paid' ||
    s === 'confirmed' ||
    s === 'completed' ||
    s === 'active' ||
    s === 'published' ||
    s === 'present' ||
    s === 'sent' ||
    s === 'delivered' ||
    s === 'refunded'
  ) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#006D77]">
        <CheckCircle2 className="h-3.5 w-3.5 text-[#00B894]" aria-hidden="true" />
        <span>{status}</span>
      </span>
    );
  }

  if (
    s === 'pending' ||
    s === 'pending admin review' ||
    s === 'awaiting payment' ||
    s === 'refund pending' ||
    s === 'scheduled' ||
    s === 'in progress' ||
    s === 'late' ||
    s === 'draft' ||
    s === 'queued'
  ) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700">
        <Clock className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
        <span>{status}</span>
      </span>
    );
  }

  if (
    s === 'failed' ||
    s === 'rejected' ||
    s === 'cancelled' ||
    s === 'suspended' ||
    s === 'absent' ||
    s === 'unpaid'
  ) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-700">
        <XCircle className="h-3.5 w-3.5 text-rose-600" aria-hidden="true" />
        <span>{status}</span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600">
      <AlertCircle className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
      <span>{status}</span>
    </span>
  );
};
