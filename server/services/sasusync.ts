import { SupabaseClient } from '@supabase/supabase-js';
import { normalizeGhanaPhone } from '../../src/utils/bookingValidation';

export function getSasuSyncConfigStatus() {
  const missing: string[] = [];
  if (!process.env.SASUSYNC_API_URL) missing.push('SASUSYNC_API_URL');
  if (!process.env.SASUSYNC_API_KEY) missing.push('SASUSYNC_API_KEY');
  if (!process.env.SASUSYNC_SENDER_ID) missing.push('SASUSYNC_SENDER_ID');
  return {
    configured: missing.length === 0,
    missing,
  };
}

export async function dispatchSasuSyncSms(
  admin: SupabaseClient,
  params: {
    organizationId: string;
    bookingId?: string | null;
    recipientPhone: string;
    recipientRole: 'customer' | 'admin';
    templateKey: string;
    messageBody: string;
  }
): Promise<{ sent: boolean; status: 'sent' | 'failed'; error?: string }> {
  const normalized = normalizeGhanaPhone(params.recipientPhone);
  const targetPhone = normalized ? normalized.e164 : params.recipientPhone.trim();

  if (!targetPhone) {
    return { sent: false, status: 'failed', error: 'Recipient phone number is empty.' };
  }

  const config = getSasuSyncConfigStatus();
  if (!config.configured) {
    const errMsg = `SasuSync SMS not configured (${config.missing.join(', ')} missing). Message logged without simulated delivery.`;
    await admin.from('sms_logs').insert({
      organization_id: params.organizationId,
      booking_id: params.bookingId ?? null,
      recipient_phone: targetPhone,
      recipient_role: params.recipientRole,
      template_key: params.templateKey,
      message_body: params.messageBody,
      provider: 'sasusync',
      status: 'failed',
      error_message: errMsg,
      attempt_count: 1,
    });
    return { sent: false, status: 'failed', error: errMsg };
  }

  try {
    const response = await fetch(process.env.SASUSYNC_API_URL as string, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${process.env.SASUSYNC_API_KEY}`,
        'X-API-Key': process.env.SASUSYNC_API_KEY as string,
      },
      body: JSON.stringify({
        sender: process.env.SASUSYNC_SENDER_ID,
        to: targetPhone,
        message: params.messageBody,
      }),
    });

    const json = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    const ok = response.ok;

    await admin.from('sms_logs').insert({
      organization_id: params.organizationId,
      booking_id: params.bookingId ?? null,
      recipient_phone: targetPhone,
      recipient_role: params.recipientRole,
      template_key: params.templateKey,
      message_body: params.messageBody,
      provider: 'sasusync',
      status: ok ? 'sent' : 'failed',
      provider_message_id: typeof json.id === 'string' ? json.id : typeof json.message_id === 'string' ? json.message_id : null,
      provider_response: json,
      error_message: ok ? null : String(json.message || json.error || `HTTP ${response.status}`),
      attempt_count: 1,
    });

    return ok
      ? { sent: true, status: 'sent' }
      : { sent: false, status: 'failed', error: String(json.message || 'SasuSync API returned an error.') };
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : 'SasuSync network failure';
    await admin.from('sms_logs').insert({
      organization_id: params.organizationId,
      booking_id: params.bookingId ?? null,
      recipient_phone: targetPhone,
      recipient_role: params.recipientRole,
      template_key: params.templateKey,
      message_body: params.messageBody,
      provider: 'sasusync',
      status: 'failed',
      error_message: errMsg,
      attempt_count: 1,
    });
    return { sent: false, status: 'failed', error: errMsg };
  }
}
