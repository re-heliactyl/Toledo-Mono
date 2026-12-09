import { ApiClientError, redirectToBannedPage } from '@/lib/api/client';

/** Encodes a single URL path or query segment. */
export function encodePathSegment(value: string | number): string {
  return encodeURIComponent(String(value));
}

function buildApiUrl(path: string, params?: Record<string, string | number>): string {
  const url = path.startsWith('/api') ? path : `/api${path.startsWith('/') ? '' : '/'}${path}`;
  if (!params) return url;
  const search = new URLSearchParams();
  for (const [key, val] of Object.entries(params)) {
    search.set(key, String(val));
  }
  const qs = search.toString();
  return qs ? `${url}?${qs}` : url;
}

async function requestJson(
  method: string,
  path: string,
  options?: { params?: Record<string, string | number>; body?: unknown }
): Promise<unknown> {
  const url = buildApiUrl(path, options?.params);
  const res = await fetch(url, {
    method,
    credentials: 'include',
    headers: options?.body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    body: options?.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const payload: unknown = await res.json().catch(() => null);
  if (res.status === 403 && typeof payload === 'object' && payload !== null && (payload as { code?: unknown }).code === 'USER_BANNED') {
    redirectToBannedPage();
  }
  if (!res.ok) {
    const rec = typeof payload === 'object' && payload !== null ? (payload as Record<string, unknown>) : null;
    const msg =
      (typeof rec?.error === 'string' && rec.error) ||
      (typeof rec?.message === 'string' && rec.message) ||
      res.statusText ||
      'Request failed';
    throw new ApiClientError({ message: msg, status: res.status, url, method, data: payload });
  }
  return payload;
}

/** Performs a GET request under /api and returns the raw response payload for narrowing. */
export function httpGet(path: string, params?: Record<string, string | number>): Promise<unknown> {
  return requestJson('GET', path, { params });
}

/** Performs a write request under /api and returns the raw response payload for narrowing. */
export function httpSend(
  method: 'post' | 'put' | 'patch' | 'delete',
  path: string,
  body?: unknown
): Promise<unknown> {
  return requestJson(method.toUpperCase(), path, { body: body ?? {} });
}
