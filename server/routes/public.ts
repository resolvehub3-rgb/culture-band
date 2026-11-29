import crypto from 'node:crypto';
import { Router } from 'express';
import {
  getPrimaryOrganizationId,
  getSupabaseAdmin,
  isSupabaseAdminConfigured,
  isSupabasePublicConfigured,
} from '../supabaseAdmin';
import { getMoolreConfigStatus } from '../services/moolre';
import { getSasuSyncConfigStatus } from '../services/sasusync';
import { validateBookingDraft } from '../../src/utils/bookingValidation';
import { normalizeMediaAssets, ORGANIZATION_MEDIA_BUCKET } from '../../src/utils/galleryMedia';
import type { MediaAsset } from '../../src/types/database';

export const publicRouter = Router();

publicRouter.get('/status', async (_req, res) => {
  const admin = getSupabaseAdmin();
  let hasSuperAdmin = false;
  let organizationId: string | null = null;

  if (admin) {
    organizationId = await getPrimaryOrganizationId(admin);
    const { data: roleRow } = await admin
      .from('roles')
      .select('id')
      .eq('slug', 'super_admin')
      .limit(1)
      .maybeSingle();

    if (roleRow?.id) {
      const { count } = await admin
        .from('user_roles')
        .select('id', { count: 'exact', head: true })
        .eq('role_id', roleRow.id);
      hasSuperAdmin = (count ?? 0) > 0;
    }
  }

  const moolre = getMoolreConfigStatus();
  const sasuSync = getSasuSyncConfigStatus();

  res.json({
    supabasePublicConfigured: isSupabasePublicConfigured(),
    supabaseAdminConfigured: isSupabaseAdminConfigured(),
    hasSuperAdmin,
    organizationId,
    migrationsApplied: Boolean(organizationId),
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
    moolreConfigured: moolre.configured,
    moolreMissing: moolre.missing,
    sasuSyncConfigured: sasuSync.configured,
    sasuSyncMissing: sasuSync.missing,
    superAdminSetupTokenRequired: Boolean(process.env.SUPER_ADMIN_SETUP_TOKEN),
  });
});

publicRouter.get('/bootstrap', async (_req, res) => {
  const admin = getSupabaseAdmin();
  if (!admin) {
    return res.json({
      configured: false,
      organization: {
        name: 'Efadzinam Borborbor Band',
        slug: 'amenuveve',
        tagline: 'Amenuveve',
        logo_url: '/assets/aistudio/logo_13648353.jpg',
      },
      settings: null,
      services: [],
      departments: [],
      events: [],
      media: [],
      announcements: [],
      metrics: {
        activeMembers: 0,
        departmentsCount: 0,
        publishedServicesCount: 0,
        completedPerformancesCount: 0,
      },
    });
  }

  const orgId = await getPrimaryOrganizationId(admin);
  if (!orgId) {
    return res.status(404).json({ error: 'Organization record not found.' });
  }

  const [orgRes, settingsRes, servicesRes, deptsRes, eventsRes, mediaRes, annRes, memberCountRes, completedCountRes] =
    await Promise.all([
      admin.from('organizations').select('*').eq('id', orgId).single(),
      admin.from('organization_settings').select('*').eq('organization_id', orgId).maybeSingle(),
      admin
        .from('services')
        .select('*, service_packages(*)')
        .eq('organization_id', orgId)
        .eq('status', 'published')
        .order('created_at', { ascending: false }),
      admin
        .from('departments')
        .select('id, name, slug, description, image_url, status, is_public')
        .eq('organization_id', orgId)
        .eq('status', 'active')
        .eq('is_public', true)
        .order('name', { ascending: true }),
      admin
        .from('events')
        .select('id, title, description, event_type, event_date, start_time, end_time, location, status, cover_image_url')
        .eq('organization_id', orgId)
        .eq('is_public', true)
        .order('event_date', { ascending: true }),
      admin
        .from('media_assets')
        .select('id, organization_id, title, description, category, media_type, file_url, storage_path, story_content, is_published, created_at')
        .eq('organization_id', orgId)
        .eq('is_published', true)
        .order('created_at', { ascending: false }),
      admin
        .from('announcements')
        .select('id, title, body, published_at, is_pinned')
        .eq('organization_id', orgId)
        .eq('audience', 'public')
        .order('published_at', { ascending: false })
        .limit(5),
      admin
        .from('members')
        .select('id', { count: 'exact', head: true })
        .eq('organization_id', orgId)
        .eq('membership_status', 'active'),
      admin
        .from('bookings')
        .select('id', { count: 'exact', head: true })
        .eq('organization_id', orgId)
        .eq('booking_status', 'Completed'),
    ]);

  const services = (servicesRes.data || []).map((s) => ({
    ...s,
    packages: (s.service_packages || []).filter((p: { is_active: boolean }) => p.is_active),
  }));

  const normalizedMedia = normalizeMediaAssets(
    (mediaRes.data || []) as MediaAsset[],
    (storagePath) =>
      admin.storage.from(ORGANIZATION_MEDIA_BUCKET).getPublicUrl(storagePath).data.publicUrl
  );

  res.json({
    configured: true,
    organization: orgRes.data,
    settings: settingsRes.data,
    services,
    departments: deptsRes.data || [],
    events: eventsRes.data || [],
    media: normalizedMedia,
    announcements: annRes.data || [],
    metrics: {
      activeMembers: memberCountRes.count ?? 0,
      departmentsCount: (deptsRes.data || []).length,
      publishedServicesCount: services.length,
      completedPerformancesCount: completedCountRes.count ?? 0,
    },
  });
});

