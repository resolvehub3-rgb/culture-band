import type { NextFunction, Request, Response } from 'express';
import { getPrimaryOrganizationId, getSupabaseAdmin } from './supabaseAdmin';

const DESIGNATED_SUPER_ADMIN_EMAIL = (process.env.SUPER_ADMIN_EMAIL || 'mr.eli@gmail.com')
  .trim()
  .toLowerCase();

export interface AuthenticatedContext {
  userId: string;
  email: string | null;
  organizationId: string;
  fullName: string;
  roles: string[];
  permissions: string[];
  headDepartmentIds: string[];
}

export interface AuthedRequest extends Request {
  auth?: AuthenticatedContext;
}

export async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const admin = getSupabaseAdmin();
  if (!admin) {
    return res.status(503).json({
      error: 'Supabase backend credentials are not configured on the server.',
      code: 'SUPABASE_NOT_CONFIGURED',
    });
  }

  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token) {
    return res.status(401).json({ error: 'Authentication token required.' });
  }

  const { data: userRes, error: userErr } = await admin.auth.getUser(token);
  if (userErr || !userRes?.user) {
    return res.status(401).json({ error: 'Invalid or expired session token.' });
  }

  const userId = userRes.user.id;
  const authEmail = (userRes.user.email || '').trim().toLowerCase();

  let { data: profile, error: profErr } = await admin
    .from('profiles')
    .select('id, organization_id, full_name, email, status')
    .eq('id', userId)
    .maybeSingle();

  // If the designated main Super Admin signed in via Supabase Auth directly before bootstrap,
  // securely claim the single super_admin seat once (only when 0 super_admins exist).
  if (!profile && authEmail === DESIGNATED_SUPER_ADMIN_EMAIL) {
    const orgId = await getPrimaryOrganizationId(admin);
    if (orgId) {
      const { data: superRole } = await admin
        .from('roles')
        .select('id')
        .eq('organization_id', orgId)
        .eq('slug', 'super_admin')
        .maybeSingle();

      if (superRole) {
        const { count } = await admin
          .from('user_roles')
          .select('id', { count: 'exact', head: true })
          .eq('role_id', superRole.id);

        if ((count ?? 0) === 0) {
          const fullName =
            String(userRes.user.user_metadata?.full_name || '').trim() || 'Super Admin';
          await admin.from('profiles').upsert({
            id: userId,
            organization_id: orgId,
            full_name: fullName,
            email: authEmail,
            status: 'active',
          });
          await admin.from('user_roles').upsert(
            {
              organization_id: orgId,
              user_id: userId,
              role_id: superRole.id,
              assigned_by: userId,
            },
            { onConflict: 'user_id,role_id' }
          );
          const refreshed = await admin
            .from('profiles')
            .select('id, organization_id, full_name, email, status')
            .eq('id', userId)
            .maybeSingle();
          profile = refreshed.data;
          profErr = refreshed.error;
        }
      }
    }
  }

  if (profErr || !profile) {
    return res.status(403).json({ error: 'User profile not provisioned in organization.' });
  }

  if (profile.status !== 'active') {
    return res.status(403).json({ error: `Account is currently ${profile.status}.` });
  }

  const { data: userRoles } = await admin
    .from('user_roles')
    .select('role_id, roles(slug)')
    .eq('user_id', userId);

  const roles: string[] = [];
  const roleIds: string[] = [];
  for (const row of (userRoles || []) as Array<{ role_id: string; roles: { slug: string } | Array<{ slug: string }> | null }>) {
    roleIds.push(row.role_id);
    if (Array.isArray(row.roles)) {
      for (const r of row.roles) roles.push(r.slug);
    } else if (row.roles?.slug) {
      roles.push(row.roles.slug);
    }
  }

  const permSet = new Set<string>();
  if (roleIds.length > 0) {
    const { data: rolePerms } = await admin
      .from('role_permissions')
      .select('permissions(code)')
      .in('role_id', roleIds);

    for (const row of (rolePerms || []) as Array<{ permissions: { code: string } | Array<{ code: string }> | null }>) {
      if (Array.isArray(row.permissions)) {
        for (const p of row.permissions) permSet.add(p.code);
      } else if (row.permissions?.code) {
        permSet.add(row.permissions.code);
      }
    }
  }

  const { data: execRows } = await admin
    .from('executive_positions')
    .select('custom_permissions')
    .eq('user_id', userId)
    .eq('is_active', true);

  for (const row of execRows || []) {
    if (Array.isArray(row.custom_permissions)) {
      for (const code of row.custom_permissions) {
        if (typeof code === 'string') permSet.add(code);
      }
    }
  }

  const { data: deptRows } = await admin
    .from('departments')
    .select('id')
    .eq('head_user_id', userId);

  req.auth = {
    userId,
    email: profile.email || userRes.user.email || null,
    organizationId: profile.organization_id,
    fullName: profile.full_name,
    roles,
    permissions: Array.from(permSet),
    headDepartmentIds: (deptRows || []).map((d) => d.id),
  };

  next();
}

export function requireRole(...allowedRoles: string[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    if (!req.auth) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    if (req.auth.roles.includes('super_admin')) {
      return next();
    }
    const ok = allowedRoles.some((r) => req.auth!.roles.includes(r));
    if (!ok) {
      return res.status(403).json({ error: 'Insufficient role privileges.' });
    }
    next();
  };
}

export function requirePermission(...requiredPerms: string[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    if (!req.auth) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    if (req.auth.roles.includes('super_admin')) {
      return next();
    }
    const ok = requiredPerms.some((p) => req.auth!.permissions.includes(p));
    if (!ok) {
      return res.status(403).json({ error: 'You do not have permission for this action.' });
    }
    next();
  };
}
