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

  const contentType = response.headers.get('content-type') || '';
  const text = await response.text();
  let data: Record<string, unknown> = {};
  let parsedJson = false;

  if (text) {
    try {
      data = JSON.parse(text) as Record<string, unknown>;
      parsedJson = true;
    } catch {
      parsedJson = false;
    }
  }

  if (!response.ok) {
    const err = new Error(String(data.error || `Request failed with status ${response.status}`)) as Error & {
      errors?: Record<string, string>;
      status?: number;
      code?: string;
    };
    err.status = response.status;
    if (typeof data.code === 'string') {
      err.code = data.code;
    }
    if (data.errors && typeof data.errors === 'object') {
      err.errors = data.errors as Record<string, string>;
    }
    throw err;
  }

  if (!parsedJson || (!contentType.includes('application/json') && !contentType.includes('+json'))) {
    const err = new Error('Backend API route returned a non-JSON response.') as Error & {
      status?: number;
      code?: string;
    };
    err.status = 503;
    err.code = 'BACKEND_API_UNAVAILABLE';
    throw err;
  }

  return data as T;
}