publicRouter.post('/bookings', async (req, res) => {
  const admin = getSupabaseAdmin();
  if (!admin) {
    return res.status(503).json({
      error: 'Supabase backend is not configured. Configure Supabase environment variables to accept real bookings.',
      code: 'SUPABASE_NOT_CONFIGURED',
    });
  }

  const orgId = await getPrimaryOrganizationId(admin);
  if (!orgId) {
    return res.status(404).json({ error: 'Organization not found.' });
  }

  const { data: settings } = await admin
    .from('organization_settings')
    .select('booking_lead_days, require_customer_email, require_audience_size')
    .eq('organization_id', orgId)
    .maybeSingle();

  const body = req.body || {};
  const validation = validateBookingDraft(
    {
      customerName: String(body.customerName || ''),
      customerPhone: String(body.customerPhone || ''),
      customerEmail: body.customerEmail ? String(body.customerEmail) : undefined,
      eventType: String(body.eventType || ''),
      serviceId: String(body.serviceId || ''),
      packageId: body.packageId ? String(body.packageId) : undefined,
      eventDate: String(body.eventDate || ''),
      eventTime: String(body.eventTime || ''),
      venue: String(body.venue || ''),
      townCity: String(body.townCity || ''),
      expectedAudienceSize: body.expectedAudienceSize ? Number(body.expectedAudienceSize) : undefined,
      additionalRequests: body.additionalRequests ? String(body.additionalRequests) : undefined,
    },
    {
      requireEmail: Boolean(settings?.require_customer_email),
      requireAudienceSize: Boolean(settings?.require_audience_size),
      minLeadDays: Number(settings?.booking_lead_days ?? 3),
    }
  );

  if (!validation.valid) {
    return res.status(400).json({ error: 'Validation failed.', errors: validation.errors });
  }

  const { data: service } = await admin
    .from('services')
    .select('*')
    .eq('id', String(body.serviceId))
    .eq('organization_id', orgId)
    .eq('status', 'published')
    .maybeSingle();

  if (!service) {
    return res.status(404).json({ error: 'Selected performance service is not currently published.' });
  }

  let selectedPackage: {
    id: string;
    name: string;
    price_pesewas: number;
    additional_charge_pesewas: number;
    additional_charge_label: string | null;
  } | null = null;

  if (body.packageId) {
    const { data: pkg } = await admin
      .from('service_packages')
      .select('id, name, price_pesewas, additional_charge_pesewas, additional_charge_label')
      .eq('id', String(body.packageId))
      .eq('service_id', service.id)
      .eq('is_active', true)
      .maybeSingle();
    if (!pkg) {
      return res.status(400).json({ error: 'Selected service package is unavailable.' });
    }
    selectedPackage = pkg;
  }

  const servicePricePesewas = selectedPackage
    ? selectedPackage.price_pesewas
    : Number(service.base_price_pesewas || 0);
  const additionalChargePesewas = selectedPackage ? selectedPackage.additional_charge_pesewas : 0;
  const totalAmountPesewas = servicePricePesewas + additionalChargePesewas;

  if (totalAmountPesewas <= 0) {
    return res.status(400).json({
      error: 'This service does not have a published price yet. Please contact the band office for an enquiry.',
    });
  }

  const bookingReference = `EBB-${crypto.randomBytes(3).toString('hex').toUpperCase()}-${Date.now().toString().slice(-4)}`;

  const { data: booking, error: insertErr } = await admin
    .from('bookings')
    .insert({
      organization_id: orgId,
      booking_reference: bookingReference,
      customer_name: String(body.customerName).trim(),
      customer_phone: validation.normalizedPhone as string,
      customer_email: body.customerEmail ? String(body.customerEmail).trim() : null,
      event_type: String(body.eventType).trim(),
      service_id: service.id,
      package_id: selectedPackage?.id ?? null,
      service_name_snapshot: service.name,
      package_name_snapshot: selectedPackage?.name ?? null,
      event_date: String(body.eventDate),
      event_time: String(body.eventTime),
      venue: String(body.venue).trim(),
      town_city: String(body.townCity).trim(),
      expected_audience_size: body.expectedAudienceSize ? Number(body.expectedAudienceSize) : null,
      additional_requests: body.additionalRequests ? String(body.additionalRequests).trim() : null,
      service_price_pesewas: servicePricePesewas,
      additional_charge_pesewas: additionalChargePesewas,
      total_amount_pesewas: totalAmountPesewas,
      currency: 'GHS',
      payment_status: 'Unpaid',
      booking_status: 'Awaiting Payment',
      source: body.source === 'ai_concierge' ? 'ai_concierge' : 'web',
    })
    .select()
    .single();

  if (insertErr || !booking) {
    return res.status(500).json({ error: insertErr?.message || 'Failed to create booking record.' });
  }

  const items = [
    {
      booking_id: booking.id,
      label: selectedPackage ? `${service.name} — ${selectedPackage.name}` : service.name,
      quantity: 1,
      unit_price_pesewas: servicePricePesewas,
      total_pesewas: servicePricePesewas,
    },
  ];
  if (additionalChargePesewas > 0) {
    items.push({
      booking_id: booking.id,
      label: selectedPackage?.additional_charge_label || 'Additional Service Charge',
      quantity: 1,
      unit_price_pesewas: additionalChargePesewas,
      total_pesewas: additionalChargePesewas,
    });
  }

  await admin.from('booking_items').insert(items);
  await admin.from('booking_status_history').insert({
    organization_id: orgId,
    booking_id: booking.id,
    previous_status: null,
    new_status: 'Awaiting Payment',
    note: 'Booking submitted by customer, awaiting Moolre payment.',
  });

  res.status(201).json({ booking });
});

