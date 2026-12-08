import { api } from '@/lib/api';

/** Encodes a single URL path or query segment. */
export function encodePathSegment(value: string | number): string {
  return encodeURIComponent(String(value));
}

/** Performs an Axios GET request and returns the raw response payload for narrowing. */
export async function httpGet(path: string, params?: Record<string, string | number>): Promise<unknown> {
  const { data } = await api.get<unknown>(path, { params });
  return data;
}

/** Performs an Axios write request and returns the raw response payload for narrowing. */
export async function httpSend(
  method: 'post' | 'put' | 'patch' | 'delete',
  path: string,
  body?: unknown
): Promise<unknown> {
  const { data } = await api.request<unknown>({ method, url: path, data: body ?? {} });
  return data;
}
