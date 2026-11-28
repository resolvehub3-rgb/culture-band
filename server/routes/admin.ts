import crypto from 'node:crypto';
import { Router } from 'express';
import {
  AuthedRequest,
  requireAuth,
  requirePermission,
  requireRole,
} from '../authMiddleware';
import {
  getPrimaryOrganizationId,
  getSupabaseAdmin,
  writeAuditLog,
} from '../supabaseAdmin';
import { dispatchSasuSyncSms } from '../services/sasusync';
import {
  extractDocumentText,
  indexKnowledgeDocument,
} from '../services/knowledgeProcessor';
import { formatPesewasToGHS } from '../../src/utils/finance';
import { normalizeGhanaPhone } from '../../src/utils/bookingValidation';

export const adminRouter = Router();

const DESIGNATED_SUPER_ADMIN_EMAIL = (process.env.SUPER_ADMIN_EMAIL || 'mr.eli@gmail.com')
  .trim()
  .toLowerCase();

/**
 * One-time initial Super Admin bootstrap route.
 * Permanently locks itself as soon as 1 super_admin account exists.
 */
adminRouter.post('/bootstrap-super-admin', async (req, res) => {
  const admin = getSupabaseAdmin();
  if (!admin) {
    return res.status(503).json({
      error: 'Supabase credentials (SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY) are not configured yet.',
    });
  }

  const orgId = await getPrimaryOrganizationId(admin);
  if (!orgId) {
    return res.status(404).json({ error: 'Primary organization record missing. Run database migrations first.' });
  }

  const { data: superRole } = await admin
    .from('roles')
    .select('id')
    .eq('organization_id', orgId)
    .eq('slug', 'super_admin')
    .single();

  if (!superRole) {
    return res.status(500).json({ error: 'super_admin role missing. Run migration 002.' });
  }

  const { count } = await admin
    .from('user_roles')
    .select('id', { count: 'exact', head: true })
    .eq('role_id', superRole.id);

  if ((count ?? 0) > 0) {
    return res.status(403).json({
      error: 'A designated Super Admin already exists. Only one Super Admin is permitted.',
    });
  }

  const expectedToken = process.env.SUPER_ADMIN_SETUP_TOKEN;
  if (expectedToken) {
    const supplied = String(req.body?.setupToken || '');
    const a = Buffer.from(expectedToken, 'utf8');
    const b = Buffer.from(supplied, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return res.status(401).json({ error: 'Invalid Super Admin setup token.' });
    }
  }

  const fullName = String(req.body?.fullName || '').trim();
  const email = String(req.body?.email || '').trim().toLowerCase();
  const phone = String(req.body?.phone || '').trim();
  const password = String(req.body?.password || '');

  if (fullName.length < 2 || !email.includes('@') || password.length < 8) {
    return res.status(400).json({
      error: 'Full name, valid email, and a strong password (minimum 8 characters) are required.',
    });
  }

  if (email !== DESIGNATED_SUPER_ADMIN_EMAIL) {
    return res.status(403).json({
      error: `Only the designated Super Admin email (${DESIGNATED_SUPER_ADMIN_EMAIL}) may claim root authority.`,
    });
  }

  let uid: string | null = null;
  const { data: createdAuth, error: authErr } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: fullName },
  });

  if (createdAuth?.user) {
    uid = createdAuth.user.id;
  } else if (
    authErr?.message?.toLowerCase().includes('already') ||
    authErr?.message?.toLowerCase().includes('registered')
  ) {
    const { data: listed } = await admin.auth.admin.listUsers({ perPage: 1000 });
    const existing = listed?.users?.find((u) => u.email?.toLowerCase() === email);
    if (existing) {
      const { error: updateErr } = await admin.auth.admin.updateUserById(existing.id, {
        password,
        email_confirm: true,
        user_metadata: { full_name: fullName },
      });
      if (updateErr) {
        return res.status(400).json({ error: updateErr.message });
      }
      uid = existing.id;
    }
  }

  if (!uid) {
    return res.status(400).json({ error: authErr?.message || 'Failed to create Super Admin auth user.' });
  }

  await admin.from('profiles').upsert({
    id: uid,
    organization_id: orgId,
    full_name: fullName,
    email,
    phone: phone || null,
    status: 'active',
  });

  await admin.from('user_roles').upsert(
    {
      organization_id: orgId,
      user_id: uid,
      role_id: superRole.id,
      assigned_by: uid,
    },
    { onConflict: 'user_id,role_id' }
  );

  await writeAuditLog(admin, {
    organizationId: orgId,
    actorUserId: uid,
    action: 'super_admin.provisioned',
    entityType: 'profile',
    entityId: uid,
    details: { email },
    ipAddress: req.ip,
  });

  res.status(201).json({ message: 'Designated Super Admin account provisioned successfully.' });
});

