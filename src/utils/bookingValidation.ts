export interface BookingDraftInput {
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  eventType: string;
  serviceId: string;
  packageId?: string;
  eventDate: string;
  eventTime: string;
  venue: string;
  townCity: string;
  expectedAudienceSize?: number;
  additionalRequests?: string;
}

export interface ValidationResult {
  valid: boolean;
  errors: Record<string, string>;
  normalizedPhone?: string;
}

/**
 * Normalizes Ghana phone numbers into E.164 (+233XXXXXXXXX) or Moolre local (0XXXXXXXXX).
 */
export function normalizeGhanaPhone(rawPhone: string): { e164: string; local: string } | null {
  const digits = rawPhone.replace(/[^\d+]/g, '');
  let nationalNineDigits = '';

  if (/^\+233[235]\d{8}$/.test(digits)) {
    nationalNineDigits = digits.slice(4);
  } else if (/^233[235]\d{8}$/.test(digits)) {
    nationalNineDigits = digits.slice(3);
  } else if (/^0[235]\d{8}$/.test(digits)) {
    nationalNineDigits = digits.slice(1);
  } else {
    return null;
  }

  return {
    e164: `+233${nationalNineDigits}`,
    local: `0${nationalNineDigits}`,
  };
}

export function validateBookingDraft(
  input: BookingDraftInput,
  options: {
    requireEmail?: boolean;
    requireAudienceSize?: boolean;
    minLeadDays?: number;
    referenceDate?: Date;
  } = {}
): ValidationResult {
  const errors: Record<string, string> = {};
  const minLeadDays = options.minLeadDays ?? 0;
  const now = options.referenceDate ?? new Date();

  if (!input.customerName || input.customerName.trim().length < 2) {
    errors.customerName = 'Full name is required (minimum 2 characters).';
  }

  const normalized = normalizeGhanaPhone(input.customerPhone || '');
  if (!normalized) {
    errors.customerPhone = 'Enter a valid Ghana phone number (e.g. 0241234567 or +233241234567).';
  }

  if (options.requireEmail && (!input.customerEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.customerEmail.trim()))) {
    errors.customerEmail = 'A valid email address is required by organization policy.';
  } else if (input.customerEmail && input.customerEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.customerEmail.trim())) {
    errors.customerEmail = 'Enter a valid email address.';
  }

  if (!input.eventType || input.eventType.trim().length < 2) {
    errors.eventType = 'Event type is required.';
  }

  if (!input.serviceId || input.serviceId.trim().length === 0) {
    errors.serviceId = 'Please select a performance service.';
  }

  if (!input.eventDate || !/^\d{4}-\d{2}-\d{2}$/.test(input.eventDate)) {
    errors.eventDate = 'Valid event date (YYYY-MM-DD) is required.';
  } else {
    const todayMidnight = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const eventDateObj = new Date(`${input.eventDate}T00:00:00Z`);
    const diffDays = Math.floor((eventDateObj.getTime() - todayMidnight.getTime()) / (1000 * 60 * 60 * 24));
    if (Number.isNaN(eventDateObj.getTime())) {
      errors.eventDate = 'Invalid calendar date.';
    } else if (diffDays < minLeadDays) {
      errors.eventDate = minLeadDays === 0
        ? 'Event date cannot be in the past.'
        : `Bookings require at least ${minLeadDays} day(s) advance notice.`;
    }
  }

  if (!input.eventTime || !/^\d{2}:\d{2}/.test(input.eventTime)) {
    errors.eventTime = 'Event start time is required.';
  }

  if (!input.venue || input.venue.trim().length < 2) {
    errors.venue = 'Event venue or location is required.';
  }

  if (!input.townCity || input.townCity.trim().length < 2) {
    errors.townCity = 'Town or city is required.';
  }

  if (options.requireAudienceSize && (!input.expectedAudienceSize || input.expectedAudienceSize <= 0)) {
    errors.expectedAudienceSize = 'Expected audience size is required.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    normalizedPhone: normalized?.e164,
  };
}

export interface MoolreWebhookPayload {
  status?: number;
  code?: string;
  message?: string;
  event_id?: string;
  event?: string;
  data?: {
    txstatus?: number;
    externalref?: string;
    transactionid?: string | null;
    thirdpartyref?: string;
    amount?: string;
    value?: string;
    payer?: string;
    payernetwork?: string;
    payername?: string;
    reason?: string;
  };
}

export function interpretMoolrePaymentOutcome(
  payload: MoolreWebhookPayload,
  expectedAmountPesewas: number
): {
  outcome: 'paid' | 'failed' | 'pending';
  reason?: string;
} {
  const code = payload.code;
  const txstatus = payload.data?.txstatus;
  const status = payload.status;

  if (code === 'P01' && status === 1 && txstatus === 1) {
    const paidPesewas = Math.round(Number(payload.data?.value ?? payload.data?.amount ?? '0') * 100);
    if (!Number.isFinite(paidPesewas) || paidPesewas < expectedAmountPesewas) {
      return {
        outcome: 'failed',
        reason: `Verified payment amount (${paidPesewas} pesewas) does not cover required booking total (${expectedAmountPesewas} pesewas).`,
      };
    }
    return { outcome: 'paid' };
  }

  if (code === 'P02' || txstatus === 2 || status === 0) {
    return {
      outcome: 'failed',
      reason: payload.data?.reason || payload.message || 'Transaction failed or was declined.',
    };
  }

  return { outcome: 'pending' };
}
