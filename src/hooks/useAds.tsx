import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { useQuery } from '@tanstack/react-query';
import { ApiClientError, apiClient, unwrapApiResponse } from '@/lib/api/client';
import type { components } from '@/lib/api/schema';
import { queryKeys } from '@/lib/queryKeys';
import { useSessionAdStatus, useSessionUserId } from '@/lib/sessionCache';

export type AdSlotConfig = components['schemas']['adsSlotConfigResponse'];
export type AdsConfig = components['schemas']['adsConfigResponse'];
export type AdSlotKey = keyof AdsConfig['adsterra']['slots'];
export type AdFreeReason = AdsConfig['adFreeReason'];

export interface AdsContextValue {
  adsConfig: AdsConfig | undefined;
  isLoading: boolean;
  isError: boolean;
  isNetworkError: boolean;
  refetchAdsConfig: () => Promise<unknown>;
  isTabHidden: boolean;
  /** True when live `/api/ads/config` or block-resistant `/api/v5/state` confirms the user is ad-free. */
  isKnownAdFree: boolean;
  effectiveAdFreeReason: AdFreeReason;
}

const AdsContext = createContext<AdsContextValue | null>(null);

export function isBrowserDntEnabled(): boolean {
  if (typeof navigator === 'undefined') return false;
  return navigator.doNotTrack === '1';
}

export function isDntSuppressed(adsConfig: AdsConfig | null | undefined): boolean {
  return Boolean(
    adsConfig?.respectDnt && (adsConfig.dntActive || isBrowserDntEnabled()),
  );
}

export interface IsAdsConfigBlockedOptions {
  /** True only when `/api/ads/config` failed without receiving an HTTP status (e.g. blocked fetch or empty body). */
  isNetworkError?: boolean;
  /** Public settings hint indicating whether ads are enabled on this surface. */
  adsEnabledHint?: boolean;
}

/**
 * Detect when `/api/ads/config` was blocked by a content blocker while online
 * and ads are confirmed enabled on the current surface (never triggers on HTTP
 * 4xx/5xx outages, offline devices, or when ads are disabled).
 */
export function isAdsConfigBlocked(
  adsConfigError: boolean,
  hasPrerequisite: boolean,
  options: IsAdsConfigBlockedOptions = {},
): boolean {
  if (!adsConfigError || !hasPrerequisite) return false;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;
  if (options.isNetworkError === false) return false;
  if ('adsEnabledHint' in options && options.adsEnabledHint !== true) return false;
  return true;
}

export function AdsProvider({ children }: { children: ReactNode }) {
  const sessionUserId = useSessionUserId();
  const sessionAdStatus = useSessionAdStatus();
  const [isTabHidden, setIsTabHidden] = useState<boolean>(() =>
    typeof document !== 'undefined' ? document.hidden : false,
  );

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onVisibilityChange = () => {
      setIsTabHidden(document.hidden);
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, []);

  const {
    data: adsConfig,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery<AdsConfig>({
    queryKey: queryKeys.ads.config(sessionUserId),
    queryFn: async () => {
      const result = await apiClient.GET('/api/ads/config');
      const data = unwrapApiResponse(result);
      if (!data) {
        throw new Error('Failed to load ads configuration');
      }
      return data;
    },
    staleTime: 60_000,
    retry: 1,
  });

  // HTTP errors (4xx/5xx) came from the server itself, not from an ad blocker.
  const isNetworkError = Boolean(isError && error !== null && !(error instanceof ApiClientError));
  // Live `/api/ads/config` is authoritative when loaded; fall back to `/api/v5/state`
  // when `/api/ads/config` is pending or blocked by an ad blocker.
  const isKnownAdFree = adsConfig
    ? adsConfig.adFree === true
    : sessionAdStatus?.adFree === true;
  const effectiveAdFreeReason: AdFreeReason = adsConfig
    ? adsConfig.adFree
      ? adsConfig.adFreeReason
      : null
    : sessionAdStatus?.adFree
      ? sessionAdStatus.adFreeReason
      : null;

  return (
    <AdsContext.Provider
      value={{
        adsConfig,
        isLoading,
        isError,
        isNetworkError,
        refetchAdsConfig: refetch,
        isTabHidden,
        isKnownAdFree,
        effectiveAdFreeReason,
      }}
    >
      {children}
    </AdsContext.Provider>
  );
}

export function useAds(): AdsContextValue {
  const context = useContext(AdsContext);
  if (!context) {
    throw new Error('useAds must be used within an AdsProvider');
  }
  return context;
}
