import { getSupabaseClient } from './supabase';

export async function apiRequest<T = unknown>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
    body?: unknown;
    requireAuth?: boolean;
  } = {}
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  if (options.requireAuth) {
    const supabase = getSupabaseClient();
    const session = supabase ? (await supabase.auth.getSession()).data.session : null;
    if (!session?.access_token) {
      throw new Error('Authentication session required.');
    }
    headers.Authorization = `Bearer ${session.access_token}`;
  }

  const response = await fetch(path, {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) {
    const err = new Error(String(data.error || `Request failed with status ${response.status}`)) as Error & {
      errors?: Record<string, string>;
      status?: number;
    };
    err.status = response.status;
    if (data.errors && typeof data.errors === 'object') {
      err.errors = data.errors as Record<string, string>;
    }
    throw err;
  }

  return data as T;
}
