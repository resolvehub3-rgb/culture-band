import crypto from 'node:crypto';
import { Router, Request } from 'express';
import { AuthedRequest, requireAuth } from '../authMiddleware';
import { getSupabaseAdmin } from '../supabaseAdmin';
import {
  doesMoolreResponseRequireOtp,
  getMoolreConfigStatus,
  initiateMoolreCollection,
  MoolreChannel,
  queryMoolreTransactionStatus,
  verifyMoolreWebhookSignature,
} from '../services/moolre';
import { dispatchSasuSyncSms } from '../services/sasusync';
import {
  interpretMoolrePaymentOutcome,
  MoolreWebhookPayload,
} from '../../src/utils/bookingValidation';
import { formatPesewasToGHS } from '../../src/utils/finance';
import {
  buildMemberPaymentExternalRef,
  formatContributionCategoryLabel,
  normalizeMoolreNetwork,
  validateMemberPaymentInput,
} from '../../src/utils/memberContributions';

export const paymentsRouter = Router();

interface RawBodyRequest extends Request {
  rawBody?: Buffer;
}

async function applyVerifiedPaymentOutcome(params: {
  paymentId: string;
  bookingId: string | null;
  organizationId: string;
  outcome: 'paid' | 'failed' | 'pending';
  reason?: string;
  eventId?: string;
  moolreTransactionId?: string | null;
  thirdPartyRef?: string | null;
  payerName?: string | null;
  rawPayload: Record<string, unknown>;
}) {
  const admin = getSupabaseAdmin();
  if (!admin) return;

  if (params.outcome === 'paid') {
    const { data: claimedPayment } = await admin
      .from('payments')
      .update({
        status: 'Paid',
        moolre_transaction_id: params.moolreTransactionId ?? null,
        third_party_ref: params.thirdPartyRef ?? null,
        payer_name: params.payerName ?? null,
        webhook_event_id: params.eventId ?? null,
        raw_provider_response: params.rawPayload,
        verified_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq('id', params.paymentId)
      .neq('status', 'Paid')
      .select('*')
      .maybeSingle();

    if (!claimedPayment) {
      return;
    }

    const paymentPurpose = String(claimedPayment.payment_purpose || 'booking');

    if ((paymentPurpose === 'dues' || paymentPurpose === 'contribution') && claimedPayment.member_id) {
      const todayIso = new Date().toISOString().slice(0, 10);
      const receiptRef = params.moolreTransactionId || claimedPayment.external_ref;

      const { data: memberRow } = await admin
        .from('members')
        .select('id, user_id, membership_code, profiles(full_name)')
        .eq('id', claimedPayment.member_id)
        .maybeSingle();

      const profileRel = memberRow?.profiles as { full_name?: string } | Array<{ full_name?: string }> | null;
      const memberFullName =
        (Array.isArray(profileRel) ? profileRel[0]?.full_name : profileRel?.full_name) ||
        params.payerName ||
        'Band Member';

      if (paymentPurpose === 'dues') {
        const periodLabel = String(claimedPayment.purpose_label || todayIso.slice(0, 7));
        await admin.from('dues').insert({
          organization_id: params.organizationId,
          member_id: claimedPayment.member_id,
          period_label: periodLabel,
          amount_pesewas: claimedPayment.amount_pesewas,
          status: 'paid',
          paid_date: todayIso,
          receipt_number: receiptRef,
          notes: `Moolre MoMo (${claimedPayment.payer_network} · ${claimedPayment.payer_phone})`,
          recorded_by: claimedPayment.initiated_by || memberRow?.user_id || null,
        });

        await admin.from('financial_transactions').insert({
          organization_id: params.organizationId,
          transaction_type: 'dues',
          direction: 'inflow',
          amount_pesewas: claimedPayment.amount_pesewas,
          currency: claimedPayment.currency || 'GHS',
          reference_code: claimedPayment.external_ref,
          description: `Moolre membership dues (${periodLabel}) — ${memberFullName}`,
          payment_id: claimedPayment.id,
          member_id: claimedPayment.member_id,
          transaction_date: todayIso,
          recorded_by: claimedPayment.initiated_by || memberRow?.user_id || null,
        });
      } else {
        const category = String(claimedPayment.contribution_type || 'support');
        const label = String(claimedPayment.purpose_label || formatContributionCategoryLabel(category));
        await admin.from('contributions').insert({
          organization_id: params.organizationId,
          member_id: claimedPayment.member_id,
          contributor_name: memberFullName,
          contribution_type: ['donation', 'welfare', 'special_levy', 'support'].includes(category)
            ? category
            : 'support',
          amount_pesewas: claimedPayment.amount_pesewas,
          contribution_date: todayIso,
          receipt_number: receiptRef,
          notes: `${label} · Moolre MoMo (${claimedPayment.payer_network} · ${claimedPayment.payer_phone})`,
          recorded_by: claimedPayment.initiated_by || memberRow?.user_id || null,
        });

        await admin.from('financial_transactions').insert({
          organization_id: params.organizationId,
          transaction_type: 'contribution',
          direction: 'inflow',
          amount_pesewas: claimedPayment.amount_pesewas,
          currency: claimedPayment.currency || 'GHS',
          reference_code: claimedPayment.external_ref,
          description: `Moolre ${label} — ${memberFullName}`,
          payment_id: claimedPayment.id,
          member_id: claimedPayment.member_id,
          transaction_date: todayIso,
          recorded_by: claimedPayment.initiated_by || memberRow?.user_id || null,
        });
      }

      const { data: financeRoles } = await admin
        .from('roles')
        .select('id')
        .eq('organization_id', params.organizationId)
        .in('slug', ['super_admin', 'executive']);

      if (financeRoles && financeRoles.length > 0) {
        const { data: financeUsers } = await admin
          .from('user_roles')
          .select('user_id')
          .in('role_id', financeRoles.map((r) => r.id));
        const uniqueIds = Array.from(new Set((financeUsers || []).map((u) => u.user_id)));
        if (uniqueIds.length > 0) {
          await admin.from('notifications').insert(
            uniqueIds.map((uid) => ({
              organization_id: params.organizationId,
              user_id: uid,
              title:
                paymentPurpose === 'dues'
                  ? `Member Dues Paid: ${memberFullName}`
                  : `Member Contribution Paid: ${memberFullName}`,
              message: `${memberFullName} paid ${formatPesewasToGHS(claimedPayment.amount_pesewas)} via Moolre (${claimedPayment.external_ref}).`,
              category: 'finance',
              link_path: '/admin/finance',
            }))
          );
        }
      }

      return;
    }

    if (!params.bookingId) {
      return;
    }

    const { data: booking } = await admin
      .from('bookings')
      .select('*')
      .eq('id', params.bookingId)
      .single();

    if (booking && booking.payment_status !== 'Paid') {
      await admin
        .from('bookings')
        .update({
          payment_status: 'Paid',
          booking_status: 'Pending Admin Review',
          updated_at: new Date().toISOString(),
        })
        .eq('id', booking.id);

      await admin.from('booking_status_history').insert({
        organization_id: params.organizationId,
        booking_id: booking.id,
        previous_status: booking.booking_status,
        new_status: 'Pending Admin Review',
        note: `Verified Moolre payment (${params.moolreTransactionId || 'verified'}). Entered administration review queue.`,
      });

      await admin.from('financial_transactions').insert({
        organization_id: params.organizationId,
        transaction_type: 'booking_revenue',
        direction: 'inflow',
        amount_pesewas: claimedPayment.amount_pesewas,
        currency: 'GHS',
        reference_code: booking.booking_reference,
        description: `Verified Moolre booking payment for ${booking.service_name_snapshot} (${booking.customer_name})`,
        booking_id: booking.id,
        payment_id: params.paymentId,
        transaction_date: new Date().toISOString().slice(0, 10),
      });

      // Notify leadership/super admins in-app
      const { data: adminRoles } = await admin
        .from('roles')
        .select('id')
        .eq('organization_id', params.organizationId)
        .in('slug', ['super_admin', 'executive']);

      if (adminRoles && adminRoles.length > 0) {
        const { data: adminUsers } = await admin
          .from('user_roles')
          .select('user_id')
          .in(
            'role_id',
            adminRoles.map((r) => r.id)
          );
        const uniqueIds = Array.from(new Set((adminUsers || []).map((u) => u.user_id)));
        if (uniqueIds.length > 0) {
          await admin.from('notifications').insert(
            uniqueIds.map((uid) => ({
              organization_id: params.organizationId,
              user_id: uid,
              title: `New Paid Booking: ${booking.booking_reference}`,
              message: `${booking.customer_name} paid ${formatPesewasToGHS(booking.total_amount_pesewas)} for ${booking.service_name_snapshot} on ${booking.event_date}. Awaiting review.`,
              category: 'booking',
              link_path: '/admin/bookings',
            }))
          );
        }
      }

      const { data: intSettings } = await admin
        .from('integration_settings')
        .select('sms_notify_customer_payment, sms_notify_admin_review')
        .eq('organization_id', params.organizationId)
        .maybeSingle();

      if (intSettings?.sms_notify_customer_payment !== false) {
        await dispatchSasuSyncSms(admin, {
          organizationId: params.organizationId,
          bookingId: booking.id,
          recipientPhone: booking.customer_phone,
          recipientRole: 'customer',
          templateKey: 'booking_payment_verified',
          messageBody: `Efadzinam Borborbor Band: Payment of ${formatPesewasToGHS(booking.total_amount_pesewas)} received for Ref ${booking.booking_reference} (${booking.service_name_snapshot}). Your booking is now pending organizational review.`,
        });
      }

      if (intSettings?.sms_notify_admin_review !== false) {
        const { data: orgSettings } = await admin
          .from('organization_settings')
          .select('contact_phone')
          .eq('organization_id', params.organizationId)
          .maybeSingle();

        if (orgSettings?.contact_phone) {
          await dispatchSasuSyncSms(admin, {
            organizationId: params.organizationId,
            bookingId: booking.id,
            recipientPhone: orgSettings.contact_phone,
            recipientRole: 'admin',
            templateKey: 'admin_paid_booking_alert',
            messageBody: `Admin Alert: Paid booking ${booking.booking_reference} from ${booking.customer_name} for ${booking.service_name_snapshot} on ${booking.event_date} (${formatPesewasToGHS(booking.total_amount_pesewas)}) awaits review.`,
          });
        }
      }
    }
  } else if (params.outcome === 'failed') {
    await admin
      .from('payments')
      .update({
        status: 'Failed',
        webhook_event_id: params.eventId ?? null,
        raw_provider_response: params.rawPayload,
        updated_at: new Date().toISOString(),
      })
      .eq('id', params.paymentId)
      .neq('status', 'Paid');

    if (params.bookingId) {
      await admin
        .from('bookings')
        .update({
          payment_status: 'Failed',
          updated_at: new Date().toISOString(),
        })
        .eq('id', params.bookingId)
        .neq('payment_status', 'Paid');
    }
  }
}

paymentsRouter.post('/moolre/member/initiate', requireAuth, async (req: AuthedRequest, res) => {
  const admin = getSupabaseAdmin();
  if (!admin || !req.auth) {
    return res.status(503).json({ error: 'Supabase backend is not configured.' });
  }

  const moolreStatus = getMoolreConfigStatus();
  if (!moolreStatus.configured) {
    return res.status(503).json({
      error: `Moolre payment integration requires configuration (${moolreStatus.missing.join(', ')}).`,
      code: 'MOOLRE_NOT_CONFIGURED',
      configured: false,
      missing: moolreStatus.missing,
    });
  }

  const { data: memberRow } = await admin
    .from('members')
    .select('id, membership_code, organization_id')
    .eq('user_id', req.auth.userId)
    .eq('organization_id', req.auth.organizationId)
    .maybeSingle();

  if (!memberRow) {
    return res.status(403).json({
      error: 'No member record is linked to your account yet. Contact the Super Admin.',
    });
  }

  const validation = validateMemberPaymentInput({
    purpose: req.body?.purpose,
    amountGHS: req.body?.amountGHS,
    payerPhone: String(req.body?.payerPhone || ''),
    channel: req.body?.channel,
    periodLabel: req.body?.periodLabel,
    contributionType: req.body?.contributionType,
    notes: req.body?.notes,
  });

  if (!validation.valid) {
    return res.status(400).json({ error: validation.error });
  }

  const validated = validation.data;
  const otpCode = String(req.body?.otpCode || '').trim() || undefined;
  const requestedExistingRef = String(req.body?.existingExternalRef || '').trim().toUpperCase();

  let paymentRow: { id: string; external_ref: string } | null = null;

  if (otpCode && requestedExistingRef) {
    const { data: existingRow } = await admin
      .from('payments')
      .select('id, external_ref, status')
      .eq('external_ref', requestedExistingRef)
      .eq('member_id', memberRow.id)
      .maybeSingle();

    if (existingRow && existingRow.status !== 'Paid') {
      paymentRow = { id: existingRow.id, external_ref: existingRow.external_ref };
    }
  }

  const externalRef =
    paymentRow?.external_ref ||
    buildMemberPaymentExternalRef(memberRow.membership_code, crypto.randomBytes(3).toString('hex'));

  if (!paymentRow) {
    const { data: insertedRow, error: payInsertErr } = await admin
      .from('payments')
      .insert({
        organization_id: memberRow.organization_id,
        booking_id: null,
        member_id: memberRow.id,
        payment_purpose: validated.purpose,
        purpose_label: validated.notes
          ? `${validated.purposeLabel} — ${validated.notes}`
          : validated.purposeLabel,
        contribution_type: validated.purpose === 'contribution' ? validated.contributionType : null,
        initiated_by: req.auth.userId,
        provider: 'moolre',
        external_ref: externalRef,
        payer_phone: validated.payerPhoneLocal,
        payer_network: validated.channel,
        amount_pesewas: validated.amountPesewas,
        currency: 'GHS',
        status: 'Pending',
      })
      .select('id, external_ref')
      .single();

    if (payInsertErr || !insertedRow) {
      const migrationHint =
        payInsertErr?.message?.toLowerCase().includes('member_id') ||
        payInsertErr?.message?.toLowerCase().includes('booking_id')
          ? ' Apply /supabase/migrations/003_member_self_payments.sql in Supabase SQL Editor first.'
          : '';
      return res.status(500).json({
        error: `Unable to initialize payment record.${migrationHint}`,
      });
    }
    paymentRow = insertedRow;
  }

  const narration =
    validated.purpose === 'dues'
      ? `Efadzinam Dues (${validated.purposeLabel})`
      : `Efadzinam Contribution (${validated.purposeLabel})`;

  const moolreRes = await initiateMoolreCollection({
    payerPhone: validated.payerPhoneLocal,
    channel: validated.channel,
    amountPesewas: validated.amountPesewas,
    externalRef,
    currency: 'GHS',
    reference: narration.slice(0, 80),
    otpCode,
  });

  if (!moolreRes.ok) {
    await admin
      .from('payments')
      .update({
        status: 'Failed',
        raw_provider_response: moolreRes.data || { error: moolreRes.error },
        updated_at: new Date().toISOString(),
      })
      .eq('id', paymentRow.id);

    return res.status(moolreRes.statusCode || 502).json({
      error: moolreRes.error || 'Moolre payment initiation failed.',
      details: moolreRes.data,
    });
  }

  await admin
    .from('payments')
    .update({
      raw_provider_response: moolreRes.data,
      updated_at: new Date().toISOString(),
    })
    .eq('id', paymentRow.id);

  const requiresOtp = !otpCode && doesMoolreResponseRequireOtp(moolreRes.data);

  return res.json({
    externalRef,
    paymentId: paymentRow.id,
    status: 'Pending',
    requiresOtp,
    amountPesewas: validated.amountPesewas,
    payerPhone: validated.payerPhoneLocal,
    channel: validated.channel,
    message: requiresOtp
      ? String(
          moolreRes.data?.message ||
            'Moolre sent a verification OTP SMS to your phone. Enter the OTP code below to trigger the MoMo PIN prompt.'
        )
      : 'Mobile Money prompt sent to your phone. Enter your MoMo PIN on your handset to confirm payment.',
    providerMessage: moolreRes.data?.message || null,
  });
});

paymentsRouter.post('/moolre/member/verify', requireAuth, async (req: AuthedRequest, res) => {
  const admin = getSupabaseAdmin();
  if (!admin || !req.auth) {
    return res.status(503).json({ error: 'Supabase backend is not configured.' });
  }

  const externalRef = String(req.body?.externalRef || '').trim().toUpperCase();
  if (!externalRef) {
    return res.status(400).json({ error: 'Transaction external reference is required.' });
  }

  const { data: memberRow } = await admin
    .from('members')
    .select('id')
    .eq('user_id', req.auth.userId)
    .eq('organization_id', req.auth.organizationId)
    .maybeSingle();

  if (!memberRow) {
    return res.status(403).json({ error: 'No member record is linked to your account.' });
  }

  const { data: payment } = await admin
    .from('payments')
    .select('*')
    .eq('external_ref', externalRef)
    .eq('member_id', memberRow.id)
    .maybeSingle();

  if (!payment) {
    return res.status(404).json({ error: 'Payment transaction not found for your account.' });
  }

  if (payment.status === 'Paid') {
    return res.json({ status: 'Paid', verified: true, moolreTransactionId: payment.moolre_transaction_id });
  }

  const statusRes = await queryMoolreTransactionStatus(externalRef);
  if (!statusRes.ok || !statusRes.data) {
    return res.status(502).json({ error: statusRes.error || 'Unable to verify payment status with Moolre.' });
  }

  const payload = statusRes.data as MoolreWebhookPayload;
  const interpreted = interpretMoolrePaymentOutcome(payload, payment.amount_pesewas);

  await applyVerifiedPaymentOutcome({
    paymentId: payment.id,
    bookingId: null,
    organizationId: payment.organization_id,
    outcome: interpreted.outcome,
    reason: interpreted.reason,
    moolreTransactionId: payload.data?.transactionid ?? null,
    thirdPartyRef: payload.data?.thirdpartyref ?? null,
    payerName: payload.data?.payername ?? null,
    rawPayload: statusRes.data,
  });

  return res.json({
    status: interpreted.outcome === 'paid' ? 'Paid' : interpreted.outcome === 'failed' ? 'Failed' : 'Pending',
    verified: interpreted.outcome === 'paid',
    moolreTransactionId: payload.data?.transactionid ?? null,
    reason: interpreted.reason || null,
  });
});

paymentsRouter.post('/moolre/initiate', async (req, res) => {
  const admin = getSupabaseAdmin();
  if (!admin) {
    return res.status(503).json({ error: 'Supabase backend is not configured.' });
  }

  const moolreStatus = getMoolreConfigStatus();
  if (!moolreStatus.configured) {
    return res.status(503).json({
      error: `Moolre payment integration requires configuration (${moolreStatus.missing.join(', ')}).`,
      configured: false,
      missing: moolreStatus.missing,
    });
  }

  const bookingReference = String(req.body?.bookingReference || '').trim().toUpperCase();
  const payerPhone = String(req.body?.payerPhone || '').trim();
  const channel = normalizeMoolreNetwork(String(req.body?.channel || 'MTN')) as MoolreChannel;

  if (!bookingReference || !payerPhone) {
    return res.status(400).json({ error: 'Booking reference, Mobile Money number, and network channel are required.' });
  }

  const { data: booking } = await admin
    .from('bookings')
    .select('*')
    .eq('booking_reference', bookingReference)
    .maybeSingle();

  if (!booking) {
    return res.status(404).json({ error: 'Booking record not found.' });
  }

  if (booking.payment_status === 'Paid') {
    return res.status(409).json({ error: 'This booking has already been paid and verified.' });
  }

  const externalRef = `${booking.booking_reference}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

  const { data: paymentRow, error: payInsertErr } = await admin
    .from('payments')
    .insert({
      organization_id: booking.organization_id,
      booking_id: booking.id,
      provider: 'moolre',
      external_ref: externalRef,
      payer_phone: payerPhone,
      payer_network: channel,
      amount_pesewas: booking.total_amount_pesewas,
      currency: booking.currency,
      status: 'Pending',
    })
    .select()
    .single();

  if (payInsertErr || !paymentRow) {
    return res.status(500).json({ error: 'Unable to initialize payment ledger record.' });
  }

  const moolreRes = await initiateMoolreCollection({
    payerPhone,
    channel,
    amountPesewas: booking.total_amount_pesewas,
    externalRef,
    currency: booking.currency,
  });

  if (!moolreRes.ok) {
    await admin
      .from('payments')
      .update({
        status: 'Failed',
        raw_provider_response: moolreRes.data || { error: moolreRes.error },
      })
      .eq('id', paymentRow.id);

    return res.status(moolreRes.statusCode || 502).json({
      error: moolreRes.error || 'Moolre payment initiation failed.',
      details: moolreRes.data,
    });
  }

  await admin
    .from('payments')
    .update({
      raw_provider_response: moolreRes.data,
    })
    .eq('id', paymentRow.id);

  await admin
    .from('bookings')
    .update({ payment_status: 'Pending', updated_at: new Date().toISOString() })
    .eq('id', booking.id);

  res.json({
    externalRef,
    paymentId: paymentRow.id,
    status: 'Pending',
    message: 'Mobile Money authorization prompt sent to your phone. Approve the prompt, then verify status.',
    providerMessage: moolreRes.data?.message || null,
  });
});

paymentsRouter.post('/moolre/verify', async (req, res) => {
  const admin = getSupabaseAdmin();
  if (!admin) {
    return res.status(503).json({ error: 'Supabase backend is not configured.' });
  }

  const externalRef = String(req.body?.externalRef || '').trim();
  if (!externalRef) {
    return res.status(400).json({ error: 'Transaction external reference is required.' });
  }

  const { data: payment } = await admin
    .from('payments')
    .select('*, bookings(total_amount_pesewas)')
    .eq('external_ref', externalRef)
    .maybeSingle();

  if (!payment) {
    return res.status(404).json({ error: 'Payment transaction not found.' });
  }

  if (payment.status === 'Paid') {
    return res.json({ status: 'Paid', verified: true });
  }

  const statusRes = await queryMoolreTransactionStatus(externalRef);
  if (!statusRes.ok || !statusRes.data) {
    return res.status(502).json({ error: statusRes.error || 'Unable to verify payment status with Moolre.' });
  }

  const payload = statusRes.data as MoolreWebhookPayload;
  const bookingObj = Array.isArray(payment.bookings) ? payment.bookings[0] : payment.bookings;
  const expectedAmount = bookingObj?.total_amount_pesewas || payment.amount_pesewas;
  const interpreted = interpretMoolrePaymentOutcome(payload, expectedAmount);

  await applyVerifiedPaymentOutcome({
    paymentId: payment.id,
    bookingId: payment.booking_id ?? null,
    organizationId: payment.organization_id,
    outcome: interpreted.outcome,
    reason: interpreted.reason,
    moolreTransactionId: payload.data?.transactionid ?? null,
    thirdPartyRef: payload.data?.thirdpartyref ?? null,
    payerName: payload.data?.payername ?? null,
    rawPayload: statusRes.data,
  });

  res.json({
    status: interpreted.outcome === 'paid' ? 'Paid' : interpreted.outcome === 'failed' ? 'Failed' : 'Pending',
    verified: interpreted.outcome === 'paid',
    reason: interpreted.reason || null,
  });
});

paymentsRouter.post('/moolre/webhook', async (req: RawBodyRequest, res) => {
  const admin = getSupabaseAdmin();
  if (!admin) {
    return res.status(503).json({ error: 'Supabase not configured' });
  }

  const rawBody = req.rawBody;
  const signature = req.header('X-Moolre-Signature');
  if (!rawBody || !verifyMoolreWebhookSignature(rawBody, signature)) {
    return res.status(401).json({ error: 'Invalid webhook signature.' });
  }

  const payload = req.body as MoolreWebhookPayload;
  const externalRef = payload.data?.externalref;
  const eventId = payload.event_id;

  if (!externalRef) {
    return res.status(400).json({ error: 'Missing externalref in webhook payload.' });
  }

  if (eventId) {
    const { data: dup } = await admin
      .from('payments')
      .select('id')
      .eq('webhook_event_id', eventId)
      .maybeSingle();
    if (dup) {
      return res.status(200).json({ received: true, deduplicated: true });
    }
  }

  const { data: payment } = await admin
    .from('payments')
    .select('*, bookings(total_amount_pesewas)')
    .eq('external_ref', externalRef)
    .maybeSingle();

  if (!payment) {
    return res.status(404).json({ error: 'Payment reference not found.' });
  }

  const bookingObj = Array.isArray(payment.bookings) ? payment.bookings[0] : payment.bookings;
  const expectedAmount = bookingObj?.total_amount_pesewas || payment.amount_pesewas;
  const interpreted = interpretMoolrePaymentOutcome(payload, expectedAmount);

  await applyVerifiedPaymentOutcome({
    paymentId: payment.id,
    bookingId: payment.booking_id ?? null,
    organizationId: payment.organization_id,
    outcome: interpreted.outcome,
    reason: interpreted.reason,
    eventId,
    moolreTransactionId: payload.data?.transactionid ?? null,
    thirdPartyRef: payload.data?.thirdpartyref ?? null,
    payerName: payload.data?.payername ?? null,
    rawPayload: payload as unknown as Record<string, unknown>,
  });

  res.status(200).json({ received: true });
});