/**
 * Resolve current authenticated user's profile, roles, permissions, and member/department context.
 */
adminRouter.get('/me', requireAuth, async (req: AuthedRequest, res) => {
  const admin = getSupabaseAdmin()!;
  const auth = req.auth!;

  const [profileRes, memberRes, execRes] = await Promise.all([
    admin.from('profiles').select('*').eq('id', auth.userId).single(),
    admin
      .from('members')
      .select('*, departments(id, name, slug), membership_categories(id, name, monthly_dues_pesewas)')
      .eq('user_id', auth.userId)
      .maybeSingle(),
    admin
      .from('executive_positions')
      .select('*')
      .eq('user_id', auth.userId)
      .eq('is_active', true)
      .maybeSingle(),
  ]);

  res.json({
    auth,
    profile: profileRes.data,
    member: memberRes.data,
    executivePosition: execRes.data,
  });
});

/**
 * Super Admin: Create internal account (Executive, Department Head, or Ordinary Member)
 * Supports optional profile photo base64 upload into Supabase Storage.
 */
adminRouter.post('/accounts', requireAuth, requireRole('super_admin'), async (req: AuthedRequest, res) => {
  const admin = getSupabaseAdmin()!;
  const auth = req.auth!;
  const body = req.body || {};

  const fullName = String(body.fullName || '').trim();
  const phone = String(body.phone || '').trim();
  const email = body.email ? String(body.email).trim().toLowerCase() : '';
  const password = String(body.password || '');
  const roleSlug = String(body.roleSlug || 'ordinary_member');
  const departmentId = body.departmentId ? String(body.departmentId) : null;
  const executiveTitle = body.executiveTitle ? String(body.executiveTitle).trim() : null;

  if (!fullName || !phone || password.length < 8) {
    return res.status(400).json({
      error: 'Full name, phone number, and an initial password (at least 8 characters) are required.',
    });
  }

  if (!['executive', 'department_head', 'ordinary_member'].includes(roleSlug)) {
    return res.status(400).json({
      error: 'Only executive, department_head, or ordinary_member accounts can be created here.',
    });
  }

  const normalized = normalizeGhanaPhone(phone);
  const effectivePhone = normalized ? normalized.e164 : phone;
  // Supabase Auth requires email or phone. Use real email if supplied, otherwise phone-derived internal identifier.
  const authEmail =
    email || `${effectivePhone.replace(/[^\d]/g, '')}@member.efadzinam.internal`;

  const { data: createdUser, error: createErr } = await admin.auth.admin.createUser({
    email: authEmail,
    password,
    email_confirm: true,
    user_metadata: { full_name: fullName, role: roleSlug },
  });

  if (createErr || !createdUser?.user) {
    return res.status(400).json({ error: createErr?.message || 'Unable to create auth account.' });
  }

  const userId = createdUser.user.id;
  let avatarUrl: string | null = null;

  if (body.avatarBase64 && typeof body.avatarBase64 === 'string') {
    try {
      const match = body.avatarBase64.match(/^data:(image\/\w+);base64,(.+)$/);
      const mimeType = match ? match[1] : 'image/jpeg';
      const base64Data = match ? match[2] : body.avatarBase64;
      const buffer = Buffer.from(base64Data, 'base64');
      const ext = mimeType.split('/')[1] || 'jpg';
      const path = `${auth.organizationId}/${userId}.${ext}`;
      const { error: uploadErr } = await admin.storage
        .from('member-avatars')
        .upload(path, buffer, { contentType: mimeType, upsert: true });

      if (!uploadErr) {
        const { data: pubUrl } = admin.storage.from('member-avatars').getPublicUrl(path);
        avatarUrl = pubUrl.publicUrl;
      }
    } catch (err) {
      console.error('Avatar upload error:', err);
    }
  }

  await admin.from('profiles').insert({
    id: userId,
    organization_id: auth.organizationId,
    full_name: fullName,
    email: email || null,
    phone: effectivePhone,
    avatar_url: avatarUrl,
    status: body.membershipStatus === 'suspended' ? 'suspended' : 'active',
  });

  const { data: roleRow } = await admin
    .from('roles')
    .select('id')
    .eq('organization_id', auth.organizationId)
    .eq('slug', roleSlug)
    .single();

  if (roleRow?.id) {
    await admin.from('user_roles').insert({
      organization_id: auth.organizationId,
      user_id: userId,
      role_id: roleRow.id,
      assigned_by: auth.userId,
    });
  }

  if (roleSlug === 'executive' && executiveTitle) {
    await admin.from('executive_positions').insert({
      organization_id: auth.organizationId,
      user_id: userId,
      title: executiveTitle,
      custom_permissions: Array.isArray(body.customPermissions) ? body.customPermissions : [],
    });
  }

  if (departmentId) {
    await admin.from('department_members').insert({
      organization_id: auth.organizationId,
      department_id: departmentId,
      user_id: userId,
      role_in_department: roleSlug === 'department_head' ? 'Department Head' : 'Member',
    });

    if (roleSlug === 'department_head') {
      await admin
        .from('departments')
        .update({ head_user_id: userId })
        .eq('id', departmentId)
        .eq('organization_id', auth.organizationId);
    }
  }

  const membershipCode = `EBB-${new Date().getFullYear()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

  const { data: memberRow, error: memberErr } = await admin
    .from('members')
    .insert({
      organization_id: auth.organizationId,
      user_id: userId,
      membership_code: membershipCode,
      category_id: body.categoryId || null,
      primary_department_id: departmentId,
      date_of_birth: body.dateOfBirth || null,
      gender: body.gender || null,
      residential_address: body.residentialAddress || null,
      emergency_contact_name: body.emergencyContactName || null,
      emergency_contact_phone: body.emergencyContactPhone || null,
      membership_date: body.membershipDate || new Date().toISOString().slice(0, 10),
      membership_status: body.membershipStatus || 'active',
      created_by: auth.userId,
    })
    .select()
    .single();

  if (memberErr) {
    return res.status(500).json({ error: memberErr.message });
  }

  await writeAuditLog(admin, {
    organizationId: auth.organizationId,
    actorUserId: auth.userId,
    action: 'account.created',
    entityType: 'member',
    entityId: memberRow.id,
    details: { roleSlug, membershipCode, departmentId },
    ipAddress: req.ip,
  });

  res.status(201).json({
    userId,
    authIdentifier: authEmail,
    membershipCode,
    avatarUrl,
    member: memberRow,
  });
});

/**
 * Super Admin: Update account status (activate/suspend)
 */
adminRouter.patch('/accounts/:userId/status', requireAuth, requireRole('super_admin'), async (req: AuthedRequest, res) => {
  const admin = getSupabaseAdmin()!;
  const auth = req.auth!;
  const targetUserId = req.params.userId;
  const status = String(req.body?.status || '');

  if (!['active', 'suspended', 'inactive'].includes(status)) {
    return res.status(400).json({ error: 'Invalid status value.' });
  }

  if (targetUserId === auth.userId && status !== 'active') {
    return res.status(400).json({ error: 'The designated Super Admin account cannot be suspended.' });
  }

  await admin
    .from('profiles')
    .update({ status, updated_at: new Date().toISOString() })
    .eq('id', targetUserId)
    .eq('organization_id', auth.organizationId);

  await admin
    .from('members')
    .update({ membership_status: status, updated_at: new Date().toISOString() })
    .eq('user_id', targetUserId)
    .eq('organization_id', auth.organizationId);

  await writeAuditLog(admin, {
    organizationId: auth.organizationId,
    actorUserId: auth.userId,
    action: 'account.status_updated',
    entityType: 'profile',
    entityId: targetUserId,
    details: { status },
    ipAddress: req.ip,
  });

  res.json({ updated: true, status });
});

/**
 * Booking Approval / Rejection Workflow
 */
adminRouter.post(
  '/bookings/:bookingId/decision',
  requireAuth,
  requirePermission('bookings.approve'),
  async (req: AuthedRequest, res) => {
    const admin = getSupabaseAdmin()!;
    const auth = req.auth!;
    const bookingId = req.params.bookingId;
    const decision = String(req.body?.decision || '');
    const note = req.body?.note ? String(req.body.note).trim() : '';

    if (!['approve', 'reject', 'complete', 'in_progress'].includes(decision)) {
      return res.status(400).json({ error: 'Invalid booking decision.' });
    }

    const { data: booking } = await admin
      .from('bookings')
      .select('*')
      .eq('id', bookingId)
      .eq('organization_id', auth.organizationId)
      .maybeSingle();

    if (!booking) {
      return res.status(404).json({ error: 'Booking not found.' });
    }

    if (decision === 'approve') {
      if (booking.payment_status !== 'Paid') {
        return res.status(400).json({
          error: 'Only verified paid bookings can be approved and confirmed.',
        });
      }

      await admin
        .from('bookings')
        .update({
          booking_status: 'Confirmed',
          approved_by: auth.userId,
          approved_at: new Date().toISOString(),
          internal_notes: note || booking.internal_notes,
          updated_at: new Date().toISOString(),
        })
        .eq('id', booking.id);

      await admin.from('booking_status_history').insert({
        organization_id: auth.organizationId,
        booking_id: booking.id,
        previous_status: booking.booking_status,
        new_status: 'Confirmed',
        note: note || 'Booking approved by organization leadership.',
        changed_by: auth.userId,
      });

      // Automatically schedule organizational performance event
      await admin.from('events').insert({
        organization_id: auth.organizationId,
        title: `${booking.service_name_snapshot} — ${booking.customer_name}`,
        description: `Confirmed performance booking (${booking.booking_reference}). Event type: ${booking.event_type}.`,
        event_type: 'performance',
        event_date: booking.event_date,
        start_time: booking.event_time,
        location: `${booking.venue}, ${booking.town_city}`,
        organizer_id: auth.userId,
        booking_id: booking.id,
        status: 'scheduled',
        is_public: false,
        created_by: auth.userId,
      });

      const smsResult = await dispatchSasuSyncSms(admin, {
        organizationId: auth.organizationId,
        bookingId: booking.id,
        recipientPhone: booking.customer_phone,
        recipientRole: 'customer',
        templateKey: 'booking_confirmed',
        messageBody: `Efadzinam Borborbor Band: Your booking ${booking.booking_reference} for ${booking.service_name_snapshot} on ${booking.event_date} at ${booking.event_time} (${booking.venue}) is CONFIRMED. Thank you!`,
      });

      await writeAuditLog(admin, {
        organizationId: auth.organizationId,
        actorUserId: auth.userId,
        action: 'booking.approved',
        entityType: 'booking',
        entityId: booking.id,
        details: { bookingReference: booking.booking_reference, smsSent: smsResult.sent },
        ipAddress: req.ip,
      });

      return res.json({ status: 'Confirmed', smsResult });
    }

    if (decision === 'reject') {
      if (!note) {
        return res.status(400).json({ error: 'A rejection reason is required.' });
      }

      const nextPaymentStatus = booking.payment_status === 'Paid' ? 'Refund Pending' : booking.payment_status;

      await admin
        .from('bookings')
        .update({
          booking_status: 'Rejected',
          payment_status: nextPaymentStatus,
          rejection_reason: note,
          updated_at: new Date().toISOString(),
        })
        .eq('id', booking.id);

      await admin.from('booking_status_history').insert({
        organization_id: auth.organizationId,
        booking_id: booking.id,
        previous_status: booking.booking_status,
        new_status: 'Rejected',
        note,
        changed_by: auth.userId,
      });

      if (booking.payment_status === 'Paid') {
        const { data: paidPayment } = await admin
          .from('payments')
          .select('id, amount_pesewas')
          .eq('booking_id', booking.id)
          .eq('status', 'Paid')
          .maybeSingle();

        if (paidPayment) {
          await admin.from('refunds').insert({
            organization_id: auth.organizationId,
            booking_id: booking.id,
            payment_id: paidPayment.id,
            amount_pesewas: paidPayment.amount_pesewas,
            reason: note,
            status: 'Refund Pending',
            processed_by: auth.userId,
          });
        }
      }

      const smsResult = await dispatchSasuSyncSms(admin, {
        organizationId: auth.organizationId,
        bookingId: booking.id,
        recipientPhone: booking.customer_phone,
        recipientRole: 'customer',
        templateKey: 'booking_rejected',
        messageBody: `Efadzinam Borborbor Band: Booking ${booking.booking_reference} could not be confirmed (${note}). ${
          booking.payment_status === 'Paid'
            ? `Your payment of ${formatPesewasToGHS(booking.total_amount_pesewas)} has been queued for refund resolution.`
            : ''
        }`,
      });

      await writeAuditLog(admin, {
        organizationId: auth.organizationId,
        actorUserId: auth.userId,
        action: 'booking.rejected',
        entityType: 'booking',
        entityId: booking.id,
        details: { reason: note, smsSent: smsResult.sent },
        ipAddress: req.ip,
      });

      return res.json({ status: 'Rejected', smsResult });
    }

    const mappedStatus = decision === 'in_progress' ? 'In Progress' : 'Completed';
    await admin
      .from('bookings')
      .update({ booking_status: mappedStatus, updated_at: new Date().toISOString() })
      .eq('id', booking.id);

    await admin.from('booking_status_history').insert({
      organization_id: auth.organizationId,
      booking_id: booking.id,
      previous_status: booking.booking_status,
      new_status: mappedStatus,
      note: note || `Performance marked ${mappedStatus}.`,
      changed_by: auth.userId,
    });

    res.json({ status: mappedStatus });
  }
);

/**
 * Knowledge Base Document Upload & Extraction (PDF, DOCX, TXT, or direct FAQ text)
 */
adminRouter.post(
  '/knowledge/upload',
  requireAuth,
  requirePermission('knowledge.manage'),
  async (req: AuthedRequest, res) => {
    const admin = getSupabaseAdmin()!;
    const auth = req.auth!;
    const body = req.body || {};

    const title = String(body.title || '').trim();
    const category = String(body.category || 'General').trim();
    let rawContent = body.textContent ? String(body.textContent).trim() : '';
    let storagePath: string | null = null;
    const filename = body.filename ? String(body.filename) : null;

    if (!title) {
      return res.status(400).json({ error: 'Document title is required.' });
    }

    try {
      if (body.fileBase64 && filename) {
        const match = String(body.fileBase64).match(/^data:([^;]+);base64,(.+)$/);
        const mimeType = match ? match[1] : String(body.mimeType || 'application/octet-stream');
        const base64Data = match ? match[2] : String(body.fileBase64);
        const buffer = Buffer.from(base64Data, 'base64');

        storagePath = `${auth.organizationId}/${Date.now()}-${filename.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
        await admin.storage.from('knowledge-files').upload(storagePath, buffer, {
          contentType: mimeType,
          upsert: false,
        });

        rawContent = await extractDocumentText({
          filename,
          mimeType,
          buffer,
        });
      }

      if (!rawContent || rawContent.trim().length < 10) {
        return res.status(400).json({ error: 'Document contains insufficient readable text to index.' });
      }

      const indexed = await indexKnowledgeDocument(admin, {
        organizationId: auth.organizationId,
        title,
        category,
        sourceFilename: filename,
        storagePath,
        rawContent: rawContent.trim(),
        uploadedBy: auth.userId,
      });

      await writeAuditLog(admin, {
        organizationId: auth.organizationId,
        actorUserId: auth.userId,
        action: 'knowledge_document.indexed',
        entityType: 'knowledge_document',
        entityId: indexed.document.id,
        details: { title, category, chunkCount: indexed.chunkCount },
        ipAddress: req.ip,
      });

      res.status(201).json(indexed);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to process knowledge document.',
      });
    }
  }
);

