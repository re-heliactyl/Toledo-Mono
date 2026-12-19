import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiClient, unwrapApiResponse } from '@/lib/api/client';
import type { components } from '@/lib/api/schema';
import { queryKeys } from '@/lib/queryKeys';
import { useSessionUserId } from '@/lib/sessionCache';

export type AdSlotConfig = components['schemas']['adsSlotConfigResponse'];
export type AdsConfig = components['schemas']['adsConfigResponse'];
export type AdSlotKey = keyof AdsConfig['adsterra']['slots'];
export type AdFreeReason = AdsConfig['adFreeReason'];

export interface AdsContextValue {
  adsConfig: AdsConfig | undefined;
  isLoading: boolean;
  isError: boolean;
  refetchAdsConfig: () => Promise<unknown>;
  isTabHidden: boolean;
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

/**
 * Detect when `/api/ads/config` failed while the browser is online and the
 * caller's prerequisite state indicates a likely content blocker.
 */
export function isAdsConfigBlocked(
  adsConfigError: boolean,
  hasPrerequisite: boolean,
): boolean {
  return Boolean(
    adsConfigError &&
      hasPrerequisite &&
      (typeof navigator === 'undefined' || navigator.onLine !== false),
  );
}

export function AdsProvider({ children }: { children: ReactNode }) {
  const sessionUserId = useSessionUserId();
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

  return (
    <AdsContext.Provider
      value={{
        adsConfig,
        isLoading,
        isError,
        refetchAdsConfig: refetch,
        isTabHidden,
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