publicRouter.post('/bookings/lookup', async (req, res) => {
  const admin = getSupabaseAdmin();
  if (!admin) {
    return res.status(503).json({ error: 'Supabase backend is not configured.' });
  }

  const reference = String(req.body?.bookingReference || '').trim().toUpperCase();
  const phoneLast4 = String(req.body?.phoneLast4 || '').replace(/\D/g, '').slice(-4);

  if (!reference || phoneLast4.length !== 4) {
    return res.status(400).json({
      error: 'Provide your booking reference and the last 4 digits of your phone number.',
    });
  }

  const { data: booking } = await admin
    .from('bookings')
    .select(
      'id, booking_reference, customer_name, customer_phone, event_type, service_name_snapshot, package_name_snapshot, event_date, event_time, venue, town_city, service_price_pesewas, additional_charge_pesewas, total_amount_pesewas, currency, payment_status, booking_status, rejection_reason, submitted_at'
    )
    .eq('booking_reference', reference)
    .maybeSingle();

  if (!booking || !booking.customer_phone.replace(/\D/g, '').endsWith(phoneLast4)) {
    return res.status(404).json({ error: 'No booking found matching that reference and phone verification.' });
  }

  const { data: payments } = await admin
    .from('payments')
    .select('external_ref, moolre_transaction_id, payer_network, amount_pesewas, status, verified_at, created_at')
    .eq('booking_id', booking.id)
    .order('created_at', { ascending: false });

  res.json({
    booking: {
      ...booking,
      customer_phone: `***${phoneLast4}`,
    },
    payments: payments || [],
  });
});
