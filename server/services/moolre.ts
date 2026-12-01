import crypto from 'node:crypto';
import { formatPesewasForMoolre } from '../../src/utils/finance';
import { normalizeGhanaPhone } from '../../src/utils/bookingValidation';
import { normalizeMoolreNetwork } from '../../src/utils/memberContributions';

export type MoolreChannel = 'MTN' | 'TELECEL' | 'AT' | 'VODAFONE' | 'AIRTELTIGO';

export function getMoolreConfigStatus() {
  const missing: string[] = [];
  if (!process.env.MOOLRE_API_USER) missing.push('MOOLRE_API_USER');
  if (!process.env.MOOLRE_API_PUBKEY) missing.push('MOOLRE_API_PUBKEY');
  if (!process.env.MOOLRE_ACCOUNT_NUMBER) missing.push('MOOLRE_ACCOUNT_NUMBER');
  if (!process.env.MOOLRE_WEBHOOK_SECRET) missing.push('MOOLRE_WEBHOOK_SECRET');
  return {
    configured: missing.length === 0,
    missing,
    sandbox: process.env.MOOLRE_SANDBOX === 'true',
  };
}

function getMoolreBaseUrl(): string {
  return process.env.MOOLRE_SANDBOX === 'true'
    ? 'https://sandbox.moolre.com'
    : 'https://api.moolre.com';
}

export function doesMoolreResponseRequireOtp(data?: Record<string, unknown>): boolean {
  if (!data) return false;
  const code = String(data.code || '').toUpperCase();
  const message = String(data.message || '').toLowerCase();
  return code === 'TP14' || message.includes('otp');
}

export function verifyMoolreWebhookSignature(rawBody: Buffer, signatureHeader: string | undefined): boolean {
  const secret = process.env.MOOLRE_WEBHOOK_SECRET;
  if (!secret || !signatureHeader) return false;
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  const provided = signatureHeader.replace(/^sha256=/i, '').trim();
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(provided, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function initiateMoolreCollection(params: {
  payerPhone: string;
  channel: MoolreChannel;
  amountPesewas: number;
  externalRef: string;
  currency?: string;
  reference?: string;
  otpCode?: string;
}): Promise<{
  ok: boolean;
  statusCode: number;
  data?: Record<string, unknown>;
  error?: string;
}> {
  const status = getMoolreConfigStatus();
  if (!status.configured) {
    return {
      ok: false,
      statusCode: 503,
      error: `Moolre payment gateway is not configured. Missing server environment variables: ${status.missing.join(', ')}`,
    };
  }

  const normalized = normalizeGhanaPhone(params.payerPhone);
  if (!normalized) {
    return {
      ok: false,
      statusCode: 400,
      error: 'Invalid Ghana Mobile Money phone number.',
    };
  }

  const endpoint = `${getMoolreBaseUrl()}/open/transact/payment`;
  const apiChannel = normalizeMoolreNetwork(params.channel);
  const payload: Record<string, unknown> = {
    type: 1,
    channel: apiChannel,
    currency: params.currency || 'GHS',
    payer: normalized.local,
    amount: formatPesewasForMoolre(params.amountPesewas),
    externalref: params.externalRef,
    accountnumber: process.env.MOOLRE_ACCOUNT_NUMBER,
  };

  if (params.reference) {
    payload.reference = params.reference;
  }
  if (params.otpCode && params.otpCode.trim()) {
    payload.otpcode = params.otpCode.trim();
  }

  const idempotencyKey =
    params.otpCode && params.otpCode.trim()
      ? `${params.externalRef}-otp-${params.otpCode.trim().slice(0, 8)}`
      : params.externalRef;

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-API-USER': process.env.MOOLRE_API_USER as string,
        'X-API-PUBKEY': process.env.MOOLRE_API_PUBKEY as string,
        'Idempotency-Key': idempotencyKey,
      },
      body: JSON.stringify(payload),
    });

    const json = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    if (!response.ok) {
      return {
        ok: false,
        statusCode: response.status,
        data: json,
        error: String(json.message || 'Moolre API rejected the payment initiation request.'),
      };
    }

    return {
      ok: true,
      statusCode: response.status,
      data: json,
    };
  } catch (err) {
    return {
      ok: false,
      statusCode: 502,
      error: err instanceof Error ? err.message : 'Unable to reach Moolre payment gateway.',
    };
  }
}

export async function queryMoolreTransactionStatus(externalRef: string): Promise<{
  ok: boolean;
  data?: Record<string, unknown>;
  error?: string;
}> {
  const status = getMoolreConfigStatus();
  if (!status.configured) {
    return {
      ok: false,
      error: `Moolre credentials missing: ${status.missing.join(', ')}`,
    };
  }

  const endpoint = `${getMoolreBaseUrl()}/open/transact/status`;
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-API-USER': process.env.MOOLRE_API_USER as string,
        'X-API-PUBKEY': process.env.MOOLRE_API_PUBKEY as string,
      },
      body: JSON.stringify({
        type: 1,
        idtype: 1,
        id: externalRef,
        accountnumber: process.env.MOOLRE_ACCOUNT_NUMBER,
      }),
    });

    const json = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    if (!response.ok) {
      return {
        ok: false,
        data: json,
        error: String(json.message || 'Moolre status check failed.'),
      };
    }
    return { ok: true, data: json };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Network error checking Moolre transaction status.',
    };
  }
}
