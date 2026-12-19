import { useSyncExternalStore } from 'react';
import axios, { type AxiosInstance } from 'axios';
import type { Query, QueryClient } from '@tanstack/react-query';
import { DEFAULT_THEME_ID, THEME_STORAGE_KEY } from './themes';
import type { components } from '@/lib/api/schema';

export type SessionAdFreeReason = components['schemas']['apiV5StateResponse']['adFreeReason'];

export interface SessionAdStatus {
  adFree: boolean;
  adFreeReason: SessionAdFreeReason;
}

const VALID_AD_FREE_REASONS = new Set<Exclude<SessionAdFreeReason, null>>([
  'god_pack',
  'upgraded_pack',
  'auto_renew',
  'role',
  'manual',
]);

export function parseSessionAdStatus(value: unknown): SessionAdStatus | null {
  if (typeof value !== 'object' || value === null) return null;
  const record = value as { adFree?: unknown; adFreeReason?: unknown };
  if (typeof record.adFree !== 'boolean') return null;
  const rawReason = record.adFreeReason;
  const adFreeReason: SessionAdFreeReason =
    typeof rawReason === 'string' && VALID_AD_FREE_REASONS.has(rawReason as Exclude<SessionAdFreeReason, null>)
      ? (rawReason as SessionAdFreeReason)
      : null;
  return {
    adFree: record.adFree,
    adFreeReason: record.adFree ? adFreeReason : null,
  };
}

export const dashboardCacheKey = 'pwa_dashboard_cache';
export const sessionQueryKey = ['pwa', 'session'] as const;
const boundaryKey = 'toledo_session_boundary';
let client: QueryClient | undefined;
let userId: string | null = null;
let adStatus: SessionAdStatus | null = null;
let controller = new AbortController();
let logoutPromise: Promise<void> | null = null;
const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getSessionUserId(): string | null {
  return userId;
}

export function useSessionUserId(): string | null {
  return useSyncExternalStore(subscribe, getSessionUserId);
}

export function getSessionAdStatus(): SessionAdStatus | null {
  return adStatus;
}

export function useSessionAdStatus(): SessionAdStatus | null {
  return useSyncExternalStore(subscribe, getSessionAdStatus);
}

export function setSessionAdStatus(next: SessionAdStatus | null): void {
  const same =
    adStatus === next ||
    (adStatus !== null &&
      next !== null &&
      adStatus.adFree === next.adFree &&
      adStatus.adFreeReason === next.adFreeReason);
  if (same) return;
  adStatus = next;
  listeners.forEach((listener) => listener());
}

export function useIsSigningOut(): boolean {
  return useSyncExternalStore(subscribe, isSigningOut);
}

export function isSigningOut(): boolean {
  return logoutPromise !== null;
}

export function logoutSession(action: () => Promise<unknown>): Promise<void> {
  if (logoutPromise) return logoutPromise;
  logoutPromise = Promise.resolve().then(action).then(() => undefined).finally(() => {
    logoutPromise = null;
    clearPrivateSession();
  });
  clearPrivateSession('signing_out');
  return logoutPromise;
}

export function clearDashboardCache(): void {
  try {
    localStorage.removeItem(dashboardCacheKey);
  } catch {}
}

function isSessionQuery(query: Query): boolean {
  return query.queryKey.length === 2 && query.queryKey[0] === 'pwa' && query.queryKey[1] === 'session';
}

function isPublicQuery(query: Query): boolean {
  return query.queryKey.length === 1 && (query.queryKey[0] === 'settings' || query.queryKey[0] === 'theme');
}

function purgePrivateQueries(): void {
  controller.abort();
  controller = new AbortController();
  if (!client) return;
  void client.cancelQueries({ predicate: (query) => !isSessionQuery(query) && query.queryKey[0] !== 'settings' });
  client.removeQueries({ predicate: (query) => !isSessionQuery(query) && !isPublicQuery(query) });
  client.getMutationCache().clear();
  client.setQueryData<Record<string, unknown>>(['theme'], (previous) => previous ? {
    ...previous,
    user: null,
    effectiveTheme: previous.defaultTheme ?? DEFAULT_THEME_ID,
  } : undefined);
}

function clearSessionPreferences(): void {
  try {
    sessionStorage.removeItem('ov_tos_accepted');
  } catch {}
  try {
    localStorage.removeItem(THEME_STORAGE_KEY);
  } catch {}
}

function publishBoundary(): void {
  try {
    localStorage.setItem(boundaryKey, crypto.randomUUID());
  } catch {}
}

export function clearPrivateSession(status = 'signed_out', broadcast = true): void {
  userId = null;
  adStatus = null;
  purgePrivateQueries();
  clearDashboardCache();
  clearSessionPreferences();
  if (client) {
    void client.cancelQueries({ queryKey: sessionQueryKey, exact: true });
    client.setQueryData(sessionQueryKey, status);
  }
  listeners.forEach((listener) => listener());
  if (broadcast) publishBoundary();
}

export function bindSessionUser(value: unknown): boolean {
  if (isSigningOut()) return false;
  const identity = typeof value === 'string' || typeof value === 'number' ? String(value) : '';
  if (!identity) {
    clearPrivateSession();
    return false;
  }
  if (identity === userId) return true;
  const changedAccount = userId !== null;
  purgePrivateQueries();
  if (changedAccount) {
    adStatus = null;
    clearDashboardCache();
    clearSessionPreferences();
  }
  userId = identity;
  listeners.forEach((listener) => listener());
  if (changedAccount) publishBoundary();
  return true;
}

export function getSessionSignal(): AbortSignal {
  return controller.signal;
}

export function assertSessionCurrent(signal: AbortSignal): void {
  if (signal.aborted) throw new DOMException('Session changed', 'AbortError');
}

export function handleSessionResponse(status: number): void {
  if (status === 401 && userId !== null) clearPrivateSession();
}

export function isLogoutRequest(url: string): boolean {
  return /\/(?:api\/user|auth)\/logout(?:\?|$)/.test(url);
}

export function configureSessionAxios(instance: AxiosInstance): void {
  const signals = new WeakMap<object, AbortSignal>();
  instance.interceptors.request.use((config) => {
    if (isLogoutRequest(config.url ?? '')) return config;
    const signal = getSessionSignal();
    signals.set(config, signal);
    if (!config.signal) config.signal = signal;
    return config;
  });
  instance.interceptors.response.use((response) => {
    const signal = signals.get(response.config);
    if (signal) assertSessionCurrent(signal);
    return response;
  }, (error: unknown) => {
    if (axios.isAxiosError(error)) {
      const signal = error.config && signals.get(error.config);
      if (signal) assertSessionCurrent(signal);
      handleSessionResponse(error.response?.status ?? 0);
    }
    return Promise.reject(error);
  });
}

export function initializeSessionCache(queryClient: QueryClient): void {
  client = queryClient;
  configureSessionAxios(axios);
  window.addEventListener('storage', (event) => {
    if (event.key !== boundaryKey) return;
    clearPrivateSession('signed_out', false);
    void queryClient.invalidateQueries({ queryKey: sessionQueryKey, exact: true });
  });
}
