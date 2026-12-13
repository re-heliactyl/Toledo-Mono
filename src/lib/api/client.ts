import createClient, { type Middleware } from 'openapi-fetch';
import createQueryClient from 'openapi-react-query';
import type { paths, components, operations } from './schema';
import { assertSessionCurrent, getSessionSignal, handleSessionResponse, isLogoutRequest } from '../sessionCache';

export type { paths, components, operations };

export function redirectToBannedPage(): void {
  if (typeof window === 'undefined') {
    return;
  }

  if (window.location.pathname !== '/banned') {
    window.location.href = '/banned';
  }
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : null;
}

function getNonEmptyString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value : null;
}

function extractErrorMessage(payload: unknown, fallback: string): string {
  const plainString = getNonEmptyString(payload);
  if (plainString) {
    return plainString;
  }
  const record = asRecord(payload);
  if (!record) return fallback;

  const detailsArray = Array.isArray(record.details) ? record.details : null;
  if ((!record.error || record.error === 'Validation failed') && detailsArray && detailsArray.length > 0) {
    const validationDetails = detailsArray
      .map((item) => getNonEmptyString(asRecord(item)?.message))
      .filter((msg): msg is string => msg !== null)
      .join(' • ');
    if (validationDetails) {
      return validationDetails;
    }
  }

  const nestedError = asRecord(record.error);
  const errorsList = Array.isArray(record.errors) ? record.errors : null;
  const firstArrayError = errorsList ? asRecord(errorsList[0]) : null;

  return (
    getNonEmptyString(record.error) ||
    getNonEmptyString(nestedError?.message) ||
    getNonEmptyString(record.message) ||
    getNonEmptyString(firstArrayError?.detail) ||
    getNonEmptyString(firstArrayError?.code) ||
    fallback
  );
}

export class ApiClientError extends Error {
  readonly status: number;
  readonly url: string;
  readonly method: string;
  readonly data: unknown;
  readonly response: { status: number; data: unknown };
  readonly config: { url: string; method: string };

  constructor(options: {
    message: string;
    status: number;
    url: string;
    method: string;
    data: unknown;
  }) {
    super(options.message);
    this.name = 'ApiClientError';
    this.status = options.status;
    this.url = options.url;
    this.method = options.method;
    this.data = options.data;
    this.response = { status: options.status, data: options.data };
    this.config = { url: options.url, method: options.method };
  }
}

const responseMethodMap = new WeakMap<Response, string>();
const requestSessionSignals = new WeakMap<Request, AbortSignal>();

const banRedirectMiddleware: Middleware = {
  onRequest({ request }) {
    if (isLogoutRequest(request.url)) return request;
    const signal = getSessionSignal();
    const scopedRequest = new Request(request, { signal: AbortSignal.any([request.signal, signal]) });
    requestSessionSignals.set(scopedRequest, signal);
    return scopedRequest;
  },
  async onResponse({ request, response }) {
    const signal = requestSessionSignals.get(request);
    if (signal) assertSessionCurrent(signal);
    handleSessionResponse(response.status);
    responseMethodMap.set(response, request.method.toUpperCase());

    if (response.status === 403) {
      try {
        const body = asRecord(await response.clone().json());
        if (body?.code === 'USER_BANNED') {
          redirectToBannedPage();
        }
      } catch {
        // Non-JSON 403 response; ignore ban payload inspection
      }
    }
    return response;
  },
};

export const apiClient = createClient<paths>({
  baseUrl: '',
  credentials: 'include',
});

apiClient.use(banRedirectMiddleware);

export const $api = createQueryClient(apiClient);

export interface OpenApiFetchResult<TData> {
  data?: TData;
  error?: unknown;
  response: Response;
}

/**
 * Asserts an openapi-fetch response succeeded, throwing an ApiClientError
 * (compatible with resolveErrorDetails / showApiErrorToast) on failure.
 */
export function assertApiOk<TData>(
  result: OpenApiFetchResult<TData>,
  fallbackMessage = 'Request failed'
): void {
  if (result.error !== undefined || !result.response.ok) {
    const method = responseMethodMap.get(result.response) ?? 'REQUEST';
    const errorPayload: unknown =
      result.error !== undefined
        ? result.error
        : { error: result.response.statusText || fallbackMessage };
    throw new ApiClientError({
      message: extractErrorMessage(errorPayload, result.response.statusText || fallbackMessage),
      status: result.response.status,
      url: result.response.url,
      method,
      data: errorPayload,
    });
  }
}

/**
 * Unwraps an openapi-fetch response, throwing an ApiClientError (compatible with
 * resolveErrorDetails / showApiErrorToast) if the request failed. Returns undefined
 * when a 2xx response has an empty body (e.g. 204 or Content-Length: 0).
 */
export function unwrapApiResponse<TData>(
  result: OpenApiFetchResult<TData>,
  fallbackMessage = 'Request failed'
): TData | undefined {
  assertApiOk(result, fallbackMessage);
  return result.data;
}