/**
 * QR Attendance Check-In by member QR token
 */
adminRouter.post(
  '/attendance/qr-checkin',
  requireAuth,
  requirePermission('attendance.manage'),
  async (req: AuthedRequest, res) => {
    const admin = getSupabaseAdmin()!;
    const auth = req.auth!;
    const eventId = String(req.body?.eventId || '');
    const qrToken = String(req.body?.qrToken || '').trim();

    if (!eventId || !qrToken) {
      return res.status(400).json({ error: 'Event ID and member QR token are required.' });
    }

    const { data: member } = await admin
      .from('members')
      .select('id, membership_code, profiles(full_name)')
      .eq('organization_id', auth.organizationId)
      .eq('qr_token', qrToken)
      .maybeSingle();

    if (!member) {
      return res.status(404).json({ error: 'Invalid member QR code.' });
    }

    const { error: upsertErr } = await admin.from('attendance').upsert(
      {
        organization_id: auth.organizationId,
        event_id: eventId,
        member_id: member.id,
        status: 'present',
        check_in_method: 'qr',
        checked_in_at: new Date().toISOString(),
        recorded_by: auth.userId,
      },
      { onConflict: 'event_id,member_id' }
    );

    if (upsertErr) {
      return res.status(500).json({ error: upsertErr.message });
    }

    const prof = Array.isArray(member.profiles) ? member.profiles[0] : member.profiles;
    res.json({
      checkedIn: true,
      membershipCode: member.membership_code,
      memberName: prof?.full_name || 'Member',
    });
  }
);
