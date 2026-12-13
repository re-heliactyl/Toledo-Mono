import axios from 'axios';
import { configureSessionAxios } from './sessionCache';
import {
  resolveErrorDetails,
  type ErrorContext,
  type ErrorRawDetails,
  type ResolvedErrorDetails,
} from './errorCatalog';
import {
  apiClient,
  $api,
  ApiClientError,
  assertApiOk,
  unwrapApiResponse,
  redirectToBannedPage,
  type OpenApiFetchResult,
  type paths,
  type components,
  type operations,
} from './api/client';

export {
  apiClient,
  $api,
  ApiClientError,
  assertApiOk,
  unwrapApiResponse,
  redirectToBannedPage,
  type OpenApiFetchResult,
  type paths,
  type components,
  type operations,
};

export const api = axios.create({
  baseURL: '/api',
  withCredentials: true,
});
configureSessionAxios(api);

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : null;
}

export function isUserBannedError(error: unknown): boolean {
  const errObj = asRecord(error);
  const response = asRecord(errObj?.response);
  const data = asRecord(response?.data);
  return response?.status === 403 && data?.code === 'USER_BANNED';
}

export function getBanPayload(error: unknown): unknown {
  const errObj = asRecord(error);
  const response = asRecord(errObj?.response);
  const data = asRecord(response?.data);
  return data?.ban ?? null;
}

export function isAuthPage(): boolean {
  if (typeof window === 'undefined') return false;
  const path = window.location.pathname;
  return path === '/auth' || path.startsWith('/auth/');
}

/**
 * Returns a clean error message string for legacy callers and UI inputs.
 */
export function getApiErrorMessage(error: unknown, fallback = 'Something went wrong'): string {
  return resolveErrorDetails(error, fallback).message;
}

/**
 * Returns a formatted error string including diagnostic code and cause explanation.
 */
export function getFormattedApiError(error: unknown, fallback = 'Something went wrong'): string {
  const details = resolveErrorDetails(error, fallback);
  return `[${details.code}] ${details.message} (${details.cause})`;
}

/**
 * Returns the full structured error diagnostic object.
 */
export function getApiErrorObject(
  error: unknown,
  fallback = 'Something went wrong',
  context: ErrorContext = {}
): ResolvedErrorDetails {
  return resolveErrorDetails(error, fallback, context);
}

export interface ApiToastPayload {
  title: string;
  description: string;
  variant?: 'default' | 'destructive';
  errorCode?: string;
  cause?: string;
  suggestion?: string;
  errorDetails?: ErrorRawDetails;
}

export type ToastDispatcher = (props: ApiToastPayload) => unknown;

export function showApiErrorToast(
  toast: ToastDispatcher,
  error: unknown,
  fallback?: string,
  title = 'Error',
  context: ErrorContext = {}
): void {
  const details = resolveErrorDetails(error, fallback, context);

  if (isAuthPage()) {
    toast({
      title,
      description: details.message,
      variant: 'destructive',
    });
    return;
  }

  toast({
    title,
    description: details.message,
    errorCode: details.code,
    cause: details.cause,
    suggestion: details.suggestion,
    errorDetails: details.rawDetails,
    variant: 'destructive',
  });
}
