import { createClient, SupabaseClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function loadEnv(): void {
  for (const key of Object.keys(process.env)) {
    if (process.env[key] === '') delete process.env[key];
  }
  dotenv.config({ path: path.resolve(__dirname, '..', '.env'), override: false });
}

let cachedAdminClient: SupabaseClient | null = null;

export function isSupabaseAdminConfigured(): boolean {
  loadEnv();
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return Boolean(url && key && url.startsWith('http'));
}

export function isSupabasePublicConfigured(): boolean {
  loadEnv();
  const url = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
  const anon = process.env.VITE_SUPABASE_ANON_KEY;
  return Boolean(url && anon && url.startsWith('http'));
}

export function getSupabaseAdmin(): SupabaseClient | null {
  if (!isSupabaseAdminConfigured()) return null;
  if (!cachedAdminClient) {
    const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL) as string;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY as string;
    cachedAdminClient = createClient(url, serviceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });
  }
  return cachedAdminClient;
}

export async function getPrimaryOrganizationId(admin: SupabaseClient): Promise<string | null> {
  const { data } = await admin
    .from('organizations')
    .select('id')
    .eq('slug', 'amenuveve')
    .maybeSingle();
  if (data?.id) return data.id;

  const { data: fallback } = await admin
    .from('organizations')
    .select('id')
    .limit(1)
    .maybeSingle();
  return fallback?.id ?? null;
}

export async function writeAuditLog(
  admin: SupabaseClient,
  params: {
    organizationId: string;
    actorUserId?: string | null;
    action: string;
    entityType: string;
    entityId?: string | null;
    details?: Record<string, unknown>;
    ipAddress?: string | null;
  }
): Promise<void> {
  try {
    await admin.from('audit_logs').insert({
      organization_id: params.organizationId,
      actor_user_id: params.actorUserId ?? null,
      action: params.action,
      entity_type: params.entityType,
      entity_id: params.entityId ?? null,
      details: params.details ?? {},
      ip_address: params.ipAddress ?? null,
    });
  } catch (err) {
    console.error('Audit log insert failed:', err);
  }
}
